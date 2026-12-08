export const SLOTS_MAINNET = {
  packageId: "0x738b4e99fcbf465da573705967488f67ff4b390527222ef11488cc58f721e7bb",
  typeOriginPackageId: "0x6aab91065da794ec6f9bd2c3fa1a0103b5eb27a39c6976172309501a07c20c8e",
  suiHouseId: "0x7a421452ecfd25eb48fcb0b789beaf994aaa860f07ae32428a3f1f2045b5dc7e",
  jasonHouseId: "0x157ec730e2f2c4705b1d0247ae669b6c5a4961233065b2b9c4e239e961ea9515",
  adminCapId: "0xa10de64a2182f52a4e5164b51495e4e110084f7261a3bc87d1ef8d0ef8fd764c",
  adminOwner: "0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4",
  jasonCoinType: "0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP",
} as const;

// Must remain null until a compatible live package passes private-entrypoint
// verification and controlled real-wallet preview review.
export const SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID: string | null = null;

export function requiredSlotsActivationReserve(maxBetMist: bigint) {
  return maxBetMist * 2_500n / 100n + (maxBetMist * 250n) / 10_000n;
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
