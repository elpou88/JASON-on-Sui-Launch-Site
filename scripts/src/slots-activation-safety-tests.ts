import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isSlotsHouseActivationAllowed,
  requiredSlotsActivationReserve,
  SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID,
  SLOTS_MAINNET,
} from '../../artifacts/jason-sui-launch/src/lib/slots-admin-config';

const safeReadyState = {
  targetPackageId: SLOTS_MAINNET.packageId,
  verifiedPackageId: SLOTS_MAINNET.packageId,
  paused: true,
  vaultMist: 100_000_000_000n,
  lockedReserveMist: 0n,
  maxBetMist: 2_500_000_000n,
  ownsAdminCap: true,
  expectedWallet: true,
  mainnet: true,
};

test('the currently deployed slots package cannot be activated before release verification', () => {
  assert.equal(SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID, null);
  assert.equal(isSlotsHouseActivationAllowed({
    ...safeReadyState,
    verifiedPackageId: SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID,
  }), false);
});

test('activation requires a verified package, paused funded House, reserve, AdminCap, owner, and mainnet wallet', () => {
  assert.equal(isSlotsHouseActivationAllowed(safeReadyState), true);
  assert.equal(isSlotsHouseActivationAllowed({ ...safeReadyState, verifiedPackageId: '0xwrong' }), false);
  assert.equal(isSlotsHouseActivationAllowed({ ...safeReadyState, paused: false }), false);
  assert.equal(isSlotsHouseActivationAllowed({ ...safeReadyState, vaultMist: 0n }), false);
  assert.equal(isSlotsHouseActivationAllowed({
    ...safeReadyState,
    vaultMist: requiredSlotsActivationReserve(safeReadyState.maxBetMist) - 1n,
  }), false);
  assert.equal(isSlotsHouseActivationAllowed({ ...safeReadyState, ownsAdminCap: false }), false);
  assert.equal(isSlotsHouseActivationAllowed({ ...safeReadyState, expectedWallet: false }), false);
  assert.equal(isSlotsHouseActivationAllowed({ ...safeReadyState, mainnet: false }), false);
});

test('the activation reserve covers the 25x ceiling plus the fee', () => {
  const maxBet = 2_500_000_000n;
  assert.equal(requiredSlotsActivationReserve(maxBet), 62_562_500_000n);
});
