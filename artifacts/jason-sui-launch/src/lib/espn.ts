import type { EspnFixture } from '@/types/jason-betting';
import { dedupeById, runBoundedJobs } from './espn-feed-core.mjs';
import { espnLeagues as leagues, supportedSports } from './espn-leagues.mjs';
import type { EspnLeague } from './espn-leagues.mjs';

type EspnEvent = {
  id?: string;
  name?: string;
  shortName?: string;
  date?: string;
  competitions?: Array<{
    venue?: { fullName?: string };
    status?: { type?: { state?: string; shortDetail?: string } };
    competitors?: Array<{
      homeAway?: 'home' | 'away';
      team?: { displayName?: string; shortDisplayName?: string; logo?: string; logos?: Array<{ href?: string }> };
      athlete?: { displayName?: string };
    }>;
  }>;
  status?: { type?: { state?: string; shortDetail?: string } };
};

const espnBase = 'https://site.api.espn.com/apis/site/v2/sports';

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10).replaceAll('-', '');
}

function parseEvent(event: EspnEvent, league: EspnLeague): EspnFixture | null {
  if (!event.id || !event.date) return null;
  const competition = event.competitions?.[0];
  const competitors = competition?.competitors ?? [];
  const homeCompetitor = competitors.find((competitor) => competitor.homeAway === 'home') ?? competitors[0];
  const awayCompetitor = competitors.find((competitor) => competitor.homeAway === 'away') ?? competitors[1];
  const home = homeCompetitor?.team?.displayName || homeCompetitor?.athlete?.displayName;
  const away = awayCompetitor?.team?.displayName || awayCompetitor?.athlete?.displayName;
  if (!home || !away) return null;
  const homeLogo = homeCompetitor?.team?.logo || homeCompetitor?.team?.logos?.[0]?.href;
  const awayLogo = awayCompetitor?.team?.logo || awayCompetitor?.team?.logos?.[0]?.href;
  const state = competition?.status?.type?.state || event.status?.type?.state || 'pre';
  if (state === 'post' || new Date(event.date).getTime() < Date.now() - 60 * 60 * 1000) return null;
  return {
    id: event.id,
    name: event.name || `${away} at ${home}`,
    shortName: event.shortName || `${away} @ ${home}`,
    sport: league.sport,
    sportLabel: league.sportLabel,
    league: league.league,
    leagueLabel: league.leagueLabel,
    startTime: event.date,
    status: competition?.status?.type?.shortDetail || event.status?.type?.state || 'Scheduled',
    home,
    away,
    homeLogo,
    awayLogo,
    venue: competition?.venue?.fullName,
  };
}

export async function getUpcomingEspnFixtures(signal?: AbortSignal) {
  const firstDay = new Date();
  firstDay.setUTCHours(0, 0, 0, 0);
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(firstDay);
    date.setUTCDate(date.getUTCDate() + index);
    return date;
  });
  const jobs = dates.flatMap((date) => leagues.map((league) => ({ date, league })));
  const { outcomes, deadlineReached } = await runBoundedJobs(
    jobs,
    async ({ date, league }, _index, requestSignal) => {
      const url = `${espnBase}/${league.sport}/${league.league}/scoreboard?dates=${dayKey(date)}&limit=100`;
      const response = await fetch(url, { signal: requestSignal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`${league.leagueLabel} feed returned ${response.status}`);
      const data = await response.json() as { events?: EspnEvent[] };
      return data.events ?? [];
    },
    { signal, concurrency: 16, timeoutMs: 3_500, deadlineMs: 10_000 },
  );

  const feedStates = new Map(leagues.map((league) => [league.league, { responded: false, failed: false }]));
  const fixtures: EspnFixture[] = [];
  outcomes.forEach((outcome, index) => {
    const league = jobs[index].league;
    const state = feedStates.get(league.league);
    if (!state) return;
    if (outcome.status === 'rejected') {
      state.failed = true;
      return;
    }
    state.responded = true;
    outcome.value
      .map((event) => parseEvent(event, league))
      .filter((event): event is EspnFixture => Boolean(event))
      .forEach((fixture) => fixtures.push(fixture));
  });

  const respondingFeeds = [...feedStates.values()].filter((state) => state.responded).length;
  const failedFeeds = [...feedStates.values()].filter((state) => state.failed).length;
  if (respondingFeeds === 0) {
    throw new Error('No ESPN league schedules responded before the request limit. Try refreshing the fixture feed.');
  }

  return {
    fixtures: dedupeById(fixtures).sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()),
    failedFeeds,
    respondingFeeds,
    feedCount: leagues.length,
    deadlineReached,
  };
}

export { supportedSports };
export const supportedLeagues = leagues;