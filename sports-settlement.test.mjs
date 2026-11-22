import test from "node:test";
import assert from "node:assert/strict";
import { buildSettlementDigest, isOpenSportsOfferStatus, parseFinalEvent } from "./sports-settlement.mjs";

const offer = {
  offer_id: "0x1234",
  event_id: "401234567",
  home_team: "Madrid FC",
  away_team: "Barcelona FC",
};

test("recognizes only the contract's open offer status", () => {
  assert.equal(isOpenSportsOfferStatus(0), true);
  assert.equal(isOpenSportsOfferStatus("0"), true);
  assert.equal(isOpenSportsOfferStatus(1), false);
  assert.equal(isOpenSportsOfferStatus("1"), false);
});

function finalEvent(homeScore, awayScore, overrides = {}) {
  return {
    id: offer.event_id,
    name: "Barcelona FC at Madrid FC",
    status: { type: { state: "post", completed: true, name: "STATUS_FINAL" } },
    competitions: [{
      status: { type: { state: "post", completed: true, name: "STATUS_FINAL" } },
      competitors: [
        { homeAway: "home", score: String(homeScore), team: { displayName: offer.home_team } },
        { homeAway: "away", score: String(awayScore), team: { displayName: offer.away_team } },
      ],
    }],
    ...overrides,
  };
}

test("accepts an unambiguous final home win", () => {
  assert.deepEqual(parseFinalEvent(finalEvent(2, 1), offer), {
    outcome: 0,
    homeScore: "2",
    awayScore: "1",
    status: "FINAL",
    eventName: "Barcelona FC at Madrid FC",
  });
});

test("maps a tied final to the draw outcome", () => {
  assert.equal(parseFinalEvent(finalEvent(1, 1), offer).outcome, 2);
});

test("rejects postponed, incomplete, and mismatched results", () => {
  assert.equal(
    parseFinalEvent(finalEvent(2, 1, {
      status: { type: { state: "post", completed: true, name: "STATUS_POSTPONED" } },
    }), offer),
    null,
  );
  assert.equal(
    parseFinalEvent(finalEvent(2, 1, {
      competitions: [{
        status: { type: { state: "post", completed: true, name: "STATUS_FINAL" } },
        competitors: [
          { homeAway: "home", team: { displayName: offer.home_team } },
          { homeAway: "away", team: { displayName: offer.away_team } },
        ],
      }],
    }), offer),
    null,
  );
  assert.equal(
    parseFinalEvent(finalEvent(2, 1, {
      competitions: [{
        status: { type: { state: "post", completed: true, name: "STATUS_FINAL" } },
        competitors: [
          { homeAway: "home", score: "2", team: { displayName: "Different FC" } },
          { homeAway: "away", score: "1", team: { displayName: offer.away_team } },
        ],
      }],
    }), offer),
    null,
  );
});

test("builds a deterministic 32-byte settlement digest", () => {
  const digest = buildSettlementDigest(offer.offer_id, 0, 1788805181817);
  assert.equal(digest.length, 32);
  assert.equal(
    digest.toString("hex"),
    "b9cf871f697ac0525d7283bd6d1eb20ff4d1a7c51e2b5932046f4bc652cade60",
  );
});