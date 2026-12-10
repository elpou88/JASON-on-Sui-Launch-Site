export const SLOTS_MAINNET = {
  packageId: "0x1dd0fa764455d889a97b962020c089fa47344ae3405824091bebc4a113abfd41",
  typeOriginPackageId: "0x1dd0fa764455d889a97b962020c089fa47344ae3405824091bebc4a113abfd41",
  suiHouseId: "0x38645a914e4c48ad8646af9c2c337950de60feea2cd893d2233547ba11972081",
  jasonHouseId: "0xe15f2d49492178305ab981ede632939e3c8da5170c9fc7d10acedf756c620224",
  adminCapId: "0xdd03f31eefb7e6ddbb92645bd494ba8b9303250298ffc6c72512ebe3b3cf5c2d",
  adminOwner: "0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4",
  jasonCoinType: "0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP",
} as const;

// The secure package and Houses are live; owner approved unlocking /admin
// funding, limit updates, and unpause controls for controlled mainnet launch.
export const SLOTS_MAINNET_RELEASE_ENABLED = true;

// Verified secure Slots package with private reveal_slot_spin_safe and
// on-chain 25.025x reserve check before unpausing.
export const SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID: string | null = SLOTS_MAINNET.packageId;

export type SlotsActivationHouseState = {
  paused: boolean;
  vaultMist: bigint;
  lockedReserveMist: bigint;
  minBetMist: bigint;
  maxBetMist: bigint;
  round: bigint;
};

export function requiredSlotsActivationReserve(maxBetMist: bigint) {
  return maxBetMist * 2_500n / 100n + (maxBetMist * 250n) / 10_000n;
}

export function isSameSlotsActivationHouseState(
  before: SlotsActivationHouseState,
  current: SlotsActivationHouseState,
) {
  return before.paused === current.paused
    && before.vaultMist === current.vaultMist
    && before.lockedReserveMist === current.lockedReserveMist
    && before.minBetMist === current.minBetMist
    && before.maxBetMist === current.maxBetMist
    && before.round === current.round;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function assertSlotsActivationSimulationSucceeded(simulation: unknown) {
  const result = asRecord(simulation);
  if (!result) {
    throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
  }
  if ('FailedTransaction' in result) {
    const failed = asRecord(result.FailedTransaction);
    const status = asRecord(failed?.status);
    const detail = asRecord(status?.error);
    throw new Error(
      typeof detail?.message === 'string' && detail.message
        ? detail.message
        : 'The exact activation failed mainnet simulation.',
    );
  }
  const transaction = asRecord(result.Transaction);
  if (!transaction) {
    throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
  }
  const effects = asRecord(transaction.effects);
  const status = asRecord(effects?.status);
  if (status?.success !== true) {
    throw new Error(
      typeof status?.error === 'string' && status.error
        ? status.error
        : 'The exact activation did not pass mainnet simulation.',
    );
  }
}

export function isSlotsHouseActivationAllowed(input: {
  targetPackageId: string;
  verifiedPackageId: string | null;
  paused: boolean;
  vaultMist: bigint;
  lockedReserveMist: bigint;
  maxBetMist: bigint;
  ownsAdminCap: boolean;
  expectedWallet: boolean;
  mainnet: boolean;
}) {
  const reserve = requiredSlotsActivationReserve(input.maxBetMist);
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

export const SLOTS_MAINNET_ADMIN_CAP_TYPE =
  `${SLOTS_MAINNET.typeOriginPackageId}::slots::AdminCap`;

export function slotsHouseType(coinType: string) {
  return `${SLOTS_MAINNET.typeOriginPackageId}::slots::SlotHouse<${coinType}>`;
}
