import { HOUSE_GAME_IDS, maximumHouseGamePayoutBps, type HouseGameId } from './house-game-rules';

const HOUSE_FEE_BPS = 250n;
const BASIS_POINTS = 10_000n;

export type HouseGameReserveRow = {
  game: HouseGameId;
  requiredPayoutCapBps: bigint;
  maxPayoutMist: bigint;
  feeReserveMist: bigint;
  requiredReserveMist: bigint;
  freeVaultMist: bigint;
  capSufficient: boolean;
  reserveCovered: boolean;
  lockedReserveExceedsVault: boolean;
  shortfallMist: bigint;
};

export function calculateHouseGameReserveRows(input: {
  maxBetMist: bigint;
  housePayoutCapBps: bigint;
  vaultMist: bigint;
  lockedReserveMist: bigint;
}): HouseGameReserveRow[] {
  const lockedReserveExceedsVault = input.lockedReserveMist > input.vaultMist;
  const freeVaultMist = lockedReserveExceedsVault
    ? 0n
    : input.vaultMist - input.lockedReserveMist;

  return HOUSE_GAME_IDS.map((game) => {
    const requiredPayoutCapBps = maximumHouseGamePayoutBps(game);
    const maxPayoutMist = input.maxBetMist * requiredPayoutCapBps / 100n;
    const feeReserveMist = input.maxBetMist * HOUSE_FEE_BPS / BASIS_POINTS;
    const requiredReserveMist = maxPayoutMist + feeReserveMist;
    const capSufficient = input.housePayoutCapBps >= requiredPayoutCapBps;
    const reserveCovered = !lockedReserveExceedsVault && freeVaultMist >= requiredReserveMist;

    return {
      game,
      requiredPayoutCapBps,
      maxPayoutMist,
      feeReserveMist,
      requiredReserveMist,
      freeVaultMist,
      capSufficient,
      reserveCovered,
      lockedReserveExceedsVault,
      shortfallMist: reserveCovered ? 0n : requiredReserveMist > freeVaultMist
        ? requiredReserveMist - freeVaultMist
        : 0n,
    };
  });
}
