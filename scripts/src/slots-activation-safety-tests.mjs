import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  assertSlotsActivationSimulationSucceeded,
  isSameSlotsActivationHouseState,
  isSlotsHouseActivationAllowed,
  requiredSlotsActivationReserve,
  SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID,
  SLOTS_MAINNET_RELEASE_ENABLED,
  SLOTS_MAINNET,
} from '../../artifacts/jason-sui-launch/src/lib/slots-admin-config.ts';

const adminControlSource = readFileSync(
  new URL('../../artifacts/jason-sui-launch/src/components/JasonSlotsHouseAdminControl.tsx', import.meta.url),
  'utf8',
);
const activationSource = readFileSync(
  new URL('../../artifacts/jason-sui-launch/src/components/JasonSlotsHouseActivationControl.tsx', import.meta.url),
  'utf8',
);
const suiHouseAdminSource = readFileSync(
  new URL('../../artifacts/jason-sui-launch/src/components/SuiSlotsHouseAdminControl.tsx', import.meta.url),
  'utf8',
);
const secureSlotsManifest = readFileSync(
  new URL('../../contracts/jason-slots-secure/Move.toml', import.meta.url),
  'utf8',
);
const secureSlotsSource = readFileSync(
  new URL('../../contracts/jason-slots-secure/sources/slots.move', import.meta.url),
  'utf8',
);
const isolatedSlotsSource = readFileSync(
  new URL('../../contracts/jason-slots-isolated/sources/slots.move', import.meta.url),
  'utf8',
);
const slotsConfigSource = readFileSync(
  new URL('../../artifacts/jason-sui-launch/src/lib/jason-slots-config.ts', import.meta.url),
  'utf8',
);
const house = {
  paused: true,
  vaultMist: 100_000_000_000n,
  lockedReserveMist: 0n,
  minBetMist: 1_000_000n,
  maxBetMist: 2_500_000_000n,
  round: 0n,
};
const eligibleActivation = {
  targetPackageId: SLOTS_MAINNET.packageId,
  verifiedPackageId: SLOTS_MAINNET.packageId,
  ...house,
  ownsAdminCap: true,
  expectedWallet: true,
  mainnet: true,
};

test('activation remains unavailable until the deployed package passes release verification', () => {
  assert.equal(SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID, null);
  assert.equal(isSlotsHouseActivationAllowed({
    ...eligibleActivation,
    verifiedPackageId: SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID,
  }), false);
  assert.match(activationSource, /if \(!releaseVerified\)/);
  assert.match(activationSource, /disabled=\{!canActivate\}/);
});

test('published secure package is pinned while mainnet admin actions stay blocked', () => {
  assert.equal(SLOTS_MAINNET_RELEASE_ENABLED, false);
  assert.equal(SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID, null);
  assert.equal(SLOTS_MAINNET.packageId, '0x1dd0fa764455d889a97b962020c089fa47344ae3405824091bebc4a113abfd41');
  assert.equal(SLOTS_MAINNET.typeOriginPackageId, SLOTS_MAINNET.packageId);
  assert.equal(SLOTS_MAINNET.suiHouseId, '0x38645a914e4c48ad8646af9c2c337950de60feea2cd893d2233547ba11972081');
  assert.equal(SLOTS_MAINNET.jasonHouseId, '0xe15f2d49492178305ab981ede632939e3c8da5170c9fc7d10acedf756c620224');
  assert.match(slotsConfigSource, /export const STANDALONE_MAINNET_SLOTS_PACKAGE_ID =\s+"0x1dd0fa764455d889a97b962020c089fa47344ae3405824091bebc4a113abfd41";/);
  assert.match(adminControlSource, /if \(!SLOTS_MAINNET_RELEASE_ENABLED\)/);
  assert.match(suiHouseAdminSource, /if \(!SLOTS_MAINNET_RELEASE_ENABLED\)/);
});

test('fresh Slots package uses a new type namespace and transaction-only safe reveal', () => {
  assert.match(secureSlotsManifest, /name = "jason_slots_secure"/);
  assert.match(secureSlotsSource, /module jason_slots_secure::slots;/);
  assert.match(secureSlotsSource, /^\s*entry fun reveal_slot_spin_safe/m);
  assert.doesNotMatch(secureSlotsSource, /^\s*public entry fun reveal_slot_spin_safe/m);
});

test('both local Slots sources enforce reserve headroom before unpausing', () => {
  for (const source of [secureSlotsSource, isolatedSlotsSource]) {
    assert.match(source, /if \(!paused\)\s*\{\s*assert!\([\s\S]*required_activation_reserve/);
    assert.match(source, /fun required_activation_reserve\(max_bet: u64, locked_reserve: u64\): u64/);
    assert.match(source, /fun unpause_rejects_empty_sui_house\(\)/);
    assert.match(source, /fun unpause_rejects_underreserved_jason_house\(\)/);
    assert.match(source, /fun unpause_allows_fully_reserved_sui_house\(\)/);
    assert.match(source, /fun unpause_allows_fully_reserved_jason_house\(\)/);
  }
});

test('activation rejects wrong package, wallet, network, and an already active House', () => {
  assert.equal(isSlotsHouseActivationAllowed(eligibleActivation), true);
  assert.equal(isSlotsHouseActivationAllowed({ ...eligibleActivation, verifiedPackageId: '0xwrong' }), false);
  assert.equal(isSlotsHouseActivationAllowed({ ...eligibleActivation, ownsAdminCap: false }), false);
  assert.equal(isSlotsHouseActivationAllowed({ ...eligibleActivation, expectedWallet: false }), false);
  assert.equal(isSlotsHouseActivationAllowed({ ...eligibleActivation, mainnet: false }), false);
  assert.equal(isSlotsHouseActivationAllowed({ ...eligibleActivation, paused: false }), false);
});

test('activation rejects an empty or under-reserved House', () => {
  const required = requiredSlotsActivationReserve(house.maxBetMist);
  assert.equal(required, 62_562_500_000n);
  assert.equal(isSlotsHouseActivationAllowed({
    ...eligibleActivation,
    vaultMist: 0n,
  }), false);
  assert.equal(isSlotsHouseActivationAllowed({
    ...eligibleActivation,
    vaultMist: house.lockedReserveMist + required - 1n,
  }), false);
  assert.equal(isSlotsHouseActivationAllowed({
    ...eligibleActivation,
    maxBetMist: 0n,
  }), false);
});

test('activation detects a House state change before wallet approval', () => {
  assert.equal(isSameSlotsActivationHouseState(house, { ...house }), true);
  for (const changed of [
    { ...house, paused: false },
    { ...house, vaultMist: house.vaultMist - 1n },
    { ...house, lockedReserveMist: 1n },
    { ...house, maxBetMist: house.maxBetMist - 1n },
    { ...house, minBetMist: house.minBetMist + 1n },
    { ...house, round: 1n },
  ]) {
    assert.equal(isSameSlotsActivationHouseState(house, changed), false);
  }
  assert.match(activationSource, /isSameSlotsActivationHouseState\(initial\.house, afterSimulation\.house\)/);
  assert.match(activationSource, /isSameSlotsActivationHouseState\(initial\.house, beforeApproval\.house\)/);
});

test('wallet approval requires successful simulation of the exact transaction', () => {
  assert.doesNotThrow(() => assertSlotsActivationSimulationSucceeded({
    Transaction: { effects: { status: { success: true } } },
  }));
  assert.throws(() => assertSlotsActivationSimulationSucceeded({
    FailedTransaction: { status: { error: { message: 'simulation rejected' } } },
  }), /simulation rejected/);
  assert.throws(() => assertSlotsActivationSimulationSucceeded({
    Transaction: { effects: { status: { success: false, error: 'simulation failed' } } },
  }), /simulation failed/);
  assert.throws(() => assertSlotsActivationSimulationSucceeded({}), /no transaction result/);
  assert.match(activationSource, /assertSlotsActivationSimulationSucceeded\(simulation\)/);
});

test('deposits cannot unpause or activate the House', () => {
  const start = adminControlSource.indexOf('const depositJason = async () =>');
  const end = adminControlSource.indexOf('const house = snapshot?.house;', start);
  assert.ok(start >= 0 && end > start, 'the JASON deposit action must be present');
  const depositSource = adminControlSource.slice(start, end);
  assert.doesNotMatch(depositSource, /set_paused|pure\.bool\(false\)/);
  assert.match(depositSource, /parsed\.paused === initial\.house\.paused/);
});

test('activation and other slots admin actions share one in-flight lock', () => {
  assert.match(adminControlSource, /onAcquireAdminAction=\{acquireAdminAction\}/);
  assert.match(adminControlSource, /onReleaseAdminAction=\{releaseAdminAction\}/);
  assert.match(activationSource, /if \(!onAcquireAdminAction\(\)\)/);
  assert.match(activationSource, /onReleaseAdminAction\(\)/);
});
