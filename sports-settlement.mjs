import { blake2b } from "@noble/hashes/blake2.js";
import { SuiGraphQLClient } from "@mysten/sui/graphql";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import {
  ensureDatabaseSchema,
  getDatabasePool,
  withDatabaseTransaction,
} from "./db-store.mjs";
import {
  ACCUMULATOR_VOID_GRACE_MS,
  ACCUMULATOR_VOID_REASON,
  buildAccumulatorSettlementDigest,
  buildAccumulatorVoidDigest,
  buildHouseBetSettlementDigest,
  buildHouseBetVoidDigest,
  computeAccumulatorOddsBps,
  computeAccumulatorTakerStake,
  computeHouseBetLiability,
  computeHouseCombinedOddsBps,
  isValidSportsMarketSelection,
  resolveSportsMarketOutcome,
} from "./sports-accumulator.mjs";

function integerEnv(name, fallback, minimum, maximum = Number.MAX_SAFE_INTEGER) {
  const parsed = Number(process.env[name]);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, parsed));
}

const GRAPHQL_URL = "https://graphql.mainnet.sui.io/graphql";
const PACKAGE_ID = (
  process.env.JASON_SPORTS_PACKAGE_ID
  || process.env.VITE_JASON_SPORTS_PACKAGE_ID
  || "0xec6d86145fb802d0ef2a4baf7eb7b4a7305a73ddf5eb2596355644ea5349e690"
).trim();
const ORACLE_CONFIG_ID = (
  process.env.JASON_SPORTS_ORACLE_CONFIG_ID
  || "0xc1b87bf6029751e9f7cbd29c6af6ba7c2ef95840a422be1a9a2fd19da1779a99"
).trim();
const REVENUE_CONFIG_ID = (
  process.env.JASON_SPORTS_REVENUE_CONFIG_ID
  || "0x963aae333484d5e5f193c1d04c86ce24279448569e831298a15178250ba71a56"
).trim();
const ORACLE_PRIVATE_KEY = (process.env.JASON_SPORTS_ORACLE_PRIVATE_KEY || "").trim();
const SETTLEMENT_PRIVATE_KEY = (process.env.JASON_SPORTS_SETTLEMENT_PRIVATE_KEY || "").trim();
const SETTLEMENT_ENABLED = process.env.JASON_SPORTS_SETTLEMENT_ENABLED === "true";
const ACCUMULATOR_SETTLEMENT_ENABLED =
  process.env.JASON_SPORTS_ACCUMULATOR_SETTLEMENT_ENABLED === "true";
const ACCUMULATOR_PACKAGE_ABI_VERIFIED =
  process.env.JASON_SPORTS_ACCUMULATOR_ABI_VERIFIED === "true";
const HOUSE_SETTLEMENT_ENABLED =
  process.env.JASON_SPORTS_HOUSE_SETTLEMENT_ENABLED === "true";
const HOUSE_PACKAGE_ABI_VERIFIED =
  process.env.JASON_SPORTS_HOUSE_ABI_VERIFIED === "true";
const HOUSE_MARKET_BOOK_ID = (
  process.env.JASON_SPORTS_HOUSE_MARKET_BOOK_ID
  || process.env.VITE_JASON_SPORTS_HOUSE_MARKET_BOOK_ID
  || ""
).trim();
const HOUSE_SUI_BANK_ID = (
  process.env.JASON_SPORTS_HOUSE_SUI_BANK_ID
  || process.env.VITE_JASON_SPORTS_HOUSE_SUI_BANK_ID
  || ""
).trim();
const JASON_COIN_TYPE = (
  process.env.JASON_SPORTS_JASON_COIN_TYPE
  || process.env.VITE_JASON_SPORTS_JASON_COIN_TYPE
  || process.env.VITE_JASON_COIN_TYPE
  || "0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP"
).trim();
const HOUSE_JASON_BANK_ID = (
  process.env.JASON_SPORTS_HOUSE_JASON_BANK_ID
  || process.env.VITE_JASON_SPORTS_HOUSE_JASON_BANK_ID
  || ""
).trim();
const SETTLEMENT_INTERVAL_MS = integerEnv(
  "JASON_SPORTS_SETTLEMENT_INTERVAL_MS",
  60 * 60 * 1000,
  5 * 60 * 1000,
);
const MIN_CONFIRMATIONS = integerEnv("JASON_SPORTS_SETTLEMENT_CONFIRMATIONS", 2, 2, 20);
const MAX_OFFERS_PER_RUN = integerEnv("JASON_SPORTS_SETTLEMENT_MAX_OFFERS_PER_RUN", 50, 1, 100);
const GAS_BUDGET = integerEnv("JASON_SPORTS_SETTLEMENT_GAS_BUDGET", 50_000_000, 1_000_000);
const ZERO_ADDRESS = "0x0";
const CLOCK_ID = "0x6";
const STATUS_OPEN = 0;
const STATUS_FILLED = 1;
const EXPECTED_REVENUE_RECIPIENT =
  "0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4";
const EXPECTED_FEE_BPS = 250;
const OFFER_ACCEPTED_EVENT = `${PACKAGE_ID}::sports::OfferAcceptedEvent`;
const OFFER_CREATED_EVENT = `${PACKAGE_ID}::sports::OfferCreatedEvent`;
const OFFER_TYPE_PREFIX = `${PACKAGE_ID}::sports::Offer<`;
const ACCUMULATOR_OFFER_ACCEPTED_EVENT =
  `${PACKAGE_ID}::sports::AccumulatorOfferAcceptedEvent`;
const ACCUMULATOR_OFFER_CREATED_EVENT =
  `${PACKAGE_ID}::sports::AccumulatorOfferCreatedEvent`;
const ACCUMULATOR_OFFER_TYPE_PREFIX =
  `${PACKAGE_ID}::sports::AccumulatorOffer<`;
const HOUSE_BET_PLACED_EVENT = `${PACKAGE_ID}::sports::HouseBetPlacedEvent`;
const HOUSE_BET_TYPE_PREFIX = `${PACKAGE_ID}::sports::HouseBet<`;
const HOUSE_MARKET_BOOK_TYPE = `${PACKAGE_ID}::sports::HouseMarketBook`;
const HOUSE_BANK_TYPE_PREFIX = `${PACKAGE_ID}::sports::HouseBank<`;
const HOUSE_BET_OPEN = 0;
const SETTLEMENT_DOMAIN = Buffer.from("JASON_SPORTS_SETTLEMENT_V1", "utf8");

const leagues = [
  ["football", "nfl", "NFL"],
  ["football", "college-football", "NCAA Football"],
  ["football", "cfl", "CFL"],
  ["football", "xfl", "XFL"],
  ["basketball", "nba", "NBA"],
  ["basketball", "wnba", "WNBA"],
  ["basketball", "mens-college-basketball", "NCAA Men"],
  ["basketball", "womens-college-basketball", "NCAA Women"],
  ["basketball", "euroleague", "EuroLeague"],
  ["hockey", "nhl", "NHL"],
  ["baseball", "mlb", "MLB"],
  ["baseball", "college-baseball", "NCAA Baseball"],
  ["soccer", "eng.1", "Premier League"],
  ["soccer", "esp.1", "LaLiga"],
  ["soccer", "ger.1", "Bundesliga"],
  ["soccer", "ita.1", "Serie A"],
  ["soccer", "fra.1", "Ligue 1"],
  ["soccer", "uefa.champions", "UEFA Champions League"],
  ["soccer", "uefa.europa", "UEFA Europa League"],
  ["soccer", "usa.1", "MLS"],
  ["soccer", "mex.1", "Liga MX"],
  ["soccer", "bra.1", "Brasileirão"],
  ["soccer", "arg.1", "Liga Profesional Argentina"],
  ["soccer", "por.1", "Primeira Liga"],
  ["soccer", "ned.1", "Eredivisie"],
  ["soccer", "tur.1", "Süper Lig"],
  ["soccer", "aus.1", "A-League"],
  ["soccer", "jpn.1", "J1 League"],
  ["soccer", "col.1", "Primera A"],
  ["racing", "f1", "Formula 1"],
  ["golf", "pga", "PGA Tour"],
  ["golf", "lpga", "LPGA"],
  ["golf", "liv", "LIV Golf"],
  ["tennis", "atp", "ATP"],
  ["tennis", "wta", "WTA"],
  ["mma", "ufc", "UFC"],
].map(([sport, league, label]) => ({ sport, league, label }));

const EVENTS_QUERY = `
  query AcceptedOfferEvents($first: Int!, $after: String, $type: String!) {
    events(first: $first, after: $after, filter: { type: $type }) {
      nodes {
        sequenceNumber
        timestamp
        contents {
          type { repr }
          json
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const OPEN_OFFER_EVENTS_QUERY = `
  query OpenOfferEvents($last: Int!, $type: String!) {
    events(last: $last, filter: { type: $type }) {
      nodes {
        timestamp
        contents {
          json
        }
      }
    }
  }
`;

const OBJECT_QUERY = `
  query SettlementObject($address: SuiAddress!) {
    object(address: $address) {
      address
      version
      digest
      asMoveObject {
        contents {
          type { repr }
          json
        }
      }
    }
  }
`;

const CONFIG_QUERY = `
  query SettlementConfig($oracle: SuiAddress!, $revenue: SuiAddress!) {
    oracle: object(address: $oracle) {
      asMoveObject { contents { type { repr } json } }
    }
    revenue: object(address: $revenue) {
      asMoveObject { contents { type { repr } json } }
    }
  }
`;

const state = {
  running: false,
  timer: null,
  lastRunAt: null,
  lastSuccessAt: null,
  lastError: null,
  lastSettled: 0,
  totalSettled: 0,
  lastResult: null,
};

function isSuiId(value) {
  return /^0x[a-fA-F0-9]{1,64}$/.test(value);
}

function normalizedId(value) {
  return `0x${value.replace(/^0x/i, "").toLowerCase().padStart(64, "0")}`;
}

function normalizedMoveType(value) {
  return String(value)
    .replace(/\s+/g, "")
    .replace(/0x([a-f0-9]{1,64})/gi, (_match, address) => `0x${address.toLowerCase().padStart(64, "0")}`)
    .toLowerCase();
}

export function validateSettlementSignerAddresses(oracleAddress, settlementAddress) {
  if (!isSuiId(oracleAddress) || !isSuiId(settlementAddress)) {
    throw new Error("Oracle and settlement signers must be valid Sui addresses.");
  }
  const oracle = normalizedId(oracleAddress);
  const settlement = normalizedId(settlementAddress);
  const revenueAdmin = normalizedId(EXPECTED_REVENUE_RECIPIENT);
  if (oracle === revenueAdmin) {
    throw new Error("The oracle signer must be separate from the revenue/admin wallet.");
  }
  if (settlement === revenueAdmin) {
    throw new Error("The settlement gas wallet must be separate from the revenue/admin wallet.");
  }
  if (oracle === settlement) {
    throw new Error("The oracle signer and settlement gas wallet must be different.");
  }
}

function normalizedText(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function sameTeam(left, right) {
  const a = normalizedText(left);
  const b = normalizedText(right);
  return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
}

function dateKey(date) {
  return new Date(date).toISOString().slice(0, 10).replaceAll("-", "");
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function moveText(value) {
  if (Array.isArray(value)) return Buffer.from(value).toString("utf8");
  if (typeof value !== "string") return "";
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(value) && value.length % 4 === 0) {
    const decoded = Buffer.from(value, "base64");
    const decodedText = decoded.toString("utf8");
    if (
      decoded.length > 0
      && decodedText !== value
      && /^[\x20-\x7E]+$/.test(decodedText)
      && (/\s/.test(decodedText) || /^\d+$/.test(decodedText))
    ) {
      return decodedText;
    }
  }
  return value;
}

function moveU64(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

function moveU64String(value) {
  const text = String(value ?? "");
  if (!/^\d+$/.test(text)) return null;
  try {
    const parsed = BigInt(text);
    return parsed <= 0xffffffffffffffffn ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function eventOutcome(homeScore, awayScore) {
  if (homeScore === awayScore) return 2;
  return homeScore > awayScore ? 0 : 1;
}

function finalStatus(event) {
  const competitionStatus = event.competitions?.[0]?.status?.type || {};
  const eventStatus = event.status?.type || {};
  const stateValue = competitionStatus.state || eventStatus.state;
  const completed = competitionStatus.completed === true || eventStatus.completed === true;
  const detail = `${competitionStatus.name || ""} ${competitionStatus.shortDetail || ""} ${eventStatus.name || ""} ${eventStatus.shortDetail || ""}`;
  if (/postpon|cancel|suspend|abandon|delay/i.test(detail)) return false;
  return stateValue === "post" && (completed || /final|ft\b|ended/i.test(detail));
}

function parseFinalEvent(event, offer) {
  if (!event?.id || String(event.id) !== String(offer.event_id) || !finalStatus(event)) return null;
  const competitors = event.competitions?.[0]?.competitors || [];
  const home = competitors.find((competitor) => competitor.homeAway === "home") || competitors[0];
  const away = competitors.find((competitor) => competitor.homeAway === "away") || competitors[1];
  const homeName = home?.team?.displayName || home?.athlete?.displayName || "";
  const awayName = away?.team?.displayName || away?.athlete?.displayName || "";
  const homeScore = toNumber(home?.score?.value ?? home?.score);
  const awayScore = toNumber(away?.score?.value ?? away?.score);
  if (!homeName || !awayName || homeScore === null || awayScore === null) return null;
  if (!sameTeam(homeName, offer.home_team) || !sameTeam(awayName, offer.away_team)) return null;
  const marketType = String(offer.market_type ?? offer.marketType ?? "match_winner");
  const sportName = String(offer.sport_name ?? offer.sportName ?? "");
  const outcome = resolveSportsMarketOutcome(marketType, sportName, homeScore, awayScore);
  if (outcome === null || !validMarketOutcome(marketType, sportName, outcome)) return null;
  return {
    outcome,
    homeScore: String(homeScore),
    awayScore: String(awayScore),
    status: "FINAL",
    eventName: event.name || `${awayName} at ${homeName}`,
  };
}

function validMarketSelection(marketType, sportName, selection) {
  return isValidSportsMarketSelection(marketType, sportName, selection);
}

function validMarketOutcome(marketType, sportName, outcome) {
  return isValidSportsMarketSelection(marketType, sportName, outcome);
}

export function parseAccumulatorVoidEvent(event, leg, nowMs = Date.now()) {
  if (!event?.id || String(event.id) !== String(leg.eventId ?? leg.event_id)) return null;
  const competitors = event.competitions?.[0]?.competitors || [];
  const home = competitors.find((competitor) => competitor.homeAway === "home") || competitors[0];
  const away = competitors.find((competitor) => competitor.homeAway === "away") || competitors[1];
  const homeName = home?.team?.displayName || home?.athlete?.displayName || "";
  const awayName = away?.team?.displayName || away?.athlete?.displayName || "";
  if (
    !sameTeam(homeName, leg.homeTeam ?? leg.home_team)
    || !sameTeam(awayName, leg.awayTeam ?? leg.away_team)
  ) {
    return null;
  }

  const competitionStatus = event.competitions?.[0]?.status?.type || {};
  const eventStatus = event.status?.type || {};
  const detail = [
    competitionStatus.name,
    competitionStatus.shortDetail,
    eventStatus.name,
    eventStatus.shortDetail,
  ].filter(Boolean).join(" ").toLowerCase();
  const stateValue = competitionStatus.state || eventStatus.state;
  const completed = competitionStatus.completed === true || eventStatus.completed === true;
  if (/cancelled|canceled/.test(detail)) {
    return { reason: "cancelled", reasonCode: ACCUMULATOR_VOID_REASON.cancelled, status: detail };
  }
  if (/abandon/.test(detail) && (completed || stateValue === "post")) {
    return { reason: "abandoned", reasonCode: ACCUMULATOR_VOID_REASON.abandoned, status: detail };
  }
  if (/postpon|delay|resched/.test(detail)) {
    const matchStartMs = Number(leg.matchStartMs ?? leg.match_start_ms);
    if (
      Number.isFinite(matchStartMs)
      && nowMs >= matchStartMs
      && nowMs - matchStartMs >= ACCUMULATOR_VOID_GRACE_MS
    ) {
      return {
        reason: "postponed_timeout",
        reasonCode: ACCUMULATOR_VOID_REASON.postponedTimeout,
        status: detail,
      };
    }
  }
  return null;
}

async function graphQl(query, variables) {
  const response = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) throw new Error(`Sui GraphQL returned HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(payload.errors.map((error) => error.message).join("; "));
  }
  return payload.data;
}

function buildSettlementDigest(offerId, outcome, matchStartMs) {
  const idBytes = Buffer.from(normalizedId(offerId).slice(2), "hex");
  const timestampBytes = Buffer.alloc(8);
  timestampBytes.writeBigUInt64LE(BigInt(matchStartMs));
  const payload = Buffer.concat([SETTLEMENT_DOMAIN, idBytes, Buffer.from([outcome]), timestampBytes]);
  return Buffer.from(blake2b(payload, { dkLen: 32 }));
}

function readRuntimeConfig() {
  return {
    enabled: SETTLEMENT_ENABLED,
    valid:
      isSuiId(PACKAGE_ID)
      && isSuiId(ORACLE_CONFIG_ID)
      && isSuiId(REVENUE_CONFIG_ID)
      && Boolean(ORACLE_PRIVATE_KEY)
      && Boolean(SETTLEMENT_PRIVATE_KEY),
  };
}

export function isOpenSportsOfferStatus(status) {
  return String(status) === String(STATUS_OPEN);
}

export function isFilledSportsOfferStatus(status) {
  return String(status) === String(STATUS_FILLED);
}

async function getSigner(value, label) {
  try {
    return Ed25519Keypair.fromSecretKey(value);
  } catch (error) {
    throw new Error(`${label} must be a valid Sui Ed25519 bech32 private key: ${error.message}`);
  }
}

async function verifyOnChainConfig(oracleKeypair) {
  const data = await graphQl(CONFIG_QUERY, {
    oracle: ORACLE_CONFIG_ID,
    revenue: REVENUE_CONFIG_ID,
  });
  const oracleContents = data.oracle?.asMoveObject?.contents;
  const revenueContents = data.revenue?.asMoveObject?.contents;
  const oracleType = oracleContents?.type?.repr || "";
  const revenueType = revenueContents?.type?.repr || "";
  if (oracleType !== `${PACKAGE_ID}::sports::OracleConfig`) {
    throw new Error("OracleConfig type does not belong to the configured sports package.");
  }
  if (revenueType !== `${PACKAGE_ID}::sports::RevenueConfig`) {
    throw new Error("RevenueConfig type does not belong to the configured sports package.");
  }
  const publicKey = oracleContents.json?.public_key;
  const expectedPublicKey = Buffer.from(oracleKeypair.getPublicKey().toRawBytes()).toString("base64");
  if (publicKey !== expectedPublicKey) {
    throw new Error("Oracle private key does not match the public key stored in OracleConfig.");
  }
  const revenue = revenueContents.json || {};
  if (
    normalizedId(revenue.recipient || ZERO_ADDRESS) !== normalizedId(EXPECTED_REVENUE_RECIPIENT)
    || Number(revenue.fee_bps) !== EXPECTED_FEE_BPS
  ) {
    throw new Error("RevenueConfig does not match the fixed 2.5% package configuration.");
  }
}

async function loadCursor() {
  const result = await getDatabasePool().query(
    "SELECT event_cursor FROM sports_settlement_cursor WHERE id = 1",
  );
  return result.rows[0]?.event_cursor || null;
}

async function saveCursor(cursor) {
  await getDatabasePool().query(
    `INSERT INTO sports_settlement_cursor (id, event_cursor, updated_at)
     VALUES (1, $1, NOW())
     ON CONFLICT (id) DO UPDATE SET event_cursor = EXCLUDED.event_cursor, updated_at = NOW()`,
    [cursor],
  );
}

function parseAcceptedEvent(node) {
  const value = node.contents?.json;
  if (!value?.offer_id) return null;
  return {
    offerId: normalizedId(value.offer_id),
    acceptedAt: node.timestamp || new Date().toISOString(),
  };
}

export function parseSportsOfferObject(offerId, type, value, expectedStatus) {
  if (expectedStatus !== STATUS_OPEN && expectedStatus !== STATUS_FILLED) return null;
  if (!value || !type.startsWith(OFFER_TYPE_PREFIX)) return null;
  const statusMatches = expectedStatus === STATUS_OPEN
    ? isOpenSportsOfferStatus(value.status)
    : isFilledSportsOfferStatus(value.status);
  if (!statusMatches) return null;
  const typeArgument = type.slice(OFFER_TYPE_PREFIX.length).replace(/>$/, "");
  const prediction = moveU64(value.prediction);
  const oddsBps = moveU64(value.odds_bps);
  const matchStartMs = moveU64(value.match_start_ms);
  const marketType = moveText(value.market_type);
  const sportName = moveText(value.sport_name);
  if (
    prediction === null
    || !validMarketSelection(marketType, sportName, prediction)
    || oddsBps === null
    || matchStartMs === null
  ) return null;
  return {
    offerId: normalizedId(offerId),
    creator: normalizedId(value.creator || ZERO_ADDRESS),
    eventId: moveText(value.event_id),
    eventName: moveText(value.event_name),
    homeTeam: moveText(value.home_team),
    awayTeam: moveText(value.away_team),
    leagueName: moveText(value.league_name),
    sportName: moveText(value.sport_name),
    marketType,
    prediction,
    oddsBps,
    makerStake: moveU64(value.maker_stake),
    takerStakeRequired: moveU64(value.taker_stake_required),
    matchStartMs,
    expiresAtMs: moveU64(value.expires_at_ms),
    offerType: typeArgument,
  };
}

export function parseAccumulatorOfferObject(offerId, type, value, expectedStatus) {
  if (expectedStatus !== STATUS_OPEN && expectedStatus !== STATUS_FILLED) return null;
  if (!value || !type.startsWith(ACCUMULATOR_OFFER_TYPE_PREFIX)) return null;
  const statusMatches = expectedStatus === STATUS_OPEN
    ? isOpenSportsOfferStatus(value.status)
    : isFilledSportsOfferStatus(value.status);
  if (!statusMatches || !Array.isArray(value.legs)) return null;
  const typeArgument = type
    .slice(ACCUMULATOR_OFFER_TYPE_PREFIX.length)
    .replace(/>$/, "");
  const legs = value.legs.map((valueLeg) => {
    if (!valueLeg || typeof valueLeg !== "object") return null;
    const prediction = moveU64(valueLeg.prediction);
    const oddsBps = moveU64String(valueLeg.odds_bps);
    const matchStartMs = moveU64(valueLeg.match_start_ms);
    const leg = {
      eventId: moveText(valueLeg.event_id),
      eventName: moveText(valueLeg.event_name),
      homeTeam: moveText(valueLeg.home_team),
      awayTeam: moveText(valueLeg.away_team),
      leagueName: moveText(valueLeg.league_name),
      sportName: moveText(valueLeg.sport_name),
      marketType: moveText(valueLeg.market_type),
      prediction,
      oddsBps,
      matchStartMs,
    };
    if (
      !leg.eventId
      || !leg.eventName
      || !leg.homeTeam
      || !leg.awayTeam
      || prediction === null
      || !validMarketSelection(leg.marketType, leg.sportName, prediction)
      || oddsBps === null
      || BigInt(oddsBps) < 10_100n
      || BigInt(oddsBps) > 100_000n
      || matchStartMs === null
    ) {
      return null;
    }
    return leg;
  });
  if (legs.length < 2 || legs.length > 10 || legs.some((leg) => !leg)) return null;
  const eventIds = legs.map((leg) => leg.eventId);
  if (new Set(eventIds).size !== eventIds.length) return null;

  const combinedOddsBps = moveU64String(value.combined_odds_bps);
  const recomputedOddsBps = computeAccumulatorOddsBps(legs.map((leg) => leg.oddsBps));
  const makerStake = moveU64String(value.maker_stake);
  const takerStakeRequired = moveU64String(value.taker_stake_required);
  const expiresAtMs = moveU64(value.expires_at_ms);
  const matchStartMs = Math.min(...legs.map((leg) => leg.matchStartMs));
  const expectedTakerStake = makerStake === null || combinedOddsBps === null
    ? null
    : computeAccumulatorTakerStake(makerStake, combinedOddsBps);
  if (
    combinedOddsBps === null
    || recomputedOddsBps === null
    || recomputedOddsBps.toString() !== combinedOddsBps
    || makerStake === null
    || takerStakeRequired === null
    || expiresAtMs === null
    || expectedTakerStake === null
    || expectedTakerStake.toString() !== takerStakeRequired
    || expiresAtMs > matchStartMs
  ) {
    return null;
  }
  return {
    kind: "accumulator",
    offerId: normalizedId(offerId),
    creator: normalizedId(value.creator || ZERO_ADDRESS),
    legs,
    combinedOddsBps,
    makerStake,
    takerStakeRequired,
    matchStartMs,
    expiresAtMs,
    offerType: typeArgument,
  };
}

export function parseHouseMarketBookObject(bookId, type, value) {
  if (!value || type !== HOUSE_MARKET_BOOK_TYPE || !Array.isArray(value.lines)) return null;
  const lines = value.lines
    .map((rawLine, lineIndex) => {
      if (!rawLine || typeof rawLine !== "object") return null;
      const selection = moveU64(rawLine.selection);
      const oddsBps = moveU64String(rawLine.odds_bps);
      const matchStartMs = moveU64(rawLine.match_start_ms);
      const expiresAtMs = moveU64(rawLine.expires_at_ms);
      const marketType = moveText(rawLine.market_type);
      const sportName = moveText(rawLine.sport_name);
      if (
        selection === null
        || !validMarketSelection(marketType, sportName, selection)
        || oddsBps === null
        || BigInt(oddsBps) < 10_100n
        || BigInt(oddsBps) > 100_000n
        || matchStartMs === null
        || expiresAtMs === null
      ) {
        return null;
      }
      return {
        lineIndex,
        eventId: moveText(rawLine.event_id),
        eventName: moveText(rawLine.event_name),
        homeTeam: moveText(rawLine.home_team),
        awayTeam: moveText(rawLine.away_team),
        leagueName: moveText(rawLine.league_name),
        sportName,
        marketType,
        selection,
        oddsBps,
        matchStartMs,
        expiresAtMs,
        active: Boolean(rawLine.active),
      };
    })
    .filter(Boolean);
  return {
    bookId: normalizedId(bookId),
    paused: Boolean(value.paused),
    lines,
  };
}

export function parseHouseBankObject(bankId, type, value) {
  const normalizedType = normalizedMoveType(type);
  const normalizedPrefix = normalizedMoveType(HOUSE_BANK_TYPE_PREFIX);
  if (!value || !normalizedType.startsWith(normalizedPrefix) || !normalizedType.endsWith(">")) return null;
  const assetType = type.slice(type.indexOf("<") + 1).replace(/>\s*$/, "").trim();
  const normalizedAssetType = normalizedMoveType(normalizedType.slice(normalizedPrefix.length, -1));
  const suiType = normalizedMoveType("0x2::sui::SUI");
  const jasonType = normalizedMoveType(JASON_COIN_TYPE);
  if (normalizedAssetType !== suiType && normalizedAssetType !== jasonType) return null;
  const vaultBalance = moveU64String(value.vault?.value ?? value.vault);
  const lockedLiability = moveU64String(value.locked_liability);
  const maxBet = moveU64String(value.max_bet);
  const maxLiability = moveU64String(value.max_liability);
  if (
    vaultBalance === null
    || lockedLiability === null
    || maxBet === null
    || maxLiability === null
  ) {
    return null;
  }
  const vaultBig = BigInt(vaultBalance);
  const lockedBig = BigInt(lockedLiability);
  const maxLiabilityBig = BigInt(maxLiability);
  const cappedVault = vaultBig < maxLiabilityBig ? vaultBig : maxLiabilityBig;
  const availableLiquidity = cappedVault > lockedBig ? (cappedVault - lockedBig).toString() : "0";
  return {
    bankId: normalizedId(bankId),
    assetType,
    asset: normalizedAssetType === suiType ? "SUI" : "JASON",
    vaultBalance,
    lockedLiability,
    availableLiquidity,
    maxBet,
    maxLiability,
    paused: Boolean(value.paused),
  };
}

export function parseHouseBetObject(betId, type, value) {
  if (!value || !type.startsWith(HOUSE_BET_TYPE_PREFIX)) return null;
  if (String(value.status) !== String(HOUSE_BET_OPEN) || !Array.isArray(value.legs)) return null;
  const assetType = type.slice(HOUSE_BET_TYPE_PREFIX.length).replace(/>$/, "");
  const legs = value.legs.map((valueLeg) => {
    if (!valueLeg || typeof valueLeg !== "object") return null;
    const prediction = moveU64(valueLeg.prediction);
    const oddsBps = moveU64String(valueLeg.odds_bps);
    const matchStartMs = moveU64(valueLeg.match_start_ms);
    const leg = {
      eventId: moveText(valueLeg.event_id),
      eventName: moveText(valueLeg.event_name),
      homeTeam: moveText(valueLeg.home_team),
      awayTeam: moveText(valueLeg.away_team),
      leagueName: moveText(valueLeg.league_name),
      sportName: moveText(valueLeg.sport_name),
      marketType: moveText(valueLeg.market_type),
      prediction,
      oddsBps,
      matchStartMs,
    };
    if (
      !leg.eventId
      || !leg.eventName
      || !leg.homeTeam
      || !leg.awayTeam
      || prediction === null
      || !validMarketSelection(leg.marketType, leg.sportName, prediction)
      || oddsBps === null
      || BigInt(oddsBps) < 10_100n
      || BigInt(oddsBps) > 100_000n
      || matchStartMs === null
    ) {
      return null;
    }
    return leg;
  });
  if (legs.length < 1 || legs.length > 10 || legs.some((leg) => !leg)) return null;
  const eventIds = legs.map((leg) => leg.eventId);
  if (new Set(eventIds).size !== eventIds.length) return null;

  const combinedOddsBps = moveU64String(value.combined_odds_bps);
  const recomputedOddsBps = computeHouseCombinedOddsBps(legs.map((leg) => leg.oddsBps));
  const stakeAmount = moveU64String(value.stake_amount);
  const lockedLiability = moveU64String(value.locked_liability);
  const expectedLiability = stakeAmount === null || combinedOddsBps === null
    ? null
    : computeHouseBetLiability(stakeAmount, combinedOddsBps);
  const bankId = normalizedId(value.bank_id || ZERO_ADDRESS);
  const player = normalizedId(value.player || ZERO_ADDRESS);
  if (
    !isSuiId(bankId)
    || !isSuiId(player)
    || combinedOddsBps === null
    || recomputedOddsBps === null
    || recomputedOddsBps.toString() !== combinedOddsBps
    || stakeAmount === null
    || lockedLiability === null
    || expectedLiability === null
    || expectedLiability.toString() !== lockedLiability
  ) {
    return null;
  }
  return {
    betId: normalizedId(betId),
    bankId,
    player,
    legs,
    assetType,
    combinedOddsBps,
    stakeAmount,
    lockedLiability,
    matchStartMs: Math.min(...legs.map((leg) => leg.matchStartMs)),
  };
}

async function readHouseBet(betId) {
  const data = await graphQl(OBJECT_QUERY, { address: betId });
  const contents = data.object?.asMoveObject?.contents;
  const type = contents?.type?.repr || "";
  return parseHouseBetObject(betId, type, contents?.json);
}

export async function getHouseSportsBoard() {
  const configured = isSuiId(HOUSE_MARKET_BOOK_ID)
    && (isSuiId(HOUSE_SUI_BANK_ID) || isSuiId(HOUSE_JASON_BANK_ID));
  if (!configured) {
    return {
      configured: false,
      bookId: null,
      bookPaused: true,
      lines: [],
      banks: { SUI: null, JASON: null },
    };
  }
  const [bookData, suiBankData, jasonBankData] = await Promise.all([
    graphQl(OBJECT_QUERY, { address: HOUSE_MARKET_BOOK_ID }).catch(() => null),
    isSuiId(HOUSE_SUI_BANK_ID)
      ? graphQl(OBJECT_QUERY, { address: HOUSE_SUI_BANK_ID }).catch(() => null)
      : Promise.resolve(null),
    isSuiId(HOUSE_JASON_BANK_ID)
      ? graphQl(OBJECT_QUERY, { address: HOUSE_JASON_BANK_ID }).catch(() => null)
      : Promise.resolve(null),
  ]);
  const bookContents = bookData?.object?.asMoveObject?.contents;
  const parsedBook = bookContents
    ? parseHouseMarketBookObject(HOUSE_MARKET_BOOK_ID, bookContents.type?.repr || "", bookContents.json)
    : null;
  const suiContents = suiBankData?.object?.asMoveObject?.contents;
  const suiBank = suiContents
    ? parseHouseBankObject(HOUSE_SUI_BANK_ID, suiContents.type?.repr || "", suiContents.json)
    : null;
  const jasonContents = jasonBankData?.object?.asMoveObject?.contents;
  const jasonBank = jasonContents
    ? parseHouseBankObject(HOUSE_JASON_BANK_ID, jasonContents.type?.repr || "", jasonContents.json)
    : null;
  const nowMs = Date.now();
  return {
    configured: Boolean(parsedBook),
    bookId: parsedBook?.bookId || null,
    bookPaused: parsedBook ? parsedBook.paused : true,
    lines: parsedBook
      ? parsedBook.lines.filter((line) => line.active && line.expiresAtMs > nowMs && line.matchStartMs > nowMs)
      : [],
    banks: {
      SUI: suiBank,
      JASON: jasonBank,
    },
  };
}

async function readOffer(offerId, expectedStatus) {
  const data = await graphQl(OBJECT_QUERY, { address: offerId });
  const contents = data.object?.asMoveObject?.contents;
  const type = contents?.type?.repr || "";
  return parseSportsOfferObject(offerId, type, contents?.json, expectedStatus);
}

async function readAccumulatorOffer(offerId, expectedStatus) {
  const data = await graphQl(OBJECT_QUERY, { address: offerId });
  const contents = data.object?.asMoveObject?.contents;
  const type = contents?.type?.repr || "";
  return parseAccumulatorOfferObject(offerId, type, contents?.json, expectedStatus);
}

/**
 * Read the most recent open offers directly from Sui. The chain is the source
 * of truth here: Railway's settlement ledger intentionally only stores filled
 * offers, so it cannot be used as the public open-market index.
 */
export async function listOpenSportsOffers(limit = 50) {
  const boundedLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const data = await graphQl(OPEN_OFFER_EVENTS_QUERY, {
    last: boundedLimit,
    type: OFFER_CREATED_EVENT,
  });
  const eventNodes = data.events?.nodes || [];
  const offers = await Promise.all(
    eventNodes.map(async (node) => {
      const offerId = normalizedId(node.contents?.json?.offer_id || "");
      if (!isSuiId(offerId)) return null;
      try {
        return await readOffer(offerId, STATUS_OPEN);
      } catch (error) {
        console.warn(`Unable to read sports offer ${offerId}: ${error.message}`);
        return null;
      }
    }),
  );
  return offers.filter(Boolean).sort((left, right) => Number(left.matchStartMs) - Number(right.matchStartMs));
}

export async function listOpenSportsAccumulatorOffers(limit = 50) {
  const boundedLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const data = await graphQl(OPEN_OFFER_EVENTS_QUERY, {
    last: boundedLimit,
    type: ACCUMULATOR_OFFER_CREATED_EVENT,
  });
  const eventNodes = data.events?.nodes || [];
  const offers = await Promise.all(
    eventNodes.map(async (node) => {
      const offerId = normalizedId(node.contents?.json?.offer_id || "");
      if (!isSuiId(offerId)) return null;
      try {
        return await readAccumulatorOffer(offerId, STATUS_OPEN);
      } catch (error) {
        console.warn(`Unable to read accumulator offer ${offerId}: ${error.message}`);
        return null;
      }
    }),
  );
  const nowMs = Date.now();
  return offers
    .filter((offer) => offer
      && Number(offer.matchStartMs) > nowMs
      && Number(offer.expiresAtMs) > nowMs)
    .sort((left, right) => Number(left.matchStartMs) - Number(right.matchStartMs));
}

async function persistOffer(offer) {
  await getDatabasePool().query(
    `INSERT INTO sports_settlement_offers (
       offer_id, event_id, event_name, home_team, away_team, league_name,
       sport_name, market_type, prediction, odds_bps, match_start_ms,
       offer_type, first_seen_at, last_seen_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW())
     ON CONFLICT (offer_id) DO UPDATE SET
       event_id = EXCLUDED.event_id,
       event_name = EXCLUDED.event_name,
       home_team = EXCLUDED.home_team,
       away_team = EXCLUDED.away_team,
       league_name = EXCLUDED.league_name,
       sport_name = EXCLUDED.sport_name,
       market_type = EXCLUDED.market_type,
       prediction = EXCLUDED.prediction,
       odds_bps = EXCLUDED.odds_bps,
       match_start_ms = EXCLUDED.match_start_ms,
       offer_type = EXCLUDED.offer_type,
       last_seen_at = NOW(),
       last_error = NULL
     WHERE sports_settlement_offers.status <> 'settled'`,
    [
      offer.offerId,
      offer.eventId,
      offer.eventName,
      offer.homeTeam,
      offer.awayTeam,
      offer.leagueName,
      offer.sportName,
      offer.marketType,
      offer.prediction,
      offer.oddsBps,
      offer.matchStartMs,
      offer.offerType,
    ],
  );
}

async function discoverAcceptedOffers() {
  let cursor = await loadCursor();
  let pages = 0;
  let discovered = 0;
  do {
    const data = await graphQl(EVENTS_QUERY, {
      first: 100,
      after: cursor,
      type: OFFER_ACCEPTED_EVENT,
    });
    const connection = data.events;
    for (const node of connection.nodes || []) {
      const accepted = parseAcceptedEvent(node);
      if (!accepted) continue;
      const offer = await readOffer(accepted.offerId, STATUS_FILLED);
      if (offer) {
        await persistOffer(offer);
        discovered += 1;
      }
    }
    cursor = connection.pageInfo?.endCursor || cursor;
    pages += 1;
    if (!connection.pageInfo?.hasNextPage) break;
  } while (pages < 5);
  if (cursor) await saveCursor(cursor);
  return discovered;
}

async function loadAccumulatorCursor() {
  const result = await getDatabasePool().query(
    "SELECT event_cursor FROM sports_accumulator_settlement_cursor WHERE id = 1",
  );
  return result.rows[0]?.event_cursor || null;
}

async function saveAccumulatorCursor(cursor) {
  await getDatabasePool().query(
    `INSERT INTO sports_accumulator_settlement_cursor (id, event_cursor, updated_at)
     VALUES (1, $1, NOW())
     ON CONFLICT (id) DO UPDATE
       SET event_cursor = EXCLUDED.event_cursor, updated_at = NOW()`,
    [cursor],
  );
}

async function persistAccumulatorOffer(offer) {
  await getDatabasePool().query(
    `INSERT INTO sports_settlement_accumulator_offers (
       offer_id, legs, offer_type, combined_odds_bps, maker_stake,
       taker_stake_required, match_start_ms, expires_at_ms,
       first_seen_at, last_seen_at
     ) VALUES ($1, $2::jsonb, $3, $4, $5, $6, $7, $8, NOW(), NOW())
     ON CONFLICT (offer_id) DO UPDATE SET
       legs = EXCLUDED.legs,
       offer_type = EXCLUDED.offer_type,
       combined_odds_bps = EXCLUDED.combined_odds_bps,
       maker_stake = EXCLUDED.maker_stake,
       taker_stake_required = EXCLUDED.taker_stake_required,
       match_start_ms = EXCLUDED.match_start_ms,
       expires_at_ms = EXCLUDED.expires_at_ms,
       last_seen_at = NOW(),
       last_error = NULL
     WHERE sports_settlement_accumulator_offers.status NOT IN ('settled', 'refunded')`,
    [
      offer.offerId,
      JSON.stringify(offer.legs),
      offer.offerType,
      offer.combinedOddsBps,
      offer.makerStake,
      offer.takerStakeRequired,
      offer.matchStartMs,
      offer.expiresAtMs,
    ],
  );
}

async function discoverAcceptedAccumulatorOffers() {
  let cursor = await loadAccumulatorCursor();
  let pages = 0;
  let discovered = 0;
  do {
    const data = await graphQl(EVENTS_QUERY, {
      first: 100,
      after: cursor,
      type: ACCUMULATOR_OFFER_ACCEPTED_EVENT,
    });
    const connection = data.events;
    for (const node of connection.nodes || []) {
      const accepted = parseAcceptedEvent(node);
      if (!accepted) continue;
      const offer = await readAccumulatorOffer(accepted.offerId, STATUS_FILLED);
      if (offer) {
        await persistAccumulatorOffer(offer);
        discovered += 1;
      }
    }
    cursor = connection.pageInfo?.endCursor || cursor;
    pages += 1;
    if (!connection.pageInfo?.hasNextPage) break;
  } while (pages < 5);
  if (cursor) await saveAccumulatorCursor(cursor);
  return discovered;
}

function leagueForOffer(offer) {
  const leagueName = normalizedText(offer.league_name ?? offer.leagueName);
  return leagues.find((league) =>
    normalizedText(league.label) === leagueName
    || normalizedText(league.league) === leagueName,
  ) || null;
}

async function fetchLeagueEvents(league, startTime, endTime) {
  const dates = [];
  const cursor = new Date(startTime);
  cursor.setUTCHours(0, 0, 0, 0);
  const lastDay = new Date(endTime);
  lastDay.setUTCHours(0, 0, 0, 0);
  while (cursor <= lastDay) {
    dates.push(dateKey(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const results = await Promise.allSettled(dates.map(async (date) => {
    const url = new URL(`https://site.api.espn.com/apis/site/v2/sports/${league.sport}/${league.league}/scoreboard`);
    url.searchParams.set("dates", date);
    url.searchParams.set("limit", "100");
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`${league.label} ESPN feed returned HTTP ${response.status}`);
    const payload = await response.json();
    return payload.events || [];
  }));
  const successfulDays = results.filter((result) => result.status === "fulfilled");
  if (!successfulDays.length) throw new Error(`${league.label} ESPN feed returned no readable days`);
  return successfulDays.flatMap((result) => result.value);
}

async function loadFinalResults(offers) {
  const byEventId = new Map();
  const failures = new Set();
  const groups = new Map();
  for (const offer of offers) {
    const league = leagueForOffer(offer) || { sport: "*", league: "*", label: "all leagues" };
    const key = `${league.sport}/${league.league}`;
    const current = groups.get(key) || { league, offers: [] };
    current.offers.push(offer);
    groups.set(key, current);
  }
  const tasks = [];
  for (const { league, offers: groupedOffers } of groups.values()) {
    const start = new Date(Math.min(...groupedOffers.map((offer) => offer.match_start_ms)) - 2 * 86400000);
    const end = new Date(Math.max(...groupedOffers.map((offer) => offer.match_start_ms)) + 2 * 86400000);
    const selectedLeagues = league.sport === "*" ? leagues : [league];
    for (const selectedLeague of selectedLeagues) {
      tasks.push(fetchLeagueEvents(selectedLeague, start, end)
        .then((events) => ({ selectedLeague, events }))
        .catch(() => {
          failures.add(`${selectedLeague.sport}/${selectedLeague.league}`);
          return { selectedLeague, events: [] };
        }));
    }
  }
  const results = await Promise.all(tasks);
  for (const { selectedLeague, events } of results) {
    for (const event of events) {
      const offer = offers.find((candidate) => candidate.event_id === String(event.id));
      if (!offer) continue;
      const result = parseFinalEvent(event, offer);
      if (result) byEventId.set(offer.offer_id, result);
      else if (!byEventId.has(offer.offer_id)) {
        byEventId.set(offer.offer_id, {
          unavailable: true,
          feedKey: `${selectedLeague.sport}/${selectedLeague.league}`,
          reason: "ESPN has not published a verified final score for this event.",
        });
      }
    }
  }
  return { byEventId, failures };
}

async function loadAccumulatorResults(offers, nowMs = Date.now()) {
  const statesByOffer = new Map();
  const legLookup = new Map();
  const groups = new Map();
  for (const offer of offers) {
    statesByOffer.set(offer.offer_id, Array(offer.legs.length).fill(null));
    offer.legs.forEach((leg, index) => {
      const league = leagueForOffer(leg);
      if (!league) return;
      const key = `${league.sport}/${league.league}`;
      const group = groups.get(key) || { league, legs: [] };
      group.legs.push({ offer, leg, index });
      groups.set(key, group);
      const targets = legLookup.get(String(leg.eventId)) || [];
      targets.push({ offer, leg, index });
      legLookup.set(String(leg.eventId), targets);
    });
  }

  const failures = new Set();
  const tasks = [...groups.entries()].map(async ([key, group]) => {
    const start = new Date(Math.min(...group.legs.map(({ leg }) => Number(leg.matchStartMs))) - 2 * 86400000);
    const end = new Date(Math.max(...group.legs.map(({ leg }) => Number(leg.matchStartMs))) + 2 * 86400000);
    try {
      return { key, events: await fetchLeagueEvents(group.league, start, end) };
    } catch {
      failures.add(key);
      return { key, events: [] };
    }
  });
  const feeds = await Promise.all(tasks);
  for (const { events } of feeds) {
    for (const event of events) {
      const targets = legLookup.get(String(event.id)) || [];
      for (const { offer, leg, index } of targets) {
        const final = parseFinalEvent(event, {
          event_id: leg.eventId,
          home_team: leg.homeTeam,
          away_team: leg.awayTeam,
          market_type: leg.marketType,
          sport_name: leg.sportName,
        });
        if (final) {
          statesByOffer.get(offer.offer_id)[index] = {
            kind: "final",
            ...final,
          };
          continue;
        }
        const voidResult = parseAccumulatorVoidEvent(event, leg, nowMs);
        if (voidResult) {
          statesByOffer.get(offer.offer_id)[index] = {
            kind: "void",
            ...voidResult,
          };
        }
      }
    }
  }

  const byOfferId = new Map();
  for (const [offerId, legStates] of statesByOffer) {
    const voidIndex = legStates.findIndex((state) => state?.kind === "void");
    if (voidIndex !== -1) {
      const voidLeg = legStates[voidIndex];
      const result = {
        kind: "void",
        voidLegIndex: voidIndex,
        voidReason: voidLeg.reasonCode,
        fingerprint: JSON.stringify({
          kind: "void",
          voidLegIndex: voidIndex,
          voidReason: voidLeg.reasonCode,
          status: voidLeg.status,
        }),
      };
      byOfferId.set(offerId, result);
      continue;
    }
    if (legStates.length > 0 && legStates.every((state) => state?.kind === "final")) {
      const outcomes = legStates.map((state) => state.outcome);
      byOfferId.set(offerId, {
        kind: "final",
        outcomes,
        fingerprint: JSON.stringify({
          kind: "final",
          legs: legStates.map((state) => ({
            outcome: state.outcome,
            homeScore: state.homeScore,
            awayScore: state.awayScore,
            status: state.status,
          })),
        }),
      });
    }
  }
  return { byOfferId, failures };
}

async function recordObservation(offer, result) {
  return withDatabaseTransaction(async (client) => {
    const existing = await client.query(
      `SELECT confirmations, last_outcome, last_home_score, last_away_score, status
       FROM sports_settlement_offers WHERE offer_id = $1 FOR UPDATE`,
      [offer.offer_id],
    );
    if (!existing.rows[0] || existing.rows[0].status === "settled") return existing.rows[0] || null;
    const row = existing.rows[0];
    const same =
      Number(row.last_outcome) === result.outcome
      && String(row.last_home_score) === result.homeScore
      && String(row.last_away_score) === result.awayScore;
    const confirmations = same ? Number(row.confirmations || 0) + 1 : 1;
    const updated = await client.query(
      `UPDATE sports_settlement_offers
       SET confirmations = $2, last_outcome = $3, last_home_score = $4,
           last_away_score = $5, last_result_status = $6, last_seen_at = NOW(),
           status = CASE WHEN $2 >= $7 THEN 'confirmed' ELSE 'pending' END,
           last_error = NULL
       WHERE offer_id = $1
       RETURNING *`,
      [
        offer.offer_id,
        confirmations,
        result.outcome,
        result.homeScore,
        result.awayScore,
        result.status,
        MIN_CONFIRMATIONS,
      ],
    );
    return updated.rows[0];
  });
}

async function recordAccumulatorObservation(offer, result) {
  return withDatabaseTransaction(async (client) => {
    const existing = await client.query(
      `SELECT confirmations, last_result_fingerprint, status
       FROM sports_settlement_accumulator_offers
       WHERE offer_id = $1 FOR UPDATE`,
      [offer.offer_id],
    );
    if (!existing.rows[0] || ["settled", "refunded"].includes(existing.rows[0].status)) {
      return existing.rows[0] || null;
    }
    const row = existing.rows[0];
    const confirmations = row.last_result_fingerprint === result.fingerprint
      ? Number(row.confirmations || 0) + 1
      : 1;
    const updated = await client.query(
      `UPDATE sports_settlement_accumulator_offers
       SET confirmations = $2,
           last_result_fingerprint = $3,
           last_outcomes = $4::jsonb,
           last_void_leg_index = $5,
           last_void_reason = $6,
           last_seen_at = NOW(),
           status = CASE WHEN $2 >= $7 THEN 'confirmed' ELSE 'pending' END,
           last_error = NULL
       WHERE offer_id = $1
       RETURNING *`,
      [
        offer.offer_id,
        confirmations,
        result.fingerprint,
        result.outcomes ? JSON.stringify(result.outcomes) : null,
        result.kind === "void" ? result.voidLegIndex : null,
        result.kind === "void" ? result.voidReason : null,
        MIN_CONFIRMATIONS,
      ],
    );
    return updated.rows[0];
  });
}

async function saveOfferError(offerId, message) {
  await getDatabasePool().query(
    "UPDATE sports_settlement_offers SET last_error = $2, last_seen_at = NOW() WHERE offer_id = $1",
    [offerId, message.slice(0, 1000)],
  );
}

async function saveAccumulatorOfferError(offerId, message) {
  await getDatabasePool().query(
    `UPDATE sports_settlement_accumulator_offers
     SET last_error = $2, last_seen_at = NOW()
     WHERE offer_id = $1`,
    [offerId, message.slice(0, 1000)],
  );
}

async function executeSettlement(offer, result, oracleKeypair, settlementKeypair, client) {
  const digest = buildSettlementDigest(offer.offer_id, result.outcome, Number(offer.match_start_ms));
  const signature = await oracleKeypair.sign(digest);
  const verified = await oracleKeypair.getPublicKey().verify(digest, signature);
  if (!verified) throw new Error("Local oracle signature verification failed.");

  const tx = new Transaction();
  tx.setSender(settlementKeypair.toSuiAddress());
  tx.setGasBudget(GAS_BUDGET);
  tx.moveCall({
    target: `${PACKAGE_ID}::sports::settle_offer`,
    typeArguments: [offer.offer_type],
    arguments: [
      tx.object(offer.offer_id),
      tx.pure.u8(result.outcome),
      tx.pure.vector("u8", signature),
      tx.object(ORACLE_CONFIG_ID),
      tx.object(REVENUE_CONFIG_ID),
      tx.object(CLOCK_ID),
    ],
  });
  const bytes = await tx.build({ client });
  const simulation = await client.simulateTransaction({
    transaction: bytes,
    checksEnabled: true,
    doGasSelection: true,
    include: { effects: true },
  });
  if (simulation.$kind === "FailedTransaction") {
    throw new Error("Sui simulation rejected settlement before payment.");
  }
  const resultPayload = await settlementKeypair.signAndExecuteTransaction({ transaction: tx, client });
  if (resultPayload.$kind === "FailedTransaction") {
    throw new Error("Sui settlement transaction failed.");
  }
  const transaction = resultPayload.Transaction;
  const digestValue = transaction?.digest || transaction?.effects?.digest;
  if (!digestValue) throw new Error("Settlement transaction returned without a digest.");
  return digestValue;
}

async function executeAccumulatorTransaction(tx, settlementKeypair, client) {
  tx.setSender(settlementKeypair.toSuiAddress());
  tx.setGasBudget(GAS_BUDGET);
  const bytes = await tx.build({ client });
  const simulation = await client.simulateTransaction({
    transaction: bytes,
    checksEnabled: true,
    doGasSelection: true,
    include: { effects: true },
  });
  if (simulation.$kind === "FailedTransaction") {
    throw new Error("Sui simulation rejected accumulator settlement before payment.");
  }
  const resultPayload = await settlementKeypair.signAndExecuteTransaction({ transaction: tx, client });
  if (resultPayload.$kind === "FailedTransaction") {
    throw new Error("Sui accumulator settlement transaction failed.");
  }
  const transaction = resultPayload.Transaction;
  const digestValue = transaction?.digest || transaction?.effects?.digest;
  if (!digestValue) {
    throw new Error("Accumulator settlement transaction returned without a digest.");
  }
  return digestValue;
}

async function executeAccumulatorSettlement(offer, result, oracleKeypair, settlementKeypair, client) {
  const digest = buildAccumulatorSettlementDigest(offer.offer_id, result.outcomes);
  const signature = await oracleKeypair.sign(digest);
  if (!await oracleKeypair.getPublicKey().verify(digest, signature)) {
    throw new Error("Local accumulator oracle signature verification failed.");
  }
  const tx = new Transaction();
  tx.moveCall({
    target: `${PACKAGE_ID}::sports::settle_accumulator_offer`,
    typeArguments: [offer.offer_type],
    arguments: [
      tx.object(offer.offer_id),
      tx.pure.vector("u8", result.outcomes),
      tx.pure.vector("u8", signature),
      tx.object(ORACLE_CONFIG_ID),
      tx.object(REVENUE_CONFIG_ID),
      tx.object(CLOCK_ID),
    ],
  });
  return executeAccumulatorTransaction(tx, settlementKeypair, client);
}

async function executeAccumulatorVoid(offer, result, oracleKeypair, settlementKeypair, client) {
  const leg = offer.legs[result.voidLegIndex];
  if (!leg) throw new Error("Accumulator void refers to an unknown fixture leg.");
  const digest = buildAccumulatorVoidDigest(
    offer.offer_id,
    result.voidLegIndex,
    result.voidReason,
    leg.matchStartMs,
    leg.eventId,
  );
  const signature = await oracleKeypair.sign(digest);
  if (!await oracleKeypair.getPublicKey().verify(digest, signature)) {
    throw new Error("Local accumulator void signature verification failed.");
  }
  const tx = new Transaction();
  tx.moveCall({
    target: `${PACKAGE_ID}::sports::void_accumulator_offer`,
    typeArguments: [offer.offer_type],
    arguments: [
      tx.object(offer.offer_id),
      tx.pure.u64(BigInt(result.voidLegIndex)),
      tx.pure.u8(result.voidReason),
      tx.pure.vector("u8", signature),
      tx.object(ORACLE_CONFIG_ID),
      tx.object(CLOCK_ID),
    ],
  });
  return executeAccumulatorTransaction(tx, settlementKeypair, client);
}

async function markSettled(offerId, digest) {
  await getDatabasePool().query(
    `UPDATE sports_settlement_offers
     SET status = 'settled', settlement_tx_digest = $2, settled_at = NOW(),
         last_error = NULL, last_seen_at = NOW()
     WHERE offer_id = $1 AND status <> 'settled'`,
    [offerId, digest],
  );
}

async function loadPendingOffers() {
  const result = await getDatabasePool().query(
    `SELECT * FROM sports_settlement_offers
     WHERE status IN ('pending', 'confirmed')
       AND match_start_ms::numeric <= $1
     ORDER BY match_start_ms::numeric ASC
     LIMIT $2`,
    [Date.now(), MAX_OFFERS_PER_RUN],
  );
  return result.rows;
}

async function loadPendingAccumulatorOffers() {
  const result = await getDatabasePool().query(
    `SELECT * FROM sports_settlement_accumulator_offers
     WHERE status IN ('pending', 'confirmed')
     ORDER BY match_start_ms::numeric ASC
     LIMIT $1`,
    [MAX_OFFERS_PER_RUN],
  );
  return result.rows;
}

async function markAccumulatorSettled(offerId, digest, status) {
  if (status !== "settled" && status !== "refunded") {
    throw new Error("Accumulator settlement status is invalid.");
  }
  await getDatabasePool().query(
    `UPDATE sports_settlement_accumulator_offers
     SET status = $3, settlement_tx_digest = $2, settled_at = NOW(),
         last_error = NULL, last_seen_at = NOW()
     WHERE offer_id = $1 AND status NOT IN ('settled', 'refunded')`,
    [offerId, digest, status],
  );
}

async function loadHouseBetCursor() {
  const result = await getDatabasePool().query(
    "SELECT event_cursor FROM sports_house_bet_settlement_cursor WHERE id = 1",
  );
  return result.rows[0]?.event_cursor || null;
}

async function saveHouseBetCursor(cursor) {
  await getDatabasePool().query(
    `INSERT INTO sports_house_bet_settlement_cursor (id, event_cursor, updated_at)
     VALUES (1, $1, NOW())
     ON CONFLICT (id) DO UPDATE
       SET event_cursor = EXCLUDED.event_cursor, updated_at = NOW()`,
    [cursor],
  );
}

async function persistHouseBet(bet) {
  await getDatabasePool().query(
    `INSERT INTO sports_settlement_house_bets (
       bet_id, bank_id, player, legs, asset_type, combined_odds_bps,
       stake_amount, locked_liability, match_start_ms, first_seen_at, last_seen_at
     ) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, NOW(), NOW())
     ON CONFLICT (bet_id) DO UPDATE SET
       bank_id = EXCLUDED.bank_id,
       player = EXCLUDED.player,
       legs = EXCLUDED.legs,
       asset_type = EXCLUDED.asset_type,
       combined_odds_bps = EXCLUDED.combined_odds_bps,
       stake_amount = EXCLUDED.stake_amount,
       locked_liability = EXCLUDED.locked_liability,
       match_start_ms = EXCLUDED.match_start_ms,
       last_seen_at = NOW(),
       last_error = NULL
     WHERE sports_settlement_house_bets.status NOT IN ('settled', 'voided')`,
    [
      bet.betId,
      bet.bankId,
      bet.player,
      JSON.stringify(bet.legs),
      bet.assetType,
      bet.combinedOddsBps,
      bet.stakeAmount,
      bet.lockedLiability,
      bet.matchStartMs,
    ],
  );
}

async function discoverPlacedHouseBets() {
  let cursor = await loadHouseBetCursor();
  let pages = 0;
  let discovered = 0;
  do {
    const data = await graphQl(EVENTS_QUERY, {
      first: 100,
      after: cursor,
      type: HOUSE_BET_PLACED_EVENT,
    });
    const connection = data.events;
    for (const node of connection.nodes || []) {
      const betId = normalizedId(node.contents?.json?.bet_id || "");
      if (!isSuiId(betId)) continue;
      const bet = await readHouseBet(betId);
      if (bet) {
        await persistHouseBet(bet);
        discovered += 1;
      }
    }
    cursor = connection.pageInfo?.endCursor || cursor;
    pages += 1;
    if (!connection.pageInfo?.hasNextPage) break;
  } while (pages < 5);
  if (cursor) await saveHouseBetCursor(cursor);
  return discovered;
}

async function loadPendingHouseBets() {
  const result = await getDatabasePool().query(
    `SELECT * FROM sports_settlement_house_bets
     WHERE status IN ('pending', 'confirmed')
     ORDER BY match_start_ms::numeric ASC
     LIMIT $1`,
    [MAX_OFFERS_PER_RUN],
  );
  return result.rows;
}

async function recordHouseBetObservation(bet, result) {
  return withDatabaseTransaction(async (client) => {
    const existing = await client.query(
      `SELECT confirmations, last_result_fingerprint, status
       FROM sports_settlement_house_bets
       WHERE bet_id = $1 FOR UPDATE`,
      [bet.bet_id],
    );
    if (!existing.rows[0] || ["settled", "voided"].includes(existing.rows[0].status)) {
      return existing.rows[0] || null;
    }
    const row = existing.rows[0];
    const confirmations = row.last_result_fingerprint === result.fingerprint
      ? Number(row.confirmations || 0) + 1
      : 1;
    const updated = await client.query(
      `UPDATE sports_settlement_house_bets
       SET confirmations = $2,
           last_result_fingerprint = $3,
           last_outcomes = $4::jsonb,
           last_void_leg_index = $5,
           last_void_reason = $6,
           last_seen_at = NOW(),
           status = CASE WHEN $2 >= $7 THEN 'confirmed' ELSE 'pending' END,
           last_error = NULL
       WHERE bet_id = $1
       RETURNING *`,
      [
        bet.bet_id,
        confirmations,
        result.fingerprint,
        result.outcomes ? JSON.stringify(result.outcomes) : null,
        result.kind === "void" ? result.voidLegIndex : null,
        result.kind === "void" ? result.voidReason : null,
        MIN_CONFIRMATIONS,
      ],
    );
    return updated.rows[0];
  });
}

async function saveHouseBetError(betId, message) {
  await getDatabasePool().query(
    `UPDATE sports_settlement_house_bets
     SET last_error = $2, last_seen_at = NOW()
     WHERE bet_id = $1`,
    [betId, message.slice(0, 1000)],
  );
}

async function markHouseBetSettled(betId, digest, status) {
  if (status !== "settled" && status !== "voided") {
    throw new Error("House bet settlement status is invalid.");
  }
  await getDatabasePool().query(
    `UPDATE sports_settlement_house_bets
     SET status = $3, settlement_tx_digest = $2, settled_at = NOW(),
         last_error = NULL, last_seen_at = NOW()
     WHERE bet_id = $1 AND status NOT IN ('settled', 'voided')`,
    [betId, digest, status],
  );
}

async function executeHouseBetSettlement(bet, result, oracleKeypair, settlementKeypair, client) {
  const digest = buildHouseBetSettlementDigest(bet.bet_id, result.outcomes);
  const signature = await oracleKeypair.sign(digest);
  if (!await oracleKeypair.getPublicKey().verify(digest, signature)) {
    throw new Error("Local house-bet oracle signature verification failed.");
  }
  const tx = new Transaction();
  tx.moveCall({
    target: `${PACKAGE_ID}::sports::settle_house_bet`,
    typeArguments: [bet.asset_type],
    arguments: [
      tx.object(bet.bet_id),
      tx.pure.vector("u8", result.outcomes),
      tx.pure.vector("u8", signature),
      tx.object(bet.bank_id),
      tx.object(ORACLE_CONFIG_ID),
      tx.object(REVENUE_CONFIG_ID),
      tx.object(CLOCK_ID),
    ],
  });
  return executeAccumulatorTransaction(tx, settlementKeypair, client);
}

async function executeHouseBetVoid(bet, result, oracleKeypair, settlementKeypair, client) {
  const leg = bet.legs[result.voidLegIndex];
  if (!leg) throw new Error("House bet void refers to an unknown fixture leg.");
  const digest = buildHouseBetVoidDigest(
    bet.bet_id,
    result.voidLegIndex,
    result.voidReason,
    leg.matchStartMs,
    leg.eventId,
  );
  const signature = await oracleKeypair.sign(digest);
  if (!await oracleKeypair.getPublicKey().verify(digest, signature)) {
    throw new Error("Local house-bet void signature verification failed.");
  }
  const tx = new Transaction();
  tx.moveCall({
    target: `${PACKAGE_ID}::sports::void_house_bet`,
    typeArguments: [bet.asset_type],
    arguments: [
      tx.object(bet.bet_id),
      tx.pure.u64(BigInt(result.voidLegIndex)),
      tx.pure.u8(result.voidReason),
      tx.pure.vector("u8", signature),
      tx.object(bet.bank_id),
      tx.object(ORACLE_CONFIG_ID),
      tx.object(CLOCK_ID),
    ],
  });
  return executeAccumulatorTransaction(tx, settlementKeypair, client);
}

export async function runSportsSettlementCycle() {
  if (state.running) return { skipped: true, reason: "A settlement cycle is already running." };
  state.running = true;
  state.lastRunAt = new Date().toISOString();
  try {
    const runtime = readRuntimeConfig();
    if (!runtime.enabled) return { skipped: true, reason: "Settlement worker is disabled." };
    if (!runtime.valid) throw new Error("Settlement worker configuration is incomplete.");

    const oracleKeypair = await getSigner(ORACLE_PRIVATE_KEY, "JASON_SPORTS_ORACLE_PRIVATE_KEY");
    const settlementKeypair = await getSigner(SETTLEMENT_PRIVATE_KEY, "JASON_SPORTS_SETTLEMENT_PRIVATE_KEY");
    validateSettlementSignerAddresses(
      oracleKeypair.toSuiAddress(),
      settlementKeypair.toSuiAddress(),
    );
    await verifyOnChainConfig(oracleKeypair);
    await discoverAcceptedOffers();
    const offers = await loadPendingOffers();
    const { byEventId } = await loadFinalResults(offers);
    const accumulatorReady = ACCUMULATOR_SETTLEMENT_ENABLED && ACCUMULATOR_PACKAGE_ABI_VERIFIED;
    const houseReady = HOUSE_SETTLEMENT_ENABLED && HOUSE_PACKAGE_ABI_VERIFIED;
    let accumulatorOffers = [];
    let accumulatorResults = new Map();
    if (accumulatorReady) {
      await discoverAcceptedAccumulatorOffers();
      accumulatorOffers = await loadPendingAccumulatorOffers();
      const loaded = await loadAccumulatorResults(accumulatorOffers);
      accumulatorResults = loaded.byOfferId;
    }
    let houseBets = [];
    let houseBetResults = new Map();
    if (houseReady) {
      await discoverPlacedHouseBets();
      houseBets = await loadPendingHouseBets();
      const loadedHouse = await loadAccumulatorResults(
        houseBets.map((bet) => ({ ...bet, offer_id: bet.bet_id })),
      );
      houseBetResults = loadedHouse.byOfferId;
    }
    const client = new SuiGraphQLClient({ url: GRAPHQL_URL, network: "mainnet" });
    let settled = 0;
    let accumulatorsSettled = 0;
    let accumulatorsRefunded = 0;
    let houseBetsSettled = 0;
    let houseBetsVoided = 0;
    for (const offer of offers) {
      const result = byEventId.get(offer.offer_id);
      if (!result || result.unavailable) continue;
      const observed = await recordObservation(offer, result);
      if (!observed || Number(observed.confirmations) < MIN_CONFIRMATIONS || observed.status !== "confirmed") continue;
      try {
        const digest = await executeSettlement(offer, result, oracleKeypair, settlementKeypair, client);
        await markSettled(offer.offer_id, digest);
        settled += 1;
      } catch (error) {
        await saveOfferError(offer.offer_id, error instanceof Error ? error.message : "Settlement failed.");
      }
    }
    for (const offer of accumulatorOffers) {
      const result = accumulatorResults.get(offer.offer_id);
      if (!result) continue;
      const observed = await recordAccumulatorObservation(offer, result);
      if (
        !observed
        || Number(observed.confirmations) < MIN_CONFIRMATIONS
        || observed.status !== "confirmed"
      ) {
        continue;
      }
      try {
        if (result.kind === "void") {
          const digest = await executeAccumulatorVoid(
            offer,
            result,
            oracleKeypair,
            settlementKeypair,
            client,
          );
          await markAccumulatorSettled(offer.offer_id, digest, "refunded");
          accumulatorsRefunded += 1;
        } else {
          const digest = await executeAccumulatorSettlement(
            offer,
            result,
            oracleKeypair,
            settlementKeypair,
            client,
          );
          await markAccumulatorSettled(offer.offer_id, digest, "settled");
          accumulatorsSettled += 1;
        }
      } catch (error) {
        await saveAccumulatorOfferError(
          offer.offer_id,
          error instanceof Error ? error.message : "Accumulator settlement failed.",
        );
      }
    }
    for (const bet of houseBets) {
      const result = houseBetResults.get(bet.bet_id);
      if (!result) continue;
      const observed = await recordHouseBetObservation(bet, result);
      if (
        !observed
        || Number(observed.confirmations) < MIN_CONFIRMATIONS
        || observed.status !== "confirmed"
      ) {
        continue;
      }
      try {
        if (result.kind === "void") {
          const digest = await executeHouseBetVoid(
            bet,
            result,
            oracleKeypair,
            settlementKeypair,
            client,
          );
          await markHouseBetSettled(bet.bet_id, digest, "voided");
          houseBetsVoided += 1;
        } else {
          const digest = await executeHouseBetSettlement(
            bet,
            result,
            oracleKeypair,
            settlementKeypair,
            client,
          );
          await markHouseBetSettled(bet.bet_id, digest, "settled");
          houseBetsSettled += 1;
        }
      } catch (error) {
        await saveHouseBetError(
          bet.bet_id,
          error instanceof Error ? error.message : "House bet settlement failed.",
        );
      }
    }
    state.lastSuccessAt = new Date().toISOString();
    state.lastError = null;
    state.lastSettled = settled + accumulatorsSettled + accumulatorsRefunded + houseBetsSettled + houseBetsVoided;
    state.totalSettled += state.lastSettled;
    state.lastResult = {
      offersChecked: offers.length,
      settled,
      accumulatorsChecked: accumulatorOffers.length,
      accumulatorsSettled,
      accumulatorsRefunded,
      houseBetsChecked: houseBets.length,
      houseBetsSettled,
      houseBetsVoided,
    };
    return state.lastResult;
  } catch (error) {
    state.lastError = error instanceof Error ? error.message : "Settlement cycle failed.";
    state.lastResult = { error: state.lastError };
    console.error("Sports settlement cycle failed:", state.lastError);
    return state.lastResult;
  } finally {
    state.running = false;
  }
}

export function getSportsSettlementStatus() {
  const runtime = readRuntimeConfig();
  const lastSuccessMs = state.lastSuccessAt ? Date.parse(state.lastSuccessAt) : NaN;
  const recentSuccess = Number.isFinite(lastSuccessMs)
    && Date.now() >= lastSuccessMs
    && Date.now() - lastSuccessMs <= SETTLEMENT_INTERVAL_MS * 2;
  const ready = SETTLEMENT_ENABLED && runtime.valid && recentSuccess && !state.lastError;
  const accumulatorReady =
    ready && ACCUMULATOR_SETTLEMENT_ENABLED && ACCUMULATOR_PACKAGE_ABI_VERIFIED;
  const houseReady =
    ready && HOUSE_SETTLEMENT_ENABLED && HOUSE_PACKAGE_ABI_VERIFIED;
  return {
    enabled: SETTLEMENT_ENABLED,
    ready,
    accumulatorReady,
    accumulatorReadinessReason: !ACCUMULATOR_SETTLEMENT_ENABLED
      ? "accumulator_worker_disabled"
      : !ACCUMULATOR_PACKAGE_ABI_VERIFIED
        ? "accumulator_package_abi_unverified"
        : !ready
          ? "sports_settlement_not_ready"
          : "ready",
    houseReady,
    houseReadinessReason: !HOUSE_SETTLEMENT_ENABLED
      ? "house_worker_disabled"
      : !HOUSE_PACKAGE_ABI_VERIFIED
        ? "house_package_abi_unverified"
        : !ready
          ? "sports_settlement_not_ready"
          : "ready",
    readinessReason: ready
      ? "ready"
      : !SETTLEMENT_ENABLED
        ? "disabled"
        : !runtime.valid
          ? "configuration_incomplete"
          : state.lastError
            ? "cycle_failed"
            : state.lastSuccessAt
              ? "stale"
              : "not_verified",
    intervalMs: SETTLEMENT_INTERVAL_MS,
    minimumConfirmations: MIN_CONFIRMATIONS,
    lastRunAt: state.lastRunAt,
    lastSuccessAt: state.lastSuccessAt,
    lastError: state.lastError,
    lastSettled: state.lastSettled,
    totalSettled: state.totalSettled,
    lastResult: state.lastResult,
  };
}

export async function startSportsSettlementWorker() {
  await ensureDatabaseSchema();
  if (state.timer) return;
  if (!SETTLEMENT_ENABLED) {
    console.log("Sports settlement worker disabled; set JASON_SPORTS_SETTLEMENT_ENABLED=true to enable it.");
    return;
  }
  await runSportsSettlementCycle();
  state.timer = setInterval(() => {
    void runSportsSettlementCycle();
  }, SETTLEMENT_INTERVAL_MS);
  state.timer.unref?.();
  console.log(`Sports settlement worker scheduled every ${Math.round(SETTLEMENT_INTERVAL_MS / 60000)} minutes.`);
}

export { buildSettlementDigest, parseFinalEvent };