export type JobOutcome<Value> =
  | { status: 'fulfilled'; value: Value }
  | { status: 'rejected'; reason: unknown };

export function isCurrentRequest<Request extends { signal: AbortSignal }>(
  current: Request | null,
  candidate: Request,
): boolean;

export function dedupeById<Item extends { id: string; sport?: string; league?: string }>(items: readonly Item[]): Item[];

export function getFixtureFeedKey(sport: string, league: string, date: string): string;

export function getFixtureDayKey(fixture: { sport: string; league: string; startTime: string }): string;

export function mergeFixturesForFailedDays<Item extends {
  id: string;
  sport: string;
  league: string;
  startTime: string;
}>(
  previous: readonly Item[],
  fresh: readonly Item[],
  failedDayKeys: readonly string[],
  nowMs?: number,
): Item[];

export function getLeagueFilterId(league: { sport: string; league: string }): string;

export function filterFixtures<Item extends { sport: string; league: string; sportLabel: string }>(
  fixtures: readonly Item[],
  sport?: string,
  leagueId?: string,
): Item[];

export type LeagueFixtureGroup<Item> = {
  id: string;
  sportLabel: string;
  leagueLabel: string;
  fixtures: Item[];
};

export function groupFixturesByLeague<Item extends {
  sport: string;
  league: string;
  sportLabel: string;
  leagueLabel: string;
  startTime: string;
}>(fixtures: readonly Item[]): LeagueFixtureGroup<Item>[];

export function runBoundedJobs<Job, Value>(
  jobs: readonly Job[],
  worker: (job: Job, index: number, signal: AbortSignal) => Promise<Value>,
  options?: {
    signal?: AbortSignal;
    concurrency?: number;
    timeoutMs?: number;
    deadlineMs?: number;
  },
): Promise<{ outcomes: JobOutcome<Value>[]; deadlineReached: boolean }>;
