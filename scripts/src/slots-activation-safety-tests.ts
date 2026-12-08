import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const slotsConfigSource = readFileSync(
  new URL('../../artifacts/jason-sui-launch/src/lib/slots-admin-config.ts', import.meta.url),
  'utf8',
);
const activationSource = readFileSync(
  new URL('../../artifacts/jason-sui-launch/src/components/JasonSlotsHouseActivationControl.tsx', import.meta.url),
  'utf8',
);
const packageId = slotsConfigSource.match(/packageId:\s*"(0x[0-9a-f]+)"/i)?.[1] || '';
const safeReadyState = {
  targetPackageId: packageId,
  verifiedPackageId: packageId,
  paused: true,
  vaultMist: 100_000_000_000n,
  lockedReserveMist: 0n,
  maxBetMist: 2_500_000_000n,
  ownsAdminCap: true,
  expectedWallet: true,
  mainnet: true,
};

function activationAllowed(input: typeof safeReadyState) {
  const reserve = input.maxBetMist * 2_500n / 100n + (input.maxBetMist * 250n) / 10_000n;
  return Boolean(
    input.verifiedPackageId
    && input.verifiedPackageId === input.targetPackageId
    && input.paused
    && input.maxBetMist > 0n
    && input.vaultMist > 0n
    && input.vaultMist >= input.lockedReserveMist + reserve
    && input.ownsAdminCap
    && input.expectedWallet
    && input.mainnet,
  );
}

test('the currently deployed slots package cannot be activated before release verification', () => {
  assert.ok(packageId, 'the live slots package must remain explicitly configured');
  assert.match(slotsConfigSource, /SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID: string \| null = null/);
  assert.match(activationSource, /if \(!releaseVerified\)/);
  assert.equal(activationAllowed({
    ...safeReadyState,
    verifiedPackageId: '',
  }), false);
});

test('activation requires a verified package, paused funded House, reserve, AdminCap, owner, and mainnet wallet', () => {
  assert.match(slotsConfigSource, /input\.verifiedPackageId === input\.targetPackageId/);
  assert.match(slotsConfigSource, /input\.vaultMist >= input\.lockedReserveMist \+ reserve/);
  assert.equal(activationAllowed(safeReadyState), true);
  assert.equal(activationAllowed({ ...safeReadyState, verifiedPackageId: '0xwrong' }), false);
  assert.equal(activationAllowed({ ...safeReadyState, paused: false }), false);
  assert.equal(activationAllowed({ ...safeReadyState, vaultMist: 0n }), false);
  assert.equal(activationAllowed({
    ...safeReadyState,
    vaultMist: 62_562_500_000n - 1n,
  }), false);
  assert.equal(activationAllowed({ ...safeReadyState, ownsAdminCap: false }), false);
  assert.equal(activationAllowed({ ...safeReadyState, expectedWallet: false }), false);
  assert.equal(activationAllowed({ ...safeReadyState, mainnet: false }), false);
});

test('the activation reserve covers the 25x ceiling plus the fee', () => {
  const maxBet = 2_500_000_000n;
  const reserve = maxBet * 2_500n / 100n + (maxBet * 250n) / 10_000n;
  assert.equal(reserve, 62_562_500_000n);
});
