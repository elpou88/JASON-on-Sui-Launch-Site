function createError(message, name = 'Error') {
  const error = new Error(message);
  error.name = name;
  return error;
}

function createAbortError(reason) {
  const message = reason instanceof Error ? reason.message : 'The ESPN fixture request was cancelled.';
  return createError(message, 'AbortError');
}

export function isCurrentRequest(current, candidate) {
  return current === candidate && !candidate.signal.aborted;
}

export function dedupeById(items) {
  return [...new Map(items.map((item) => [item.id, item])).values()];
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
  const deadlineError = createError('The ESPN fixture response limit was reached.', 'TimeoutError');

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
        controller.abort(createError('An ESPN league request timed out.', 'TimeoutError'));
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
    : createError('The ESPN league request was not completed.', 'TimeoutError');

  return {
    outcomes: outcomes.map((outcome) => outcome || { status: 'rejected', reason: skippedError }),
    deadlineReached,
  };
}
