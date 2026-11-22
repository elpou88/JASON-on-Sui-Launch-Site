function createError(message, name = 'Error') {
  const error = new Error(message);
  error.name = name;
  return error;
}

function createAbortError(reason) {
  const message = reason instanceof Error ? reason.message : 'The fixture request was cancelled.';
  return createError(message, 'AbortError');
}

export function isCurrentRequest(current, candidate) {
  return current === candidate && !candidate.signal.aborted;
}

export function dedupeById(items) {
  return [...new Map(items.map((item) => {
    const key = item.sport && item.league
      ? `${item.sport}:${item.league}:${item.id}`
      : item.id;
    return [key, item];
  })).values()];
}

export function getFixtureFeedKey(sport, league, date) {
  return `${sport}:${league}:${date}`;
}

export function getFixtureDayKey(fixture) {
  const date = new Date(fixture.startTime);
  if (Number.isNaN(date.getTime())) return '';
  return getFixtureFeedKey(fixture.sport, fixture.league, date.toISOString().slice(0, 10).replaceAll('-', ''));
}

export function mergeFixturesForFailedDays(previous, fresh, failedDayKeys, nowMs = Date.now()) {
  const failedDays = new Set(failedDayKeys);
  const stillRelevantPrevious = previous.filter((fixture) => {
    const startTime = new Date(fixture.startTime).getTime();
    return failedDays.has(getFixtureDayKey(fixture))
      && Number.isFinite(startTime)
      && startTime >= nowMs - 60 * 60 * 1000;
  });

  return dedupeById([...stillRelevantPrevious, ...fresh]);
}

export function getLeagueFilterId(league) {
  return `${league.sport}:${league.league}`;
}

export function filterFixtures(fixtures, sport = 'All sports', leagueId = 'all') {
  return fixtures.filter((fixture) =>
    (sport === 'All sports' || fixture.sportLabel === sport)
    && (leagueId === 'all' || getLeagueFilterId(fixture) === leagueId),
  );
}

export function groupFixturesByLeague(fixtures) {
  const groups = new Map();
  for (const fixture of fixtures) {
    const id = getLeagueFilterId(fixture);
    let group = groups.get(id);
    if (!group) {
      group = {
        id,
        sportLabel: fixture.sportLabel,
        leagueLabel: fixture.leagueLabel,
        fixtures: [],
      };
      groups.set(id, group);
    }
    group.fixtures.push(fixture);
  }

  return [...groups.values()].sort((left, right) =>
    new Date(left.fixtures[0].startTime).getTime() - new Date(right.fixtures[0].startTime).getTime(),
  );
}

export async function runBoundedJobs(jobs, worker, options = {}) {
  const {
    signal,
    concurrency = 16,
    timeoutMs = 3_500,
    deadlineMs = 10_000,
  } = options;

  if (signal?.aborted) throw createAbortError(signal.reason);
  if (jobs.length === 0) return { outcomes: [], deadlineReached: false };

  const outcomes = new Array(jobs.length);
  const activeControllers = new Set();
  const maxConcurrency = Math.max(1, Math.floor(concurrency));
  let nextJob = 0;
  let deadlineReached = false;
  const deadlineError = createError('The fixture response limit was reached.', 'TimeoutError');

  const abortActive = (reason) => {
    for (const controller of activeControllers) {
      if (!controller.signal.aborted) controller.abort(reason);
    }
  };
  const handleExternalAbort = () => abortActive(createAbortError(signal?.reason));
  signal?.addEventListener('abort', handleExternalAbort, { once: true });

  const deadlineTimer = setTimeout(() => {
    deadlineReached = true;
    abortActive(deadlineError);
  }, deadlineMs);

  const runJob = async (index) => {
    const controller = new AbortController();
    activeControllers.add(controller);
    let timeoutTimer;
    let abortListener;

    try {
      const abortPromise = new Promise((_, reject) => {
        abortListener = () => reject(controller.signal.reason || createAbortError());
        if (controller.signal.aborted) abortListener();
        else controller.signal.addEventListener('abort', abortListener, { once: true });
      });

      timeoutTimer = setTimeout(() => {
        controller.abort(createError('A league schedule request timed out.', 'TimeoutError'));
      }, timeoutMs);

      const value = await Promise.race([
        Promise.resolve().then(() => worker(jobs[index], index, controller.signal)),
        abortPromise,
      ]);
      outcomes[index] = { status: 'fulfilled', value };
    } catch (reason) {
      if (signal?.aborted) throw createAbortError(signal.reason);
      outcomes[index] = { status: 'rejected', reason };
    } finally {
      clearTimeout(timeoutTimer);
      if (abortListener) controller.signal.removeEventListener('abort', abortListener);
      activeControllers.delete(controller);
    }
  };

  const runQueue = async () => {
    while (!signal?.aborted && !deadlineReached) {
      const index = nextJob;
      if (index >= jobs.length) return;
      nextJob += 1;
      await runJob(index);
    }
  };

  const runners = Array.from(
    { length: Math.min(maxConcurrency, jobs.length) },
    () => runQueue(),
  );

  try {
    await Promise.all(runners);
    if (signal?.aborted) throw createAbortError(signal.reason);
  } catch (error) {
    abortActive(createAbortError(signal?.reason));
    await Promise.allSettled(runners);
    throw signal?.aborted ? createAbortError(signal.reason) : error;
  } finally {
    clearTimeout(deadlineTimer);
    signal?.removeEventListener('abort', handleExternalAbort);
  }

  const skippedError = deadlineReached
    ? deadlineError
    : createError('The league schedule request was not completed.', 'TimeoutError');

  return {
    outcomes: outcomes.map((outcome) => outcome || { status: 'rejected', reason: skippedError }),
    deadlineReached,
  };
}
