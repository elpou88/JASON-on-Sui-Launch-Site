import type { EspnFixture } from '@/types/jason-betting';

type EspnLeague = {
  sport: string;
  league: string;
  sportLabel: string;
  leagueLabel: string;
};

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

const leagues: EspnLeague[] = [
  { sport: 'football', league: 'nfl', sportLabel: 'American Football', leagueLabel: 'NFL' },
  { sport: 'football', league: 'college-football', sportLabel: 'American Football', leagueLabel: 'NCAA Football' },
  { sport: 'football', league: 'xfl', sportLabel: 'American Football', leagueLabel: 'XFL' },
  { sport: 'basketball', league: 'nba', sportLabel: 'Basketball', leagueLabel: 'NBA' },
  { sport: 'basketball', league: 'wnba', sportLabel: 'Basketball', leagueLabel: 'WNBA' },
  { sport: 'hockey', league: 'nhl', sportLabel: 'Hockey', leagueLabel: 'NHL' },
  { sport: 'baseball', league: 'mlb', sportLabel: 'Baseball', leagueLabel: 'MLB' },
  { sport: 'soccer', league: 'eng.1', sportLabel: 'Football', leagueLabel: 'Premier League' },
  { sport: 'soccer', league: 'esp.1', sportLabel: 'Football', leagueLabel: 'LaLiga' },
  { sport: 'soccer', league: 'ger.1', sportLabel: 'Football', leagueLabel: 'Bundesliga' },
  { sport: 'soccer', league: 'ita.1', sportLabel: 'Football', leagueLabel: 'Serie A' },
  { sport: 'soccer', league: 'fra.1', sportLabel: 'Football', leagueLabel: 'Ligue 1' },
  { sport: 'soccer', league: 'uefa.champions', sportLabel: 'Football', leagueLabel: 'UEFA Champions League' },
  { sport: 'racing', league: 'f1', sportLabel: 'Racing', leagueLabel: 'Formula 1' },
  { sport: 'golf', league: 'pga', sportLabel: 'Golf', leagueLabel: 'PGA Tour' },
  { sport: 'golf', league: 'lpga', sportLabel: 'Golf', leagueLabel: 'LPGA' },
  { sport: 'tennis', league: 'atp', sportLabel: 'Tennis', leagueLabel: 'ATP' },
  { sport: 'tennis', league: 'wta', sportLabel: 'Tennis', leagueLabel: 'WTA' },
  { sport: 'mma', league: 'ufc', sportLabel: 'MMA', leagueLabel: 'UFC' },
];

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

async function fetchLeague(league: EspnLeague, start: Date, end: Date, signal?: AbortSignal) {
  const url = `${espnBase}/${league.sport}/${league.league}/scoreboard?dates=${dayKey(start)}-${dayKey(end)}&limit=100`;
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`${league.leagueLabel} feed returned ${response.status}`);
  const data = await response.json() as { events?: EspnEvent[] };
  return (data.events ?? []).map((event) => parseEvent(event, league)).filter((event): event is EspnFixture => Boolean(event));
}

export async function getUpcomingEspnFixtures(signal?: AbortSignal) {
  const start = new Date();
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const results = await Promise.allSettled(leagues.map((league) => fetchLeague(league, start, end, signal)));
  const fixtures = results.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
  const failedFeeds = results.filter((result) => result.status === 'rejected').length;
  const unique = new Map(fixtures.map((fixture) => [fixture.id, fixture]));
  return {
    fixtures: [...unique.values()].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()),
    failedFeeds,
    feedCount: leagues.length,
  };
}

export const supportedSports = [
  'Football',
  'American Football',
  'Basketball',
  'Hockey',
  'Baseball',
  'Rugby',
  'Racing',
  'Golf',
  'Tennis',
  'MMA',
  'Volleyball',
  'Esports',
].filter((sport, index, all) => all.indexOf(sport) === index);