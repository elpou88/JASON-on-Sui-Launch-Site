import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSettlementDigest,
  isFilledSportsOfferStatus,
  isOpenSportsOfferStatus,
  parseFinalEvent,
  parseSportsOfferObject,
  validateSettlementSignerAddresses,
} from "./sports-settlement.mjs";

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
  assert.equal(isFilledSportsOfferStatus(1), true);
  assert.equal(isFilledSportsOfferStatus("1"), true);
  assert.equal(isFilledSportsOfferStatus(0), false);
});

test("parses accepted filled offers for settlement, not only open offers", () => {
  const type = "0xec6d86145fb802d0ef2a4baf7eb7b4a7305a73ddf5eb2596355644ea5349e690::sports::Offer<0x2::sui::SUI>";
  const value = {
    status: "1",
    creator: "0x123",
    event_id: "401234567",
    event_name: "Barcelona FC at Madrid FC",
    home_team: "Madrid FC",
    away_team: "Barcelona FC",
    league_name: "LaLiga",
    sport_name: "soccer",
    market_type: "match_winner",
    prediction: "0",
    odds_bps: "18000",
    maker_stake: "1000000000",
    taker_stake_required: "800000000",
    match_start_ms: "1788805181817",
    expires_at_ms: "1788800000000",
  };

  const offer = parseSportsOfferObject("0x1234", type, value, 1);
  assert.equal(offer?.offerId.endsWith("1234"), true);
  assert.equal(offer?.eventId, value.event_id);
  assert.equal(offer?.offerType, "0x2::sui::SUI");
  assert.equal(parseSportsOfferObject("0x1234", type, value, 0), null);
});

test("requires separate oracle, settlement, and revenue-admin wallets", () => {
  const revenueAdmin = "0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4";
  assert.throws(
    () => validateSettlementSignerAddresses(revenueAdmin, "0x456"),
    /oracle signer must be separate/i,
  );
  assert.throws(
    () => validateSettlementSignerAddresses("0x123", revenueAdmin),
    /gas wallet must be separate/i,
  );
  assert.throws(
    () => validateSettlementSignerAddresses("0x123", "0x123"),
    /must be different/i,
  );
  assert.doesNotThrow(() => validateSettlementSignerAddresses("0x123", "0x456"));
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

test("matches the Move contract's BLAKE2b-256 settlement digest", () => {
  const digest = buildSettlementDigest(offer.offer_id, 0, 1788805181817);
  assert.equal(digest.length, 32);
  assert.equal(
    digest.toString("hex"),
    "5570c70b23bc1161a8545feb382ec225bce842f2c0b1e6cabe0c2113b75d8866",
  );
});