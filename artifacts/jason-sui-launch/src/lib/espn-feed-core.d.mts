export type JobOutcome<Value> =
  | { status: 'fulfilled'; value: Value }
  | { status: 'rejected'; reason: unknown };

export function isCurrentRequest<Request extends { signal: AbortSignal }>(
  current: Request | null,
  candidate: Request,
): boolean;

export function dedupeById<Item extends { id: string }>(items: readonly Item[]): Item[];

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
