import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dedupeById,
  getFixtureFeedKey,
  isCurrentRequest,
  mergeFixturesForFailedDays,
  runBoundedJobs,
} from './espn-feed-core.mjs';

test('a slow league cannot hold up a successful league beyond its timeout', async () => {
  const { outcomes } = await runBoundedJobs(
    ['fast', 'slow'],
    (league) => league === 'slow'
      ? new Promise(() => {})
      : Promise.resolve([{ id: 'fixture-fast' }]),
    { concurrency: 2, timeoutMs: 20, deadlineMs: 100 },
  );

  assert.equal(outcomes[0].status, 'fulfilled');
  assert.equal(outcomes[1].status, 'rejected');
  assert.equal(outcomes[1].reason.name, 'TimeoutError');
});

test('the overall deadline returns partial results and stops queued work', async () => {
  let started = 0;
  const { outcomes, deadlineReached } = await runBoundedJobs(
    Array.from({ length: 20 }, (_, index) => index),
    () => {
      started += 1;
      return new Promise(() => {});
    },
    { concurrency: 2, timeoutMs: 500, deadlineMs: 20 },
  );

  assert.equal(deadlineReached, true);
  assert.equal(started, 2);
  assert.equal(outcomes.length, 20);
  assert.ok(outcomes.every((outcome) => outcome.status === 'rejected'));
  assert.ok(outcomes.every((outcome) => outcome.reason.name === 'TimeoutError'));
});

test('partial failures preserve the successful league results', async () => {
  const { outcomes } = await runBoundedJobs(
    ['available', 'unavailable'],
    async (league) => {
      if (league === 'unavailable') throw new Error('feed unavailable');
      return [{ id: 'fixture-1' }];
    },
    { concurrency: 2, timeoutMs: 100, deadlineMs: 200 },
  );

  const fixtures = outcomes.flatMap((outcome) => outcome.status === 'fulfilled' ? outcome.value : []);
  assert.deepEqual(fixtures, [{ id: 'fixture-1' }]);
  assert.equal(outcomes.filter((outcome) => outcome.status === 'rejected').length, 1);
});

test('a total feed failure settles every job instead of waiting forever', async () => {
  const { outcomes } = await runBoundedJobs(
    ['league-a', 'league-b'],
    async () => {
      throw new Error('ESPN unavailable');
    },
    { concurrency: 2, timeoutMs: 100, deadlineMs: 200 },
  );

  assert.equal(outcomes.length, 2);
  assert.ok(outcomes.every((outcome) => outcome.status === 'rejected'));
});

test('cancelling an older refresh rejects it without treating it as a feed failure', async () => {
  const olderController = new AbortController();
  const newerController = new AbortController();
  let activeController = olderController;
  const olderRefresh = runBoundedJobs(
    ['old'],
    (_, __, signal) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
    { signal: olderController.signal, timeoutMs: 500, deadlineMs: 1_000 },
  );

  activeController = newerController;
  olderController.abort();
  await assert.rejects(olderRefresh, { name: 'AbortError' });

  assert.equal(isCurrentRequest(activeController, olderController), false);
  assert.equal(isCurrentRequest(activeController, newerController), true);
  const latest = await runBoundedJobs(
    ['new'],
    async (value) => value,
    { signal: newerController.signal, timeoutMs: 100, deadlineMs: 200 },
  );
  assert.deepEqual(latest.outcomes[0], { status: 'fulfilled', value: 'new' });
});

test('duplicate fixtures are collapsed by event id', () => {
  const unique = dedupeById([
    { id: 'event-1', name: 'first response' },
    { id: 'event-2', name: 'other event' },
    { id: 'event-1', name: 'latest response' },
  ]);

  assert.deepEqual(unique, [
    { id: 'event-1', name: 'latest response' },
    { id: 'event-2', name: 'other event' },
  ]);
});

test('fixtures from a failed date stay visible while successful dates update', () => {
  const now = Date.parse('2026-11-22T12:00:00.000Z');
  const fixture = (id, date) => ({
    id,
    sport: 'soccer',
    league: 'eng.1',
    startTime: `${date}T18:00:00.000Z`,
  });
  const failedDay = getFixtureFeedKey('soccer', 'eng.1', '20261123');
  const previous = [fixture('keep-me', '2026-11-23'), fixture('replace-me', '2026-11-24')];
  const fresh = [fixture('new-fixture', '2026-11-24')];

  assert.deepEqual(
    mergeFixturesForFailedDays(previous, fresh, [failedDay], now).map(({ id }) => id),
    ['keep-me', 'new-fixture'],
  );
});

test('successful empty dates remove old fixtures and expired fixtures are not retained', () => {
  const now = Date.parse('2026-11-22T12:00:00.000Z');
  const oldFixture = {
    id: 'old',
    sport: 'soccer',
    league: 'eng.1',
    startTime: '2026-11-22T10:00:00.000Z',
  };
  const sameDayKey = getFixtureFeedKey('soccer', 'eng.1', '20261122');

  assert.deepEqual(mergeFixturesForFailedDays([oldFixture], [], [], now), []);
  assert.deepEqual(mergeFixturesForFailedDays([oldFixture], [], [sameDayKey], now), []);
});

test('fixtures with the same ESPN id from different leagues do not hide each other', () => {
  const fixtures = dedupeById([
    { id: 'shared-id', sport: 'soccer', league: 'eng.1' },
    { id: 'shared-id', sport: 'soccer', league: 'esp.1' },
  ]);

  assert.equal(fixtures.length, 2);
});
