import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildSettlementDigest,
  getSportsSettlementStatus,
  isFilledSportsOfferStatus,
  isOpenSportsOfferStatus,
  parseFinalEvent,
  parseHouseBankObject,
  parseHouseBetObject,
  parseHouseMarketBookObject,
  parseSportsOfferObject,
  validateSettlementSignerAddresses,
} from "./sports-settlement.mjs";
import { validateHouseBankLimitInputs } from "./sports-house-limits.mjs";
import {
  houseLinesForAccumulatorMode,
  toggleHouseLineSelection,
} from "./sports-betslip-state.mjs";

const sportsConfigSource = readFileSync(
  new URL("./artifacts/jason-sui-launch/src/lib/jason-sports-config.ts", import.meta.url),
  "utf8",
);
const sportsAdminSource = readFileSync(
  new URL("./artifacts/jason-sui-launch/src/components/HouseSportsAdminControl.tsx", import.meta.url),
  "utf8",
);
const sportsContractSource = readFileSync(
  new URL("./contracts/jason-sports/sources/jason_sports.move", import.meta.url),
  "utf8",
);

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

test("resolves Over/Under 1.5 Goals for soccer fixtures and rejects non-soccer", () => {
  const soccerTotalOffer = {
    ...offer,
    sport_name: "soccer",
    market_type: "total_goals_1_5",
  };
  assert.equal(parseFinalEvent(finalEvent(2, 0), soccerTotalOffer)?.outcome, 1);
  assert.equal(parseFinalEvent(finalEvent(1, 1), soccerTotalOffer)?.outcome, 1);
  assert.equal(parseFinalEvent(finalEvent(1, 0), soccerTotalOffer)?.outcome, 0);
  assert.equal(parseFinalEvent(finalEvent(0, 0), soccerTotalOffer)?.outcome, 0);

  const basketballTotalOffer = {
    ...offer,
    sport_name: "basketball",
    market_type: "total_goals_1_5",
  };
  assert.equal(parseFinalEvent(finalEvent(100, 98), basketballTotalOffer), null);
});

test("parses HouseMarketBook, HouseBank, and HouseBet objects with strict validation", () => {
  const pkg = "0xec6d86145fb802d0ef2a4baf7eb7b4a7305a73ddf5eb2596355644ea5349e690";
  const book = parseHouseMarketBookObject("0xabc1", `${pkg}::sports::HouseMarketBook`, {
    paused: false,
    lines: [
      {
        event_id: "401234567",
        event_name: "Barcelona FC at Madrid FC",
        home_team: "Madrid FC",
        away_team: "Barcelona FC",
        league_name: "LaLiga",
        sport_name: "soccer",
        market_type: "total_goals_1_5",
        selection: "1",
        odds_bps: "14500",
        match_start_ms: "1800000000000",
        expires_at_ms: "1799999000000",
        active: true,
      },
    ],
  });
  assert.equal(book?.lines.length, 1);
  assert.equal(book?.lines[0].marketType, "total_goals_1_5");
  assert.equal(book?.lines[0].selection, 1);

  const bank = parseHouseBankObject("0xabc2", `${pkg}::sports::HouseBank<0x2::sui::SUI>`, {
    vault: "5000000000",
    locked_liability: "1200000000",
    max_bet: "1000000000",
    max_liability: "4000000000",
    paused: false,
  });
  assert.equal(bank?.asset, "SUI");
  assert.equal(bank?.availableLiquidity, "2800000000");

  const paddedSuiBank = parseHouseBankObject(
    "0xabc4",
    `${pkg}::sports::HouseBank<0x${"0".repeat(63)}2::sui::SUI>`,
    {
      vault: "5000000000",
      locked_liability: "4000000000",
      max_bet: "1000000000",
      max_liability: "4000000000",
      paused: false,
    },
  );
  assert.equal(paddedSuiBank?.asset, "SUI");
  assert.equal(paddedSuiBank?.availableLiquidity, "0");

  const vaultBoundBank = parseHouseBankObject(
    "0xabc5",
    `${pkg}::sports::HouseBank<0x2::sui::SUI>`,
    {
      vault: "2000000000",
      locked_liability: "500000000",
      max_bet: "1000000000",
      max_liability: "4000000000",
      paused: false,
    },
  );
  assert.equal(vaultBoundBank?.availableLiquidity, "1500000000");

  const normalizedJason = parseHouseBankObject(
    "0xabc6",
    `${pkg}::sports::HouseBank<0x4DDCA40B10FF92CCAA1B1797B14DC63AD15E0C87CB7B5669AF9BDC49E11E8DAB::SUIPUMP::suipump>`,
    {
      vault: "1000",
      locked_liability: "1000",
      max_bet: "100",
      max_liability: "900",
      paused: false,
    },
  );
  assert.equal(normalizedJason?.asset, "JASON");
  assert.equal(normalizedJason?.availableLiquidity, "0");
  assert.equal(parseHouseBankObject(
    "0xabc7",
    `${pkg}::sports::HouseBank<0x2::example::UNKNOWN>`,
    {
      vault: "1000",
      locked_liability: "0",
      max_bet: "100",
      max_liability: "900",
      paused: false,
    },
  ), null);

  const bet = parseHouseBetObject("0xabc3", `${pkg}::sports::HouseBet<0x2::sui::SUI>`, {
    status: "0",
    bank_id: "0xabc2",
    player: "0x123",
    combined_odds_bps: "14500",
    stake_amount: "1000000000",
    locked_liability: "450000000",
    legs: [
      {
        event_id: "401234567",
        event_name: "Barcelona FC at Madrid FC",
        home_team: "Madrid FC",
        away_team: "Barcelona FC",
        league_name: "LaLiga",
        sport_name: "soccer",
        market_type: "total_goals_1_5",
        prediction: "1",
        odds_bps: "14500",
        match_start_ms: "1800000000000",
      },
    ],
  });
  assert.equal(bet?.legs.length, 1);
  assert.equal(bet?.lockedLiability, "450000000");

  // Rejects mismatched liability
  assert.equal(
    parseHouseBetObject("0xabc3", `${pkg}::sports::HouseBet<0x2::sui::SUI>`, {
      status: "0",
      bank_id: "0xabc2",
      player: "0x123",
      combined_odds_bps: "14500",
      stake_amount: "1000000000",
      locked_liability: "999999999",
      legs: bet.legs.map((l) => ({
        event_id: l.eventId,
        event_name: l.eventName,
        home_team: l.homeTeam,
        away_team: l.awayTeam,
        league_name: l.leagueName,
        sport_name: l.sportName,
        market_type: l.marketType,
        prediction: String(l.prediction),
        odds_bps: l.oddsBps,
        match_start_ms: String(l.matchStartMs),
      })),
    }),
    null,
  );
});

test("settlement status keeps house and accumulator rails fail-closed by default", () => {
  const status = getSportsSettlementStatus();
  assert.equal(status.ready, false);
  assert.equal(status.accumulatorReady, false);
  assert.equal(status.houseReady, false);
});

test("validates SUI and JASON HouseBank limits without rounding or u64 overflow", () => {
  assert.deepEqual(validateHouseBankLimitInputs("1.25", "5.5", 9), {
    valid: true,
    maxBet: "1250000000",
    maxLiability: "5500000000",
  });
  assert.deepEqual(validateHouseBankLimitInputs("2", "1.99", 6), {
    valid: false,
    reason: "Max liability must be at least the max bet.",
  });
  assert.equal(validateHouseBankLimitInputs("0", "1", 6).valid, false);
  assert.equal(validateHouseBankLimitInputs("1.0000001", "2", 6).valid, false);
  assert.equal(
    validateHouseBankLimitInputs("18446744073709.551615", "18446744073709.551615", 6).valid,
    true,
  );
  assert.equal(
    validateHouseBankLimitInputs("18446744073709.551616", "18446744073709.551616", 6).valid,
    false,
  );
});

test("reduces House selections to one line when leaving accumulator mode", () => {
  const first = { lineIndex: 1, eventId: "event-1" };
  const second = { lineIndex: 2, eventId: "event-2" };
  const selectedAccumulator = toggleHouseLineSelection([], first, true);
  const twoSelected = toggleHouseLineSelection(selectedAccumulator, second, true);

  assert.deepEqual(twoSelected, [first, second]);
  assert.deepEqual(houseLinesForAccumulatorMode(twoSelected, false), [first]);
  assert.deepEqual(houseLinesForAccumulatorMode(twoSelected, true), [first, second]);
  assert.deepEqual(toggleHouseLineSelection([first], second, false), [second]);
  assert.deepEqual(
    toggleHouseLineSelection([first], { lineIndex: 3, eventId: "event-1" }, true),
    [{ lineIndex: 3, eventId: "event-1" }],
  );
});

test("sportsbook House wagers and admin transactions stay locked without a verified AdminCap ABI", () => {
  assert.match(sportsConfigSource, /JASON_SPORTS_HOUSE_ADMIN_VERIFIED_PACKAGE_ID: string \| null = null/);
  assert.match(sportsConfigSource, /houseRailExplicitlyEnabled\s*&&\s*JASON_SPORTS_HOUSE_ADMIN_VERIFIED_PACKAGE_ID === packageId/);
  assert.match(sportsAdminSource, /if \(!jasonSportsConfig\.houseAdminVerified\)/);
  assert.match(sportsAdminSource, /client\.simulateTransaction/);
  assert.match(sportsConfigSource, /JASON_SPORTS_HOUSE_LIMITS_VERIFIED_PACKAGE_ID: string \| null = null/);
  assert.match(sportsAdminSource, /Limit updates unavailable/);
  assert.match(sportsAdminSource, /disabled/);
  assert.match(sportsContractSource, /public struct SettlementCap has key/);
  assert.doesNotMatch(sportsContractSource, /public struct AdminCap/);
  assert.doesNotMatch(sportsContractSource, /public entry fun set_house_bank_limits/);
});