import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STANDALONE_MAINNET_CASINO_PACKAGE_ID,
} from '@workspace/casino-target';
import {
  canEnableJasonBingoOnHouse,
  decodeJasonBingoHouseEnabled,
  decodeJasonBingoKeeperAddress,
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
  parseJasonBingoRound,
  validateJasonBingoKeeperCandidate,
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
const jasonAdminSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/JasonHouseAdminControl.tsx', root), 'utf8');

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

test('parseJasonBingoRound decodes Sui gRPC base64 vector<u8> fields for pending and settled rounds', () => {
  const roundId = `0x${'9'.repeat(64)}`;
  const houseId = `0x${'1'.repeat(64)}`;
  const player = `0x${'2'.repeat(64)}`;

  const pending = parseJasonBingoRound(roundId, {
    house_id: houseId,
    player,
    card_count: '1',
    stake_amount: JASON_BINGO_CARD_PRICE_MIST.toString(),
    reserve_amount: jasonBingoRequiredReserveMist(1).toString(),
    phase: 0,
    card_numbers: '',
    draw_numbers: '',
    card_hits: '',
    winning_cards: '',
    payout_amount: '0',
    fee_amount: '2500000',
    house_round: '0',
    payout_claimed: false,
  });
  assert.equal(pending.phase, 0);
  assert.deepEqual(pending.cards, []);
  assert.deepEqual(pending.draws, []);

  const cardBytes = Uint8Array.from({ length: JASON_BINGO_NUMBERS_PER_CARD }, (_, index) => index + 1);
  const drawBytes = Uint8Array.from({ length: JASON_BINGO_DRAW_COUNT }, (_, index) => index + 1);
  const settled = parseJasonBingoRound(roundId, {
    fields: {
      house_id: houseId,
      player,
      card_count: '1',
      stake_amount: JASON_BINGO_CARD_PRICE_MIST.toString(),
      reserve_amount: jasonBingoRequiredReserveMist(1).toString(),
      phase: 1,
      card_numbers: Buffer.from(cardBytes).toString('base64'),
      draw_numbers: Buffer.from(drawBytes).toString('base64'),
      card_hits: Buffer.from(Uint8Array.from([JASON_BINGO_DRAW_COUNT])).toString('base64'),
      winning_cards: Buffer.from(Uint8Array.from([1])).toString('base64'),
      payout_amount: jasonBingoPayoutPerWinningCardMist().toString(),
      fee_amount: '2500000',
      house_round: '1',
      payout_claimed: false,
    },
  });
  assert.equal(settled.phase, 1);
  assert.equal(settled.cards.length, JASON_BINGO_NUMBERS_PER_CARD);
  assert.equal(settled.draws.length, JASON_BINGO_DRAW_COUNT);
  assert.deepEqual(settled.hits, [JASON_BINGO_DRAW_COUNT]);
  assert.deepEqual(settled.winningCards, [1]);

  assert.throws(() => parseJasonBingoRound(roundId, {
    house_id: houseId,
    player,
    card_count: '1',
    stake_amount: JASON_BINGO_CARD_PRICE_MIST.toString(),
    reserve_amount: jasonBingoRequiredReserveMist(1).toString(),
    phase: 0,
    card_numbers: 'not!valid!base64',
    draw_numbers: '',
    card_hits: '',
    winning_cards: '',
    payout_amount: '0',
    fee_amount: '2500000',
    house_round: '0',
    payout_claimed: false,
  }), /missing or malformed/);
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
  assert.match(roomSource, /finalized\.Transaction\?\.status\?\.success/);
  assert.match(roomSource, /finalized\.Transaction\.events/);
  assert.match(casinoSource, /Paid Bingo uses fixed JASON card purchases and independent keeper settlement/);
  assert.match(casinoSource, /<JasonPaidBingoRoom/);
});

test('admin Bingo keeper decoder, validation, and release-readiness checks enforce contract rules', () => {
  const packageId = STANDALONE_MAINNET_CASINO_PACKAGE_ID;
  const keeperHex = '7'.repeat(64);
  const keeperBytes = Uint8Array.from(keeperHex.match(/.{2}/g).map((byte) => Number.parseInt(byte, 16)));
  const keeperField = {
    name: {
      type: `${packageId}::casino::JasonBingoKeeperKey`,
      bcs: new Uint8Array([1]),
    },
    value: { type: 'address', bcs: keeperBytes },
  };
  assert.equal(decodeJasonBingoKeeperAddress([], packageId), null);
  assert.equal(decodeJasonBingoKeeperAddress([keeperField], packageId), `0x${keeperHex}`);
  assert.throws(() => decodeJasonBingoKeeperAddress([keeperField, keeperField], packageId), /duplicate Bingo keeper/);
  assert.throws(() => decodeJasonBingoKeeperAddress([{
    ...keeperField,
    value: { type: 'address', bcs: new Uint8Array([1, 2, 3]) },
  }], packageId), /32-byte Sui address/);

  const admin = `0x${'a'.repeat(64)}`;
  const revenue = `0x${'b'.repeat(64)}`;
  assert.equal(validateJasonBingoKeeperCandidate({ candidate: 'not-an-address', adminAddress: admin, revenueRecipient: revenue }).ok, false);
  assert.equal(validateJasonBingoKeeperCandidate({ candidate: '0x0', adminAddress: admin, revenueRecipient: revenue }).ok, false);
  assert.equal(validateJasonBingoKeeperCandidate({ candidate: admin, adminAddress: admin, revenueRecipient: revenue }).ok, false);
  assert.equal(validateJasonBingoKeeperCandidate({ candidate: revenue, adminAddress: admin, revenueRecipient: revenue }).ok, false);
  const validKeeper = validateJasonBingoKeeperCandidate({ candidate: '0x7', adminAddress: admin, revenueRecipient: revenue });
  assert.equal(validKeeper.ok, true);
  assert.equal(validKeeper.normalized, `0x${'0'.repeat(63)}7`);

  const baseHouse = {
    vaultMist: 1_000_000_000n,
    minBet: 1_000_000n,
    maxBet: 1_000_000_000n,
    maxPayoutBps: 500n,
  };
  assert.equal(canEnableJasonBingoOnHouse({ keeperAddress: null, house: baseHouse, lockedReserveMist: 0n }).ok, false);
  assert.equal(canEnableJasonBingoOnHouse({ keeperAddress: `0x${keeperHex}`, house: { ...baseHouse, vaultMist: 160_000_000n }, lockedReserveMist: 0n }).ok, false);
  assert.equal(canEnableJasonBingoOnHouse({ keeperAddress: `0x${keeperHex}`, house: { ...baseHouse, maxBet: 50_000_000n }, lockedReserveMist: 0n }).ok, false);
  assert.equal(canEnableJasonBingoOnHouse({ keeperAddress: `0x${keeperHex}`, house: { ...baseHouse, maxPayoutBps: 150n }, lockedReserveMist: 0n }).ok, false);
  assert.equal(canEnableJasonBingoOnHouse({ keeperAddress: `0x${keeperHex}`, house: baseHouse, lockedReserveMist: 0n }).ok, true);

  assert.match(jasonAdminSource, /readCasinoHouseReservationState/);
  assert.match(jasonAdminSource, /'set_jason_bingo_keeper'/);
  assert.match(jasonAdminSource, /'set_jason_bingo_enabled'/);
  assert.match(jasonAdminSource, /JasonBingoKeeperChangedEvent/);
  assert.match(jasonAdminSource, /JasonBingoReleaseChangedEvent/);
});
