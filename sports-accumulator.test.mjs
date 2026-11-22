import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCUMULATOR_VOID_REASON,
  buildAccumulatorSettlementDigest,
  buildAccumulatorVoidDigest,
  computeAccumulatorOddsBps,
  computeAccumulatorTakerStake,
  decodeAccumulatorLegs,
  encodeAccumulatorLegs,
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
  ]), /home, away, or draw/i);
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
