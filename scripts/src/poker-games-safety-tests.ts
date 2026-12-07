import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCasinoTarget, isPokerGamesPackageVerified } from '@workspace/casino-target';

const testPackageId = '0xabc';
const sourceRoot = new URL('../../', import.meta.url);
const moveSource = readFileSync(new URL('contracts/jason-casino/sources/poker_games.move', sourceRoot), 'utf8');
const configSource = readFileSync(new URL('artifacts/jason-sui-launch/src/lib/casino-config.ts', sourceRoot), 'utf8');

test('poker-game transactions require an exact package pin and stay off mainnet', () => {
  assert.equal(isPokerGamesPackageVerified({
    enabled: true,
    network: 'testnet',
    packageId: testPackageId,
    verifiedPackageId: testPackageId,
  }), true);

  assert.equal(isPokerGamesPackageVerified({
    enabled: true,
    network: 'testnet',
    packageId: testPackageId,
    verifiedPackageId: '0xdef',
  }), false);

  assert.equal(isPokerGamesPackageVerified({
    enabled: true,
    network: 'mainnet',
    packageId: testPackageId,
    verifiedPackageId: testPackageId,
  }), false);

  assert.equal(isPokerGamesPackageVerified({
    enabled: false,
    network: 'testnet',
    packageId: testPackageId,
    verifiedPackageId: testPackageId,
  }), false);
  assert.match(configSource, /isPokerGamesPackageVerified\(\{/);
});

test('poker-game transaction targets resolve to the isolated poker_games module', () => {
  assert.equal(
    buildCasinoTarget({ network: 'testnet', packageId: testPackageId }, 'poker_games', 'deal_sui_video_poker'),
    `${testPackageId}::poker_games::deal_sui_video_poker`,
  );
  assert.equal(
    buildCasinoTarget({ network: 'testnet', packageId: testPackageId }, 'poker_games', 'play_jason_three_card'),
    `${testPackageId}::poker_games::play_jason_three_card`,
  );
});

test('poker-game entrypoints are private, include SUI/JASON paths, and use claim-based payouts', () => {
  assert.doesNotMatch(moveSource, /\bpublic\s+entry\s+fun\b/);
  for (const fn of [
    'deal_sui_video_poker',
    'deal_jason_video_poker',
    'draw_sui_video_poker',
    'draw_jason_video_poker',
    'expire_sui_video_poker',
    'expire_jason_video_poker',
    'deal_sui_three_card',
    'deal_jason_three_card',
    'play_sui_three_card',
    'play_jason_three_card',
    'fold_sui_three_card',
    'fold_jason_three_card',
    'expire_sui_three_card',
    'expire_jason_three_card',
    'claim_sui_poker_payout',
    'claim_jason_poker_payout',
  ]) {
    assert.match(moveSource, new RegExp(`entry fun ${fn}\\b`), `${fn} is missing`);
  }
  assert.match(moveSource, /poker_draft::video_poker_gross_return_bps/);
  assert.match(moveSource, /poker_draft::three_card_gross_return_bps/);
  assert.match(moveSource, /public struct PokerPayout<phantom T> has key/);
});

test('exact combinatorial Three-Card Poker single-stake 1.90x RTP is strictly house-safe (94.8536%)', () => {
  function score3(c0: number, c1: number, c2: number) {
    let r0 = c0 >> 2, r1 = c1 >> 2, r2 = c2 >> 2;
    const s0 = c0 & 3, s1 = c1 & 3, s2 = c2 & 3;
    if (r0 < r1) { const t = r0; r0 = r1; r1 = t; }
    if (r1 < r2) { const t = r1; r1 = r2; r2 = t; }
    if (r0 < r1) { const t = r0; r0 = r1; r1 = t; }
    const flush = s0 === s1 && s1 === s2;
    const wheel = r0 === 12 && r1 === 1 && r2 === 0;
    const straight = wheel || (r0 === r1 + 1 && r1 === r2 + 1);
    const sTop = wheel ? 1 : r0;
    if (straight && flush) return (5 << 12) | (sTop << 8);
    if (r0 === r1 && r1 === r2) return (4 << 12) | (r0 << 8);
    if (straight) return (3 << 12) | (sTop << 8);
    if (flush) return (2 << 12) | (r0 << 8) | (r1 << 4) | r2;
    if (r0 === r1) return (1 << 12) | (r0 << 8) | (r2 << 4);
    if (r1 === r2) return (1 << 12) | (r1 << 8) | (r0 << 4);
    return (r0 << 8) | (r1 << 4) | r2;
  }

  const allHands: Array<[number, number, number, number]> = [];
  for (let a = 0; a < 50; a++)
    for (let b = a + 1; b < 51; b++)
      for (let c = b + 1; c < 52; c++)
        allHands.push([a, b, c, score3(a, b, c)]);

  const canonical = new Map<string, { rep: [number, number, number, number]; count: number }>();
  for (const h of allHands) {
    const key = `${h[0] >> 2},${h[1] >> 2},${h[2] >> 2},${((h[0] & 3) === (h[1] & 3) && (h[1] & 3) === (h[2] & 3)) ? 1 : 0}`;
    const existing = canonical.get(key);
    if (existing) existing.count += 1;
    else canonical.set(key, { rep: h, count: 1 });
  }

  let total = 0;
  let wins = 0;
  for (const { rep, count } of canonical.values()) {
    const [pa, pb, pc, ps] = rep;
    let w = 0, n = 0;
    for (const h of allHands) {
      if (h[0] === pa || h[0] === pb || h[0] === pc || h[1] === pa || h[1] === pb || h[1] === pc || h[2] === pa || h[2] === pb || h[2] === pc) continue;
      n += 1;
      if (ps > h[3]) w += 1;
    }
    wins += w * count;
    total += n * count;
  }

  assert.equal(total, 22_100 * 18_424);
  const grossRtp = (wins / total) * 1.90;
  assert.ok(grossRtp > 0.948 && grossRtp < 0.949, `Expected ~0.948536, got ${grossRtp}`);
});
