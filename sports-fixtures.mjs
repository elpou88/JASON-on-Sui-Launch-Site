import {
  dedupeById,
  getFixtureFeedKey,
  runBoundedJobs,
} from "./artifacts/jason-sui-launch/src/lib/espn-feed-core.mjs";
import { espnLeagues } from "./artifacts/jason-sui-launch/src/lib/espn-leagues.mjs";

const CACHE_TTL_MS = 90_000;
const MAX_DAYS = 7;
const REQUEST_TIMEOUT_MS = 2_500;
const REFRESH_DEADLINE_MS = 5_500;
const REQUEST_CONCURRENCY = 20;
const FEATURED_LEAGUES = new Set([
  "eng.1",
  "esp.1",
  "uefa.champions",
  "nfl",
  "nba",
  "nhl",
  "mlb",
  "f1",
  "pga",
  "atp",
  "ufc",
]);

const cache = new Map();
const inflight = new Map();

function utcDayKey(date) {
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

export function selectEspnFixtureLeagues({ sport = "", league = "" } = {}) {
  const normalizedSport = String(sport).trim().toLowerCase();
  const normalizedLeague = String(league).trim();
  if (normalizedLeague) {
    const [sportKey, leagueKey] = normalizedLeague.split(":");
    const match = espnLeagues.find((item) =>
      item.sport === sportKey && item.league === leagueKey,
    );
    if (!match) throw new Error("Choose a supported sports league.");
    return [match];
  }
  if (normalizedSport && normalizedSport !== "all sports") {
    const matches = espnLeagues.filter((item) =>
      item.sportLabel.toLowerCase() === normalizedSport,
    );
    if (!matches.length) throw new Error("Choose a supported sport.");
    return matches;
  }
  return espnLeagues.filter((item) => FEATURED_LEAGUES.has(item.league));
}

export function parseEspnFixture(event, league, nowMs = Date.now()) {
  if (!event?.id || !event?.date) return null;
  const competition = event.competitions?.[0];
  const competitors = competition?.competitors || [];
  const homeCompetitor = competitors.find((item) => item.homeAway === "home") || competitors[0];
  const awayCompetitor = competitors.find((item) => item.homeAway === "away") || competitors[1];
  const home = homeCompetitor?.team?.displayName || homeCompetitor?.athlete?.displayName;
  const away = awayCompetitor?.team?.displayName || awayCompetitor?.athlete?.displayName;
  if (!home || !away) return null;
  const startTimeMs = Date.parse(event.date);
  if (!Number.isFinite(startTimeMs) || startTimeMs < nowMs - 60 * 60 * 1000) return null;
  const status = competition?.status?.type?.state || event.status?.type?.state || "pre";
  if (status === "post") return null;
  return {
    id: String(event.id),
    name: event.name || `${away} at ${home}`,
    shortName: event.shortName || `${away} @ ${home}`,
    sport: league.sport,
    sportLabel: league.sportLabel,
    league: league.league,
    leagueLabel: league.leagueLabel,
    startTime: new Date(startTimeMs).toISOString(),
    status: competition?.status?.type?.shortDetail || event.status?.type?.state || "Scheduled",
    home,
    away,
    homeLogo: homeCompetitor?.team?.logo || homeCompetitor?.team?.logos?.[0]?.href,
    awayLogo: awayCompetitor?.team?.logo || awayCompetitor?.team?.logos?.[0]?.href,
    venue: competition?.venue?.fullName,
  };
}

function selectedDates(days, now = new Date()) {
  const firstDay = new Date(now);
  firstDay.setUTCHours(0, 0, 0, 0);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(firstDay);
    date.setUTCDate(date.getUTCDate() + index);
    return date;
  });
}

async function fetchLeagueDay(league, date, signal) {
  const url = new URL(`https://site.api.espn.com/apis/site/v2/sports/${league.sport}/${league.league}/scoreboard`);
  url.searchParams.set("dates", utcDayKey(date));
  url.searchParams.set("limit", "100");
  const response = await fetch(url, {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`${league.leagueLabel} returned HTTP ${response.status}`);
  const payload = await response.json();
  return Array.isArray(payload.events) ? payload.events : [];
}

async function loadFixtures(key, leagues, days) {
  const jobs = selectedDates(days).flatMap((date) => leagues.map((league) => ({ date, league })));
  const { outcomes, deadlineReached } = await runBoundedJobs(
    jobs,
    ({ date, league }, _index, signal) => fetchLeagueDay(league, date, signal),
    {
      concurrency: REQUEST_CONCURRENCY,
      timeoutMs: REQUEST_TIMEOUT_MS,
      deadlineMs: REFRESH_DEADLINE_MS,
    },
  );

  const fixtures = [];
  const failedDayKeys = new Set();
  const failedLeagues = new Set();
  const respondingLeagues = new Set();
  outcomes.forEach((outcome, index) => {
    const { date, league } = jobs[index];
    if (outcome.status === "rejected") {
      failedDayKeys.add(getFixtureFeedKey(league.sport, league.league, utcDayKey(date)));
      failedLeagues.add(`${league.sport}:${league.league}`);
      return;
    }
    respondingLeagues.add(`${league.sport}:${league.league}`);
    for (const event of outcome.value) {
      const fixture = parseEspnFixture(event, league);
      if (fixture) fixtures.push(fixture);
    }
  });

  if (!respondingLeagues.size) throw new Error("No league schedules responded. Please retry.");
  const result = {
    fixtures: dedupeById(fixtures).sort((left, right) =>
      Date.parse(left.startTime) - Date.parse(right.startTime),
    ),
    failedFeeds: failedLeagues.size,
    respondingFeeds: respondingLeagues.size,
    feedCount: leagues.length,
    deadlineReached,
    failedDayKeys: [...failedDayKeys],
    refreshedAt: new Date().toISOString(),
    cached: false,
  };
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
  return result;
}

function refresh(key, leagues, days) {
  const active = inflight.get(key);
  if (active) return active;
  const request = loadFixtures(key, leagues, days)
    .finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}

/**
 * Return a cached schedule immediately when possible. Cold requests use bounded
 * parallel fetches and stop at a fixed deadline, retaining successful leagues.
 */
export async function getUpcomingSportsFixtures({ sport = "", league = "", days = 7 } = {}) {
  const parsedDays = Number(days);
  if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > MAX_DAYS) {
    throw new Error(`Choose a schedule window from 1 to ${MAX_DAYS} days.`);
  }
  const leagues = selectEspnFixtureLeagues({ sport, league });
  const key = `${sport.trim().toLowerCase()}|${league.trim()}|${parsedDays}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.value, cached: true };
  }
  if (cached) {
    void refresh(key, leagues, parsedDays).catch((error) => {
      console.warn("Background sports schedule refresh failed:", error.message);
    });
    return { ...cached.value, cached: true, stale: true };
  }
  return refresh(key, leagues, parsedDays);
}
