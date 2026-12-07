import { blake2b } from "@noble/hashes/blake2.js";
import { bcs } from "@mysten/sui/bcs";

export const MIN_ACCUMULATOR_LEGS = 2;
export const MAX_ACCUMULATOR_LEGS = 10;
export const ACCUMULATOR_VOID_GRACE_MS = 24 * 60 * 60 * 1000;
export const ACCUMULATOR_VOID_REASON = Object.freeze({
  cancelled: 0,
  abandoned: 1,
  postponedTimeout: 2,
});
export const SPORTS_MARKET = Object.freeze({
  matchWinner: "match_winner",
  totalGoals15: "total_goals_1_5",
});
export const MATCH_WINNER_SELECTION = Object.freeze({
  home: 0,
  away: 1,
  draw: 2,
});
export const TOTAL_GOALS_1_5_SELECTION = Object.freeze({
  under: 0,
  over: 1,
});
export const MAX_HOUSE_ACCUMULATOR_ODDS_BPS = 1_000_000n;
export const SPORTS_REVENUE_FEE_BPS = 250n;

const BASIS_POINTS = 10_000n;
const MIN_ODDS_BPS = 10_100n;
const MAX_ODDS_BPS = 100_000n;
const MAX_U64 = 0xffff_ffff_ffff_ffffn;
const encoder = new TextEncoder();

const accumulatorLegBcs = bcs.struct("AccumulatorLeg", {
  event_id: bcs.byteVector(),
  event_name: bcs.byteVector(),
  home_team: bcs.byteVector(),
  away_team: bcs.byteVector(),
  league_name: bcs.byteVector(),
  sport_name: bcs.byteVector(),
  market_type: bcs.byteVector(),
  prediction: bcs.u8(),
  odds_bps: bcs.u64(),
  match_start_ms: bcs.u64(),
});

const accumulatorLegsBcs = bcs.vector(accumulatorLegBcs);

function textBytes(value) {
  return encoder.encode(String(value ?? ""));
}

function normalizeOfferId(offerId) {
  if (!/^0x[0-9a-fA-F]{1,64}$/.test(String(offerId))) {
    throw new Error("Accumulator offer ID must be a valid Sui object ID.");
  }
  const hex = String(offerId).slice(2).toLowerCase().padStart(64, "0");
  return Uint8Array.from(hex.match(/.{2}/g), (byte) => Number.parseInt(byte, 16));
}

function concatBytes(...parts) {
  const length = parts.reduce((total, part) => total + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function isUint64(value) {
  try {
    const integer = BigInt(value);
    return integer >= 0n && integer <= MAX_U64;
  } catch {
    return false;
  }
}

/**
 * Uses the same per-leg basis-point truncation as the Move package.
 * Returns null when any price or leg count is outside the contract bounds.
 */
export function computeAccumulatorOddsBps(oddsValues) {
  if (!Array.isArray(oddsValues)
    || oddsValues.length < MIN_ACCUMULATOR_LEGS
    || oddsValues.length > MAX_ACCUMULATOR_LEGS) {
    return null;
  }

  let combinedOddsBps = BASIS_POINTS;
  for (const value of oddsValues) {
    let oddsBps;
    try {
      oddsBps = BigInt(value);
    } catch {
      return null;
    }
    if (oddsBps < MIN_ODDS_BPS || oddsBps > MAX_ODDS_BPS) return null;
    combinedOddsBps = combinedOddsBps * oddsBps / BASIS_POINTS;
    if (combinedOddsBps > MAX_U64) return null;
  }
  return combinedOddsBps;
}

/**
 * The taker amount must be an exact whole token base unit, matching Move.
 */
export function computeAccumulatorTakerStake(makerStake, combinedOddsBps) {
  let maker;
  let odds;
  try {
    maker = BigInt(makerStake);
    odds = BigInt(combinedOddsBps);
  } catch {
    return null;
  }
  if (maker <= 0n || maker > MAX_U64 || odds <= BASIS_POINTS || odds > MAX_U64) return null;
  const numerator = maker * (odds - BASIS_POINTS);
  if (numerator % BASIS_POINTS !== 0n) return null;
  const takerStake = numerator / BASIS_POINTS;
  return takerStake > 0n && takerStake <= MAX_U64 ? takerStake : null;
}

export function encodeAccumulatorLegs(legs) {
  if (!Array.isArray(legs)
    || legs.length < MIN_ACCUMULATOR_LEGS
    || legs.length > MAX_ACCUMULATOR_LEGS) {
    throw new Error(`An accumulator must contain ${MIN_ACCUMULATOR_LEGS} to ${MAX_ACCUMULATOR_LEGS} legs.`);
  }
  const eventIds = new Set();
  const serializedLegs = legs.map((leg) => {
    const eventId = String(leg.eventId ?? "");
    const prediction = Number(leg.prediction);
    const marketType = String(leg.marketType || SPORTS_MARKET.matchWinner);
    const sportName = String(leg.sportName || "").toLowerCase();
    const oddsBps = BigInt(leg.oddsBps);
    const matchStartMs = BigInt(leg.matchStartMs);
    if (!eventId || eventIds.has(eventId)) {
      throw new Error("Accumulator fixtures must have unique, non-empty event IDs.");
    }
    const validPrediction = marketType === SPORTS_MARKET.matchWinner
      ? [0, 1, 2].includes(prediction)
      : marketType === SPORTS_MARKET.totalGoals15
        && sportName === "soccer"
        && [0, 1].includes(prediction);
    if (!validPrediction) {
      throw new Error("Each accumulator leg must use a supported selection for its sport and market.");
    }
    if (!isUint64(oddsBps) || oddsBps < MIN_ODDS_BPS || oddsBps > MAX_ODDS_BPS) {
      throw new Error("Each accumulator price must be between 1.01 and 10.00.");
    }
    if (!isUint64(matchStartMs)) {
      throw new Error("Each accumulator fixture must have a valid start time.");
    }
    eventIds.add(eventId);
    return {
      event_id: textBytes(eventId),
      event_name: textBytes(leg.eventName),
      home_team: textBytes(leg.homeTeam),
      away_team: textBytes(leg.awayTeam),
      league_name: textBytes(leg.leagueName),
      sport_name: textBytes(leg.sportName),
      market_type: textBytes(marketType),
      prediction,
      odds_bps: oddsBps,
      match_start_ms: matchStartMs,
    };
  });
  return accumulatorLegsBcs.serialize(serializedLegs).toBytes();
}

export function decodeAccumulatorLegs(bytes) {
  return accumulatorLegsBcs.parse(bytes);
}

export function buildAccumulatorSettlementDigest(offerId, outcomes) {
  if (!Array.isArray(outcomes)
    || outcomes.length < MIN_ACCUMULATOR_LEGS
    || outcomes.length > MAX_ACCUMULATOR_LEGS
    || outcomes.some((outcome) => ![0, 1, 2].includes(Number(outcome)))) {
    throw new Error("Accumulator settlement outcomes do not match the supported leg format.");
  }
  const payload = concatBytes(
    textBytes("JASON_SPORTS_ACCUMULATOR_SETTLEMENT_V1"),
    normalizeOfferId(offerId),
    bcs.vector(bcs.u8()).serialize(outcomes.map(Number)).toBytes(),
  );
  return blake2b(payload, { dkLen: 32 });
}

export function buildAccumulatorVoidDigest(offerId, legIndex, reason, matchStartMs, eventId) {
  const index = BigInt(legIndex);
  const start = BigInt(matchStartMs);
  if (index < 0n || index >= BigInt(MAX_ACCUMULATOR_LEGS)
    || !Object.values(ACCUMULATOR_VOID_REASON).includes(Number(reason))
    || !isUint64(start)
    || !String(eventId ?? "")) {
    throw new Error("Accumulator void attestation fields are invalid.");
  }
  const payload = concatBytes(
    textBytes("JASON_SPORTS_ACCUMULATOR_VOID_V1"),
    normalizeOfferId(offerId),
    bcs.u64().serialize(index).toBytes(),
    Uint8Array.of(Number(reason)),
    bcs.u64().serialize(start).toBytes(),
    textBytes(eventId),
  );
  return blake2b(payload, { dkLen: 32 });
}

export function isValidSportsMarketSelection(marketType, sportName, selection) {
  const normalizedMarket = String(marketType || "");
  const normalizedSport = String(sportName || "").toLowerCase();
  const pick = Number(selection);
  if (!Number.isInteger(pick) || pick < 0) return false;
  if (normalizedMarket === SPORTS_MARKET.matchWinner) {
    return pick <= MATCH_WINNER_SELECTION.draw;
  }
  if (normalizedMarket === SPORTS_MARKET.totalGoals15) {
    return normalizedSport === "soccer" && pick <= TOTAL_GOALS_1_5_SELECTION.over;
  }
  return false;
}

export function resolveSportsMarketOutcome(marketType, sportName, homeScore, awayScore) {
  const home = Number(homeScore);
  const away = Number(awayScore);
  if (!Number.isFinite(home) || !Number.isFinite(away) || home < 0 || away < 0) return null;
  const normalizedMarket = String(marketType || SPORTS_MARKET.matchWinner);
  if (normalizedMarket === SPORTS_MARKET.matchWinner) {
    if (home === away) return MATCH_WINNER_SELECTION.draw;
    return home > away ? MATCH_WINNER_SELECTION.home : MATCH_WINNER_SELECTION.away;
  }
  if (normalizedMarket === SPORTS_MARKET.totalGoals15) {
    if (String(sportName || "").toLowerCase() !== "soccer") return null;
    return home + away > 1.5 ? TOTAL_GOALS_1_5_SELECTION.over : TOTAL_GOALS_1_5_SELECTION.under;
  }
  return null;
}

/**
 * Mirrors Move's `house_legs` combined odds calculation for 1 to 10 legs,
 * enforcing per-leg bounds and the 100x combined House accumulator cap.
 */
export function computeHouseCombinedOddsBps(oddsValues) {
  if (!Array.isArray(oddsValues)
    || oddsValues.length < 1
    || oddsValues.length > MAX_ACCUMULATOR_LEGS) {
    return null;
  }
  let combinedOddsBps = BASIS_POINTS;
  for (const value of oddsValues) {
    let oddsBps;
    try {
      oddsBps = BigInt(value);
    } catch {
      return null;
    }
    if (oddsBps < MIN_ODDS_BPS || oddsBps > MAX_ODDS_BPS) return null;
    combinedOddsBps = (combinedOddsBps * oddsBps) / BASIS_POINTS;
    if (combinedOddsBps > MAX_HOUSE_ACCUMULATOR_ODDS_BPS || combinedOddsBps > MAX_U64) {
      return null;
    }
  }
  return combinedOddsBps > BASIS_POINTS ? combinedOddsBps : null;
}

/**
 * Mirrors Move's `house_bet_liability`: integer floor profit with overflow guards.
 */
export function computeHouseBetLiability(stake, combinedOddsBps) {
  let stakeValue;
  let odds;
  try {
    stakeValue = BigInt(stake);
    odds = BigInt(combinedOddsBps);
  } catch {
    return null;
  }
  if (
    stakeValue <= 0n
    || stakeValue > MAX_U64
    || odds <= BASIS_POINTS
    || odds > MAX_HOUSE_ACCUMULATOR_ODDS_BPS
  ) {
    return null;
  }
  const profit = (stakeValue * (odds - BASIS_POINTS)) / BASIS_POINTS;
  if (profit <= 0n || profit > MAX_U64 || stakeValue + profit > MAX_U64) return null;
  return profit;
}

/**
 * Mirrors Move's `settle_house_bet` winning payout math: 2.5% fee on gross profit.
 */
export function computeHouseBetPayout(stake, combinedOddsBps, feeBps = SPORTS_REVENUE_FEE_BPS) {
  const grossProfit = computeHouseBetLiability(stake, combinedOddsBps);
  if (grossProfit === null) return null;
  const stakeValue = BigInt(stake);
  const feeRate = BigInt(feeBps);
  if (feeRate < 0n || feeRate >= BASIS_POINTS) return null;
  const fee = (grossProfit * feeRate) / BASIS_POINTS;
  const payout = stakeValue + grossProfit - fee;
  return { grossProfit, fee, payout };
}

export function buildHouseBetSettlementDigest(betId, outcomes) {
  if (!Array.isArray(outcomes)
    || outcomes.length < 1
    || outcomes.length > MAX_ACCUMULATOR_LEGS
    || outcomes.some((outcome) => ![0, 1, 2].includes(Number(outcome)))) {
    throw new Error("House bet settlement outcomes do not match the supported leg format.");
  }
  const payload = concatBytes(
    textBytes("JASON_SPORTS_HOUSE_BET_SETTLEMENT_V1"),
    normalizeOfferId(betId),
    bcs.vector(bcs.u8()).serialize(outcomes.map(Number)).toBytes(),
  );
  return blake2b(payload, { dkLen: 32 });
}

export function buildHouseBetVoidDigest(betId, legIndex, reason, matchStartMs, eventId) {
  const index = BigInt(legIndex);
  const start = BigInt(matchStartMs);
  if (index < 0n || index >= BigInt(MAX_ACCUMULATOR_LEGS)
    || !Object.values(ACCUMULATOR_VOID_REASON).includes(Number(reason))
    || !isUint64(start)
    || !String(eventId ?? "")) {
    throw new Error("House bet void attestation fields are invalid.");
  }
  const payload = concatBytes(
    textBytes("JASON_SPORTS_HOUSE_BET_VOID_V1"),
    normalizeOfferId(betId),
    bcs.u64().serialize(index).toBytes(),
    Uint8Array.of(Number(reason)),
    bcs.u64().serialize(start).toBytes(),
    textBytes(eventId),
  );
  return blake2b(payload, { dkLen: 32 });
}
