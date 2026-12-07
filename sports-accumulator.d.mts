export const MIN_ACCUMULATOR_LEGS: number;
export const MAX_ACCUMULATOR_LEGS: number;
export const ACCUMULATOR_VOID_GRACE_MS: number;
export const ACCUMULATOR_VOID_REASON: Readonly<{
  cancelled: 0;
  abandoned: 1;
  postponedTimeout: 2;
}>;
export const SPORTS_MARKET: Readonly<{
  matchWinner: "match_winner";
  totalGoals15: "total_goals_1_5";
}>;

export type AccumulatorLegInput = {
  eventId: string;
  eventName?: string;
  homeTeam?: string;
  awayTeam?: string;
  leagueName?: string;
  sportName?: string;
  marketType?: string;
  prediction: number;
  oddsBps: bigint | number | string;
  matchStartMs: bigint | number | string;
};

export function computeAccumulatorOddsBps(
  oddsValues: readonly (bigint | number | string)[],
): bigint | null;
export function computeAccumulatorTakerStake(
  makerStake: bigint | number | string,
  combinedOddsBps: bigint | number | string,
): bigint | null;
export function encodeAccumulatorLegs(legs: readonly AccumulatorLegInput[]): Uint8Array;
export function decodeAccumulatorLegs(bytes: Uint8Array): unknown;
export function buildAccumulatorSettlementDigest(
  offerId: string,
  outcomes: readonly number[],
): Uint8Array;
export function buildAccumulatorVoidDigest(
  offerId: string,
  legIndex: number | bigint,
  reason: number,
  matchStartMs: bigint | number | string,
  eventId: string,
): Uint8Array;
