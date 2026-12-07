import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCUMULATOR_VOID_REASON,
  MATCH_WINNER_SELECTION,
  SPORTS_MARKET,
  TOTAL_GOALS_1_5_SELECTION,
  buildAccumulatorSettlementDigest,
  buildAccumulatorVoidDigest,
  buildHouseBetSettlementDigest,
  buildHouseBetVoidDigest,
  computeAccumulatorOddsBps,
  computeAccumulatorTakerStake,
  computeHouseBetLiability,
  computeHouseBetPayout,
  computeHouseCombinedOddsBps,
  decodeAccumulatorLegs,
  encodeAccumulatorLegs,
  isValidSportsMarketSelection,
  resolveSportsMarketOutcome,
} from "./sports-accumulator.mjs";

const sampleLegs = [
  {
    eventId: "fixture-1",
    eventName: "Away at Home",
    homeTeam: "Home",
    awayTeam: "Away",
    leagueName: "LaLiga",
    sportName: "soccer",
    prediction: 0,
    oddsBps: 20_000n,
    matchStartMs: 1_800_000_000_000n,
  },
  {
    eventId: "fixture-2",
    eventName: "Blue at Red",
    homeTeam: "Red",
    awayTeam: "Blue",
    leagueName: "Premier League",
    sportName: "soccer",
    prediction: 2,
    oddsBps: 15_000n,
    matchStartMs: 1_800_003_600_000n,
  },
];

test("combined odds use exact basis-point arithmetic", () => {
  assert.equal(computeAccumulatorOddsBps([20_000n, 15_000n]), 30_000n);
  assert.equal(computeAccumulatorOddsBps([20_000n, 15_000n, 18_000n]), 54_000n);
});

test("combined odds reject invalid count and prices", () => {
  assert.equal(computeAccumulatorOddsBps([20_000n]), null);
  assert.equal(computeAccumulatorOddsBps(Array(11).fill(20_000n)), null);
  assert.equal(computeAccumulatorOddsBps([20_000n, 10_000n]), null);
  assert.equal(computeAccumulatorOddsBps([20_000n, 100_001n]), null);
});

test("taker stake must be a positive exact base-unit amount", () => {
  assert.equal(computeAccumulatorTakerStake(1_000_000n, 30_000n), 2_000_000n);
  assert.equal(computeAccumulatorTakerStake(1n, 15_000n), null);
  assert.equal(computeAccumulatorTakerStake(0n, 30_000n), null);
  assert.equal(computeAccumulatorTakerStake(0xffff_ffff_ffff_ffffn, 30_000n), null);
});

test("accumulator legs serialize in the Move struct field order", () => {
  const bytes = encodeAccumulatorLegs(sampleLegs);
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(bytes[0], sampleLegs.length);
  const decoded = decodeAccumulatorLegs(bytes);
  assert.equal(decoded[0].event_id.length, new TextEncoder().encode(sampleLegs[0].eventId).length);
  assert.equal(new TextDecoder().decode(decoded[0].event_id), sampleLegs[0].eventId);
  assert.equal(decoded[0].prediction, sampleLegs[0].prediction);
  assert.equal(decoded[0].odds_bps, sampleLegs[0].oddsBps.toString());
  assert.equal(decoded[1].match_start_ms, sampleLegs[1].matchStartMs.toString());
});

test("accumulator serialization rejects duplicate events and invalid picks", () => {
  assert.throws(() => encodeAccumulatorLegs([
    sampleLegs[0],
    { ...sampleLegs[1], eventId: sampleLegs[0].eventId },
  ]), /unique/i);
  assert.throws(() => encodeAccumulatorLegs([
    sampleLegs[0],
    { ...sampleLegs[1], prediction: 3 },
  ]), /supported selection/i);
});

test("settlement digest binds the offer and ordered outcomes", () => {
  const first = Buffer.from(buildAccumulatorSettlementDigest("0x1234", [0, 2])).toString("hex");
  const reordered = Buffer.from(buildAccumulatorSettlementDigest("0x1234", [2, 0])).toString("hex");
  const differentOffer = Buffer.from(buildAccumulatorSettlementDigest("0x1235", [0, 2])).toString("hex");
  assert.equal(first.length, 64);
  assert.notEqual(first, reordered);
  assert.notEqual(first, differentOffer);
});

test("void digest binds the leg, reason, time, and fixture", () => {
  const args = ["0x1234", 1, ACCUMULATOR_VOID_REASON.postponedTimeout, 1_800_003_600_000n, "fixture-2"];
  const first = Buffer.from(buildAccumulatorVoidDigest(...args)).toString("hex");
  const differentReason = Buffer.from(buildAccumulatorVoidDigest(
    args[0],
    args[1],
    ACCUMULATOR_VOID_REASON.cancelled,
    args[3],
    args[4],
  )).toString("hex");
  assert.equal(first.length, 64);
  assert.notEqual(first, differentReason);
});

test("supports soccer Over/Under 1.5 Goals selection and final-score mapping", () => {
  assert.equal(isValidSportsMarketSelection(SPORTS_MARKET.totalGoals15, "soccer", TOTAL_GOALS_1_5_SELECTION.under), true);
  assert.equal(isValidSportsMarketSelection(SPORTS_MARKET.totalGoals15, "soccer", TOTAL_GOALS_1_5_SELECTION.over), true);
  assert.equal(isValidSportsMarketSelection(SPORTS_MARKET.totalGoals15, "soccer", 2), false);
  assert.equal(isValidSportsMarketSelection(SPORTS_MARKET.totalGoals15, "basketball", TOTAL_GOALS_1_5_SELECTION.over), false);

  assert.equal(resolveSportsMarketOutcome(SPORTS_MARKET.totalGoals15, "soccer", 0, 0), TOTAL_GOALS_1_5_SELECTION.under);
  assert.equal(resolveSportsMarketOutcome(SPORTS_MARKET.totalGoals15, "soccer", 1, 0), TOTAL_GOALS_1_5_SELECTION.under);
  assert.equal(resolveSportsMarketOutcome(SPORTS_MARKET.totalGoals15, "soccer", 1, 1), TOTAL_GOALS_1_5_SELECTION.over);
  assert.equal(resolveSportsMarketOutcome(SPORTS_MARKET.totalGoals15, "soccer", 2, 0), TOTAL_GOALS_1_5_SELECTION.over);
  assert.equal(resolveSportsMarketOutcome(SPORTS_MARKET.totalGoals15, "basketball", 100, 98), null);
  assert.equal(resolveSportsMarketOutcome(SPORTS_MARKET.matchWinner, "soccer", 2, 1), MATCH_WINNER_SELECTION.home);
});

test("encodes Over/Under 1.5 Goals legs for soccer accumulators and rejects non-soccer", () => {
  const soccerTotalLegs = [
    { ...sampleLegs[0], marketType: SPORTS_MARKET.totalGoals15, prediction: TOTAL_GOALS_1_5_SELECTION.over },
    sampleLegs[1],
  ];
  const decoded = decodeAccumulatorLegs(encodeAccumulatorLegs(soccerTotalLegs));
  assert.equal(new TextDecoder().decode(decoded[0].market_type), SPORTS_MARKET.totalGoals15);
  assert.equal(decoded[0].prediction, TOTAL_GOALS_1_5_SELECTION.over);

  assert.throws(() => encodeAccumulatorLegs([
    { ...sampleLegs[0], sportName: "basketball", marketType: SPORTS_MARKET.totalGoals15, prediction: 1 },
    sampleLegs[1],
  ]), /supported selection/i);
});

test("house combined odds, liability, and payout math match Move bounds", () => {
  assert.equal(computeHouseCombinedOddsBps([18_000n]), 18_000n);
  assert.equal(computeHouseCombinedOddsBps([20_000n, 15_000n]), 30_000n);
  assert.equal(computeHouseCombinedOddsBps([100_000n, 100_000n]), 1_000_000n);
  // Exceeds 100x cap (1_000_000 bps)
  assert.equal(computeHouseCombinedOddsBps([100_000n, 100_000n, 10_100n]), null);
  assert.equal(computeHouseCombinedOddsBps([]), null);

  assert.equal(computeHouseBetLiability(1_000_000n, 15_000n), 500_000n);
  assert.equal(computeHouseBetLiability(1_000_001n, 12_500n), 250_000n);
  assert.equal(computeHouseBetLiability(1_000_000n, 10_000n), null);
  assert.equal(computeHouseBetLiability(0n, 15_000n), null);

  const payout = computeHouseBetPayout(1_000_000n, 20_000n);
  assert.deepEqual(payout, {
    grossProfit: 1_000_000n,
    fee: 25_000n,
    payout: 1_975_000n,
  });
});

test("house settlement and void digests bind bet ID, outcomes, and void metadata", () => {
  const single = Buffer.from(buildHouseBetSettlementDigest("0x1234", [1])).toString("hex");
  const multi = Buffer.from(buildHouseBetSettlementDigest("0x1234", [1, 0])).toString("hex");
  const otherBet = Buffer.from(buildHouseBetSettlementDigest("0x1235", [1])).toString("hex");
  assert.equal(single.length, 64);
  assert.notEqual(single, multi);
  assert.notEqual(single, otherBet);

  const voidA = Buffer.from(
    buildHouseBetVoidDigest("0x1234", 0, ACCUMULATOR_VOID_REASON.cancelled, 1_800_000_000_000n, "fixture-1"),
  ).toString("hex");
  const voidB = Buffer.from(
    buildHouseBetVoidDigest("0x1234", 0, ACCUMULATOR_VOID_REASON.abandoned, 1_800_000_000_000n, "fixture-1"),
  ).toString("hex");
  assert.equal(voidA.length, 64);
  assert.notEqual(voidA, voidB);
});
