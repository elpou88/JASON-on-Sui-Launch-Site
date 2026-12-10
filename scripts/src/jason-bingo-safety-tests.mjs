import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STANDALONE_MAINNET_CASINO_PACKAGE_ID,
} from '@workspace/casino-target';
import {
  decodeJasonBingoHouseEnabled,
  decodeJasonBingoPendingRoundIds,
  jasonBingoAffordableCards,
  jasonBingoPayoutPerWinningCardMist,
  jasonBingoRequiredReserveMist,
  JASON_BINGO_CARD_PRICE_MIST,
  JASON_BINGO_DRAW_COUNT,
  JASON_BINGO_MAX_CARDS,
  JASON_BINGO_NUMBERS_PER_CARD,
  JASON_BINGO_POOL_SIZE,
  JASON_BINGO_WIN_HITS,
  assertVerifiedJasonBingoRound,
} from '../../artifacts/jason-sui-launch/src/lib/jason-bingo.ts';
import {
  loadCasinoConfig,
  paidBingoPendingReleaseChecks,
} from '../../artifacts/jason-sui-launch/src/lib/casino-config.ts';
import {
  assertKeeperCapability,
  decodePendingBingoRoundIds as decodeWorkerRoundIds,
} from './jason-bingo-keeper.ts';

const root = new URL('../../', import.meta.url);
const moveSource = readFileSync(new URL('contracts/jason-casino/sources/jason_casino.move', root), 'utf8');
const roomSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/JasonPaidBingoRoom.tsx', root), 'utf8');
const casinoSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/JasonCasino.tsx', root), 'utf8');

function createReleaseConfig(overrides = {}) {
  const env = {
    VITE_JASON_CASINO_NETWORK: 'mainnet',
    VITE_JASON_CASINO_STANDALONE_MAINNET: 'true',
    VITE_JASON_CASINO_PACKAGE_ID: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    VITE_JASON_CASINO_PAID_BINGO_ENABLED: 'true',
    VITE_JASON_CASINO_PAID_BINGO_PACKAGE_VERIFIED_ID: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    VITE_JASON_CASINO_PAID_BINGO_ABI_VERIFIED_ID: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    VITE_JASON_CASINO_PAID_BINGO_HOUSES_VERIFIED_ID: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    VITE_JASON_CASINO_PAID_BINGO_KEEPER_VERIFIED_ID: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    VITE_JASON_CASINO_PAID_BINGO_WALLET_PREVIEW_VERIFIED_ID: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    ...overrides,
  };
  return loadCasinoConfig(env);
}

function dynamicListField(packageId, ids, type = 'vector<0x2::object::ID>') {
  const bytes = new Uint8Array([ids.length, ...ids.flatMap((id) => id.match(/.{2}/g).map((byte) => Number.parseInt(byte, 16)))]);
  return {
    name: {
      type: `${packageId}::casino::JasonBingoPendingRoundsKey`,
      bcs: new Uint8Array([1]),
    },
    value: { type, bcs: bytes },
  };
}

function bingoRound(overrides = {}) {
  const cards = Array.from({ length: JASON_BINGO_NUMBERS_PER_CARD }, (_, index) => index + 1);
  const draws = Array.from({ length: JASON_BINGO_DRAW_COUNT }, (_, index) => index + 1);
  return {
    id: `0x${'9'.repeat(64)}`,
    houseId: `0x${'1'.repeat(64)}`,
    player: `0x${'2'.repeat(64)}`,
    cardCount: 1,
    stakeMist: JASON_BINGO_CARD_PRICE_MIST,
    reserveMist: jasonBingoRequiredReserveMist(1),
    phase: 1,
    cards,
    draws,
    hits: [JASON_BINGO_DRAW_COUNT],
    winningCards: [1],
    payoutMist: jasonBingoPayoutPerWinningCardMist(),
    feeMist: 2_500_000n,
    houseRound: 1n,
    payoutClaimed: false,
    ...overrides,
  };
}

test('paid Bingo uses the approved JASON pricing, reserve, and per-card payout', () => {
  assert.equal(JASON_BINGO_CARD_PRICE_MIST, 100_000_000n);
  assert.equal(JASON_BINGO_MAX_CARDS, 100);
  assert.equal(JASON_BINGO_POOL_SIZE, 200);
  assert.equal(JASON_BINGO_NUMBERS_PER_CARD, 100);
  assert.equal(JASON_BINGO_DRAW_COUNT, 20);
  assert.equal(JASON_BINGO_WIN_HITS, 10);
  assert.equal(jasonBingoPayoutPerWinningCardMist(), 160_000_000n);
  assert.equal(jasonBingoRequiredReserveMist(100), 16_250_000_000n);
  assert.equal(jasonBingoAffordableCards(10_100_000_000n, 0n, 1_000_000n, 1_000_000_000n), 62);
  assert.throws(() => jasonBingoRequiredReserveMist(101), /Choose between/);
});

test('settled Bingo cards must match every drawn number and fixed payout', () => {
  assert.equal(assertVerifiedJasonBingoRound(bingoRound()).winningCards[0], 1);
  assert.throws(
    () => assertVerifiedJasonBingoRound(bingoRound({ payoutMist: 159_000_000n })),
    /fixed 1.60× gross payout/,
  );
  assert.throws(
    () => assertVerifiedJasonBingoRound(bingoRound({ hits: [9] })),
    /does not match the verified draw/,
  );
  assert.throws(
    () => assertVerifiedJasonBingoRound(bingoRound({ draws: [...Array.from({ length: 19 }, (_, index) => index + 1), 1] })),
    /20 unique numbers/,
  );
});

test('paid Bingo release pins fail closed and require an exact matching package', () => {
  const ready = createReleaseConfig();
  assert.equal(ready.paidBingoEnabled, true);
  assert.deepEqual(paidBingoPendingReleaseChecks(ready), []);

  const missingKeeper = createReleaseConfig({ VITE_JASON_CASINO_PAID_BINGO_KEEPER_VERIFIED_ID: '' });
  assert.equal(missingKeeper.paidBingoEnabled, false);
  assert.ok(paidBingoPendingReleaseChecks(missingKeeper).includes('independent keeper verification'));

  const wrongAbi = createReleaseConfig({ VITE_JASON_CASINO_PAID_BINGO_ABI_VERIFIED_ID: '0x1234' });
  assert.equal(wrongAbi.paidBingoEnabled, false);
  assert.ok(paidBingoPendingReleaseChecks(wrongAbi).includes('published ABI and result review'));
});

test('pending round field decoding rejects malformed values and defaults to no rounds', () => {
  const packageId = STANDALONE_MAINNET_CASINO_PACKAGE_ID;
  const roundId = 'a'.repeat(64);
  const field = dynamicListField(packageId, [roundId]);
  const clientDecoded = decodeJasonBingoPendingRoundIds([field], packageId);
  const workerDecoded = decodeWorkerRoundIds([field], packageId);
  assert.deepEqual(clientDecoded, [`0x${roundId}`]);
  assert.deepEqual(workerDecoded, clientDecoded);
  assert.deepEqual(decodeJasonBingoPendingRoundIds([], packageId), []);
  assert.equal(decodeJasonBingoHouseEnabled([], packageId), false);
  assert.equal(decodeJasonBingoHouseEnabled([{
    name: {
      type: `${packageId}::casino::JasonBingoEnabledKey`,
      bcs: new Uint8Array([1]),
    },
    value: { type: 'bool', bcs: new Uint8Array([1]) },
  }], packageId), true);
  assert.throws(() => decodeJasonBingoPendingRoundIds([dynamicListField(packageId, [], 'vector<u64>')], packageId), /valid vector/);
});

test('keeper capability must belong to the distinct keeper and exact House', () => {
  const packageId = STANDALONE_MAINNET_CASINO_PACKAGE_ID;
  const keeper = `0x${'3'.repeat(64)}`;
  const house = `0x${'4'.repeat(64)}`;
  const admin = `0x${'5'.repeat(64)}`;
  const revenue = `0x${'6'.repeat(64)}`;
  const capability = {
    type: `${packageId}::casino::JasonBingoKeeperCap`,
    owner: { AddressOwner: keeper },
    json: { fields: { house_id: house, keeper } },
  };
  assertKeeperCapability({
    capability,
    originalPackageId: packageId,
    houseId: house,
    keeperAddress: keeper,
    adminAddress: admin,
    revenueRecipient: revenue,
  });
  assert.throws(() => assertKeeperCapability({
    capability,
    originalPackageId: packageId,
    houseId: house,
    keeperAddress: keeper,
    adminAddress: keeper,
    revenueRecipient: revenue,
  }), /separate from the Casino AdminCap wallet/);
});

test('paid Bingo UI keeps purchases separate from generic one-number play and hides pending results', () => {
  assert.match(moveSource, /entry fun buy_jason_bingo_cards/);
  assert.match(moveSource, /entry fun settle_jason_bingo_round/);
  assert.match(moveSource, /entry fun claim_jason_bingo_payout/);
  assert.match(moveSource, /recipient != tx_context::sender\(ctx\)/);
  assert.match(moveSource, /game <= GAME_DUCK_RACE && game != GAME_BINGO, E_GAME_NOT_SUPPORTED/);
  assert.match(moveSource, /card_count > 0 && card_count <= BINGO_MAX_CARDS/);
  assert.match(moveSource, /house_has_reserve_room\(balance::value\(&house\.vault\), locked_reserve\(&house\.id\), reserve\)/);
  assert.match(roomSource, /No card numbers or draws are included in this wallet approval/);
  assert.match(roomSource, /generate and publish your random card numbers and 20 calls with Sui randomness after purchase confirmation/);
  assert.match(casinoSource, /Paid Bingo uses fixed JASON card purchases and independent keeper settlement/);
  assert.match(casinoSource, /<JasonPaidBingoRoom/);
});
