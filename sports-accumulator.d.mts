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
export const MATCH_WINNER_SELECTION: Readonly<{
  home: 0;
  away: 1;
  draw: 2;
}>;
export const TOTAL_GOALS_1_5_SELECTION: Readonly<{
  under: 0;
  over: 1;
}>;
export const MAX_HOUSE_ACCUMULATOR_ODDS_BPS: bigint;
export const SPORTS_REVENUE_FEE_BPS: bigint;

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
export function isValidSportsMarketSelection(
  marketType: string,
  sportName: string,
  selection: number,
): boolean;
export function resolveSportsMarketOutcome(
  marketType: string,
  sportName: string,
  homeScore: number,
  awayScore: number,
): number | null;
export function computeHouseCombinedOddsBps(
  oddsValues: readonly (bigint | number | string)[],
): bigint | null;
export function computeHouseBetLiability(
  stakeAmount: bigint | number | string,
  combinedOddsBps: bigint | number | string,
): bigint | null;
export function computeHouseBetPayout(
  stakeAmount: bigint | number | string,
  combinedOddsBps: bigint | number | string,
): { grossProfit: bigint; fee: bigint; payout: bigint } | null;
export function buildHouseBetSettlementDigest(
  betId: string,
  outcomes: readonly number[],
): Uint8Array;
export function buildHouseBetVoidDigest(
  betId: string,
  legIndex: number | bigint,
  reason: number,
  matchStartMs: bigint | number | string,
  eventId: string,
): Uint8Array;
