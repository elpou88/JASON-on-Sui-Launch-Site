import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  decodeSicBoOutcome,
  expectedSicBoWin,
  isStandaloneMainnetCasinoPackageId,
  STANDALONE_MAINNET_CASINO_PACKAGE_ID,
} from '@workspace/casino-target';

const sourceRoot = new URL('../../', import.meta.url);
const moveSource = readFileSync(new URL('contracts/jason-casino/sources/jason_casino.move', sourceRoot), 'utf8');
const configSource = readFileSync(new URL('artifacts/jason-sui-launch/src/lib/casino-config.ts', sourceRoot), 'utf8');
const clientRulesSource = readFileSync(new URL('artifacts/jason-sui-launch/src/lib/house-game-rules.ts', sourceRoot), 'utf8');

test('Sic Bo local Move source excludes all 6 triples on both low and high bets', () => {
  assert.match(moveSource, /fun sic_bo_wins\(first: u8, second: u8, third: u8, side: u8\): bool/);
  assert.match(moveSource, /if \(first == second && second == third\) return false;/);
  assert.match(moveSource, /fun test_sic_bo_exhaustive_totals_and_triples\(\)/);

  // Exhaustively verify all 216 (6x6x6) dice rolls
  let lowWins = 0;
  let highWins = 0;
  let triples = 0;
  for (let d1 = 1; d1 <= 6; d1++) {
    for (let d2 = 1; d2 <= 6; d2++) {
      for (let d3 = 1; d3 <= 6; d3++) {
        const isTriple = d1 === d2 && d2 === d3;
        const total = d1 + d2 + d3;
        if (isTriple) {
          triples += 1;
          continue;
        }
        if (total >= 4 && total <= 10) lowWins += 1;
        else if (total >= 11 && total <= 17) highWins += 1;
      }
    }
  }
  assert.equal(triples, 6);
  assert.equal(lowWins, 105);
  assert.equal(highWins, 105);
  assert.equal(lowWins + highWins + triples, 216);

  // Exact gross RTP at 1.90x payout: 105/216 * 1.90 = 92.3611% (house-safe)
  const grossRtp = (lowWins / 216) * 1.90;
  assert.ok(grossRtp > 0.923 && grossRtp < 0.924, `Expected ~0.923611, got ${grossRtp}`);
});

test('Sic Bo Move event encoding matches the client verifier for all 216 rolls', () => {
  assert.match(moveSource, /encode_sic_bo_outcome\(first, second, third\)/);
  assert.match(moveSource, /fun encode_sic_bo_outcome\(first: u8, second: u8, third: u8\): u64/);
  assert.match(clientRulesSource, /if \(game === 'sicbo'\) return expectedSicBoWin\(target, outcome\);/);

  for (let first = 1; first <= 6; first += 1) {
    for (let second = 1; second <= 6; second += 1) {
      for (let third = 1; third <= 6; third += 1) {
        const outcome = first * 100 + second * 10 + third;
        const decoded = decodeSicBoOutcome(outcome);
        assert.deepEqual(decoded?.dice, [first, second, third]);
        assert.equal(decoded?.total, first + second + third);
        assert.equal(decoded?.triple, first === second && second === third);

        const triple = first === second && second === third;
        for (const target of [0, 1]) {
          const expectedWin = !triple && (target === 0
            ? first + second + third >= 4 && first + second + third <= 10
            : first + second + third >= 11 && first + second + third <= 17);
          assert.equal(expectedSicBoWin(target, outcome), expectedWin);
        }
      }
    }
  }
});

test('the fresh mainnet package is the only supported Casino target', () => {
  assert.equal(
    STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    '0xfd4db7b6abd1910eccc6c990e2bc178b09c7cef609f8f06a6cd949c1dc131030',
  );
  assert.equal(isStandaloneMainnetCasinoPackageId(STANDALONE_MAINNET_CASINO_PACKAGE_ID), true);
  assert.equal(
    isStandaloneMainnetCasinoPackageId('0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f'),
    false,
  );
  assert.match(configSource, /isStandaloneMainnetCasinoPackageId\(packageId\)/);
});
