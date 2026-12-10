import { HOUSE_GAME_IDS, maximumHouseGamePayoutBps, type HouseGameId } from './house-game-rules';
import {
  JASON_BINGO_CARD_PRICE_MIST,
  JASON_BINGO_MAX_CARDS,
} from './jason-bingo';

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

export type HouseGameReservePreviewRow = {
  game: HouseGameId;
  current: HouseGameReserveRow;
  proposed: HouseGameReserveRow;
  reserveChangeMist: bigint;
};

export function calculateHouseGameReserveRows(input: {
  asset?: 'SUI' | 'JASON';
  maxBetMist: bigint;
  housePayoutCapBps: bigint;
  vaultMist: bigint;
  lockedReserveMist: bigint;
}): HouseGameReserveRow[] {
  const lockedReserveExceedsVault = input.lockedReserveMist > input.vaultMist;
  const freeVaultMist = lockedReserveExceedsVault
    ? 0n
    : input.vaultMist - input.lockedReserveMist;

  const asset = input.asset ?? 'JASON';
  const games = asset === 'SUI' ? HOUSE_GAME_IDS.filter((game) => game !== 'bingo') : HOUSE_GAME_IDS;
  return games.map((game) => {
    const requiredPayoutCapBps = maximumHouseGamePayoutBps(game);
    const wagerForReserve = game === 'bingo'
      ? JASON_BINGO_CARD_PRICE_MIST * BigInt(JASON_BINGO_MAX_CARDS)
      : input.maxBetMist;
    const maxPayoutMist = wagerForReserve * requiredPayoutCapBps / 100n;
    const feeReserveMist = wagerForReserve * HOUSE_FEE_BPS / BASIS_POINTS;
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

export function calculateHouseGameReservePreviewRows(input: {
  asset?: 'SUI' | 'JASON';
  currentMaxBetMist: bigint;
  proposedMaxBetMist: bigint;
  housePayoutCapBps: bigint;
  vaultMist: bigint;
  lockedReserveMist: bigint;
}): HouseGameReservePreviewRow[] {
  const sharedInput = {
    asset: input.asset,
    housePayoutCapBps: input.housePayoutCapBps,
    vaultMist: input.vaultMist,
    lockedReserveMist: input.lockedReserveMist,
  };
  const currentRows = calculateHouseGameReserveRows({
    ...sharedInput,
    maxBetMist: input.currentMaxBetMist,
  });
  const proposedRows = calculateHouseGameReserveRows({
    ...sharedInput,
    maxBetMist: input.proposedMaxBetMist,
  });

  return currentRows.map((current, index) => {
    const proposed = proposedRows[index];
    if (!proposed || proposed.game !== current.game) {
      throw new Error(`Reserve preview rows are misaligned for ${current.game}.`);
    }
    return {
      game: current.game,
      current,
      proposed,
      reserveChangeMist: proposed.requiredReserveMist - current.requiredReserveMist,
    };
  });
}
