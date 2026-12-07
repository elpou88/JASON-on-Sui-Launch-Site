import pg from "pg";

const { Pool } = pg;
let pool;
let schemaReady;

function getConnectionString() {
  const value = process.env.DATABASE_URL || process.env.RAILWAY_DATABASE_URL;
  if (!value) {
    throw new Error("DATABASE_URL is required to persist app data.");
  }
  return value;
}

export function getDatabasePool() {
  if (!pool) {
    pool = new Pool({
      connectionString: getConnectionString(),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return pool;
}

export async function ensureDatabaseSchema() {
  if (!schemaReady) {
    schemaReady = getDatabasePool().query(`
      CREATE TABLE IF NOT EXISTS manual_news (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        date TEXT NOT NULL,
        title TEXT NOT NULL,
        excerpt TEXT NOT NULL,
        detail TEXT NOT NULL,
        source TEXT NOT NULL,
        source_url TEXT NOT NULL,
        image_url TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL,
        engagement INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS crews (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        points INTEGER NOT NULL DEFAULT 100,
        proof_count INTEGER NOT NULL DEFAULT 0,
        joined_at TIMESTAMPTZ NOT NULL,
        last_active_at TIMESTAMPTZ NOT NULL,
        proof_keys JSONB NOT NULL DEFAULT '[]'::jsonb
      );

      CREATE TABLE IF NOT EXISTS scam_cases (
        id TEXT PRIMARY KEY,
        crew_id TEXT,
        crew_name TEXT,
        address TEXT NOT NULL,
        target_address TEXT,
        target_kind TEXT,
        target_type TEXT,
        creator_address TEXT,
        creator_source TEXT,
        previous_transaction TEXT,
        signals JSONB NOT NULL DEFAULT '[]'::jsonb,
        balance_count INTEGER NOT NULL DEFAULT 0,
        outgoing_count INTEGER NOT NULL DEFAULT 0,
        affected_count INTEGER NOT NULL DEFAULT 0,
        first_seen_at TIMESTAMPTZ NOT NULL,
        last_seen_at TIMESTAMPTZ NOT NULL,
        scan_count INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS casino_rounds (
        digest TEXT PRIMARY KEY,
        player_address TEXT NOT NULL,
        network TEXT NOT NULL,
        package_id TEXT NOT NULL,
        game TEXT NOT NULL,
        asset TEXT NOT NULL,
        outcome INTEGER NOT NULL,
        stake NUMERIC(40, 0) NOT NULL,
        payout NUMERIC(40, 0) NOT NULL DEFAULT 0,
        won BOOLEAN NOT NULL DEFAULT FALSE,
        chain_round NUMERIC(40, 0),
        created_at TIMESTAMPTZ NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sports_settlement_cursor (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        event_cursor TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS sports_settlement_offers (
        offer_id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL,
        event_name TEXT NOT NULL,
        home_team TEXT NOT NULL,
        away_team TEXT NOT NULL,
        league_name TEXT NOT NULL,
        sport_name TEXT NOT NULL,
        market_type TEXT NOT NULL,
        prediction INTEGER NOT NULL,
        odds_bps NUMERIC(20, 0) NOT NULL,
        match_start_ms NUMERIC(20, 0) NOT NULL,
        offer_type TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        confirmations INTEGER NOT NULL DEFAULT 0,
        last_outcome INTEGER,
        last_home_score TEXT,
        last_away_score TEXT,
        last_result_status TEXT,
        first_seen_at TIMESTAMPTZ NOT NULL,
        last_seen_at TIMESTAMPTZ NOT NULL,
        settlement_tx_digest TEXT,
        settled_at TIMESTAMPTZ,
        last_error TEXT
      );

      CREATE TABLE IF NOT EXISTS sports_accumulator_settlement_cursor (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        event_cursor TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS sports_settlement_accumulator_offers (
        offer_id TEXT PRIMARY KEY,
        legs JSONB NOT NULL,
        offer_type TEXT NOT NULL,
        combined_odds_bps NUMERIC(20, 0) NOT NULL,
        maker_stake NUMERIC(40, 0) NOT NULL,
        taker_stake_required NUMERIC(40, 0) NOT NULL,
        match_start_ms NUMERIC(20, 0) NOT NULL,
        expires_at_ms NUMERIC(20, 0) NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        confirmations INTEGER NOT NULL DEFAULT 0,
        last_result_fingerprint TEXT,
        last_outcomes JSONB,
        last_void_leg_index INTEGER,
        last_void_reason SMALLINT,
        first_seen_at TIMESTAMPTZ NOT NULL,
        last_seen_at TIMESTAMPTZ NOT NULL,
        settlement_tx_digest TEXT,
        settled_at TIMESTAMPTZ,
        last_error TEXT
      );

      CREATE TABLE IF NOT EXISTS sports_house_bet_settlement_cursor (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        event_cursor TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS sports_settlement_house_bets (
        bet_id TEXT PRIMARY KEY,
        bank_id TEXT NOT NULL,
        player TEXT NOT NULL,
        legs JSONB NOT NULL,
        asset_type TEXT NOT NULL,
        combined_odds_bps NUMERIC(20, 0) NOT NULL,
        stake_amount NUMERIC(40, 0) NOT NULL,
        locked_liability NUMERIC(40, 0) NOT NULL,
        match_start_ms NUMERIC(20, 0) NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        confirmations INTEGER NOT NULL DEFAULT 0,
        last_result_fingerprint TEXT,
        last_outcomes JSONB,
        last_void_leg_index INTEGER,
        last_void_reason SMALLINT,
        first_seen_at TIMESTAMPTZ NOT NULL,
        last_seen_at TIMESTAMPTZ NOT NULL,
        settlement_tx_digest TEXT,
        settled_at TIMESTAMPTZ,
        last_error TEXT
      );

      CREATE TABLE IF NOT EXISTS live_chat_messages (
        id BIGSERIAL PRIMARY KEY,
        network TEXT NOT NULL,
        asset TEXT NOT NULL,
        wallet_address TEXT,
        display_name TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS scam_cases_crew_id_idx ON scam_cases (crew_id);
      CREATE INDEX IF NOT EXISTS scam_cases_last_seen_at_idx ON scam_cases (last_seen_at DESC);
      CREATE INDEX IF NOT EXISTS manual_news_created_at_idx ON manual_news (created_at DESC);
      CREATE INDEX IF NOT EXISTS casino_rounds_leaderboard_idx
        ON casino_rounds (network, asset, player_address, payout DESC);
      CREATE INDEX IF NOT EXISTS live_chat_messages_scope_idx
        ON live_chat_messages (network, asset, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS sports_settlement_offers_pending_idx
        ON sports_settlement_offers (status, match_start_ms);
      CREATE INDEX IF NOT EXISTS sports_settlement_accumulators_pending_idx
        ON sports_settlement_accumulator_offers (status, match_start_ms);
      CREATE INDEX IF NOT EXISTS sports_settlement_house_bets_pending_idx
        ON sports_settlement_house_bets (status, match_start_ms);
    `).then(() => undefined).catch((error) => {
      schemaReady = undefined;
      throw error;
    });
  }
  return schemaReady;
}

export async function withDatabaseTransaction(callback) {
  await ensureDatabaseSchema();
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export function dateValue(value, fallback = new Date()) {
  const parsed = value ? new Date(value) : fallback;
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export function isoValue(value) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}