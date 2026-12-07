import type { EspnFixture } from '@/types/jason-betting';
import { espnLeagues as leagues, supportedSports } from './espn-leagues.mjs';

type FixtureScope = {
  sport?: string;
  league?: string;
};

type FixtureResponse = {
  fixtures: EspnFixture[];
  failedFeeds: number;
  respondingFeeds: number;
  feedCount: number;
  deadlineReached: boolean;
  failedDayKeys: string[];
};

export async function getUpcomingEspnFixtures(
  signal?: AbortSignal,
  scope: FixtureScope = {},
): Promise<FixtureResponse> {
  const query = new URLSearchParams({ days: '7' });
  if (scope.sport && scope.sport !== 'All sports') query.set('sport', scope.sport);
  if (scope.league && scope.league !== 'all') query.set('league', scope.league);
  const response = await fetch(`${import.meta.env.BASE_URL}api/sports/fixtures?${query}`, {
    signal,
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  const payload = await response.json() as Partial<FixtureResponse> & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'The fixture schedule is temporarily unavailable.');
  if (!Array.isArray(payload.fixtures)) throw new Error('The fixture service returned an invalid schedule.');
  return {
    fixtures: payload.fixtures,
    failedFeeds: Number(payload.failedFeeds) || 0,
    respondingFeeds: Number(payload.respondingFeeds) || 0,
    feedCount: Number(payload.feedCount) || 0,
    deadlineReached: payload.deadlineReached === true,
    failedDayKeys: Array.isArray(payload.failedDayKeys) ? payload.failedDayKeys : [],
  };
}

export { supportedSports };
export const supportedLeagues = leagues;