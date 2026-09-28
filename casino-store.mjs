import { ensureDatabaseSchema, getDatabasePool } from "./db-store.mjs";

const networkPattern = /^(mainnet|testnet|devnet)$/;
const addressPattern = /^0x[0-9a-f]{1,64}$/i;
const amountPattern = /^\d{1,40}$/;
const digestPattern = /^[A-Za-z0-9+/=_-]{16,120}$/;
// Keep this registry aligned with the published casino Move contract's
// GAME_* constants (0 through 13). Poker is a separate shared-table preview
// and must not be written to the single-round ledger.
const gameIds = new Set([
  "jackpot",
  "wheel",
  "dice",
  "blackjack",
  "plinko",
  "coinflip",
  "rps",
  "limbo",
  "mines",
  "keno",
  "hilo",
  "range",
  "tower",
  "baccarat",
]);
const assets = new Set(["SUI", "JASON"]);
const displayNamePattern = /^[A-Za-z0-9 _.-]{2,24}$/;

class CasinoValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "CasinoValidationError";
  }
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  response.end(body);
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 100_000) {
        reject(new Error("Request body is too large."));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Request body must be valid JSON."));
      }
    });
    request.on("error", reject);
  });
}

function normalizeRound(payload) {
  try {
    const round = {
      digest: typeof payload.digest === "string" ? payload.digest.trim() : "",
      playerAddress: typeof payload.playerAddress === "string" ? payload.playerAddress.trim().toLowerCase() : "",
      network: typeof payload.network === "string" ? payload.network.trim().toLowerCase() : "",
      packageId: typeof payload.packageId === "string" ? payload.packageId.trim().toLowerCase() : "",
      game: typeof payload.game === "string" ? payload.game.trim().toLowerCase() : "",
      asset: typeof payload.asset === "string" ? payload.asset.trim().toUpperCase() : "",
      outcome: Number.isInteger(payload.outcome) ? payload.outcome : Number(payload.outcome),
      stake: typeof payload.stake === "string" ? payload.stake.trim() : String(payload.stake ?? ""),
      payout: typeof payload.payout === "string" ? payload.payout.trim() : String(payload.payout ?? ""),
      won: payload.won === true,
      round: typeof payload.round === "string" ? payload.round.trim() : String(payload.round ?? ""),
    };

    if (!digestPattern.test(round.digest)) throw new Error("A valid transaction digest is required.");
    if (!addressPattern.test(round.playerAddress)) throw new Error("A valid public Sui address is required.");
    if (!networkPattern.test(round.network)) throw new Error("The casino network is invalid.");
    if (!addressPattern.test(round.packageId)) throw new Error("A valid casino package ID is required.");
    if (!gameIds.has(round.game)) throw new Error("The casino game is invalid.");
    if (!assets.has(round.asset)) throw new Error("The wager asset is invalid.");
    if (!Number.isInteger(round.outcome) || round.outcome < 0 || round.outcome > 99_999) throw new Error("The casino outcome is invalid.");
    if (!amountPattern.test(round.stake) || !amountPattern.test(round.payout)) throw new Error("Stake and payout must be non-negative integer amounts.");
    if (!round.stake || BigInt(round.stake) <= 0n) throw new Error("The stake must be greater than zero.");
    if (BigInt(round.payout) > 0n && !round.won) throw new Error("A payout can only be recorded for a winning round.");
    if (round.won && BigInt(round.payout) <= 0n) throw new Error("A winning round must include a positive payout.");
    if (round.round && !/^\d{1,40}$/.test(round.round)) throw new Error("The casino round number is invalid.");
    return round;
  } catch (error) {
    throw new CasinoValidationError(error instanceof Error ? error.message : "The casino round is invalid.");
  }
}

function normalizeRoundHistoryQuery(value) {
  const playerAddress = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!addressPattern.test(playerAddress)) throw new CasinoValidationError("A valid public Sui address is required.");
  return playerAddress;
}

function normalizeChatScope(payload) {
  const network = typeof payload.network === "string" ? payload.network.trim().toLowerCase() : "";
  const asset = typeof payload.asset === "string" ? payload.asset.trim().toUpperCase() : "";
  if (!networkPattern.test(network)) throw new Error("The chat network is invalid.");
  if (!assets.has(asset)) throw new Error("The chat asset is invalid.");
  return { network, asset };
}

function normalizeChatMessage(payload) {
  const { network, asset } = normalizeChatScope(payload);
  const message = typeof payload.message === "string" ? payload.message.trim() : "";
  const displayName = typeof payload.displayName === "string" ? payload.displayName.trim() : "";
  const walletAddress = typeof payload.walletAddress === "string" ? payload.walletAddress.trim().toLowerCase() : "";
  if (!message || message.length > 280) throw new Error("Chat messages must be between 1 and 280 characters.");
  if (!displayNamePattern.test(displayName)) throw new Error("Use a callsign between 2 and 24 letters or numbers.");
  if (walletAddress && !addressPattern.test(walletAddress)) throw new Error("The wallet address is invalid.");
  return { network, asset, message, displayName, walletAddress: walletAddress || null };
}

async function loadLiveChat({ network, asset, limit = 60 } = {}) {
  const scope = normalizeChatScope({ network, asset });
  await ensureDatabaseSchema();
  const result = await getDatabasePool().query(
    `SELECT id, network, asset, wallet_address, display_name, message, created_at
       FROM live_chat_messages
      WHERE network = $1 AND asset = $2
      ORDER BY created_at DESC, id DESC
      LIMIT $3`,
    [scope.network, scope.asset, Math.min(Math.max(Number(limit) || 60, 1), 100)],
  );
  return {
    network: scope.network,
    asset: scope.asset,
    messages: result.rows.reverse().map((row) => ({
      id: String(row.id),
      walletAddress: row.wallet_address || null,
      displayName: row.display_name,
      message: row.message,
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
    })),
  };
}

async function postLiveChatMessage(payload) {
  const message = normalizeChatMessage(payload);
  await ensureDatabaseSchema();
  const result = await getDatabasePool().query(
    `INSERT INTO live_chat_messages
      (network, asset, wallet_address, display_name, message)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, network, asset, wallet_address, display_name, message, created_at`,
    [message.network, message.asset, message.walletAddress, message.displayName, message.message],
  );
  const row = result.rows[0];
  return {
    message: {
      id: String(row.id),
      walletAddress: row.wallet_address || null,
      displayName: row.display_name,
      message: row.message,
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
    },
  };
}

export async function recordCasinoRound(payload) {
  const round = normalizeRound(payload);
  await ensureDatabaseSchema();
  const result = await getDatabasePool().query(
    `INSERT INTO casino_rounds
      (digest, player_address, network, package_id, game, asset, outcome, stake, payout, won, chain_round, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::numeric, $9::numeric, $10, NULLIF($11, '')::numeric, NOW())
     ON CONFLICT (digest) DO NOTHING
     RETURNING digest`,
    [
      round.digest,
      round.playerAddress,
      round.network,
      round.packageId,
      round.game,
      round.asset,
      round.outcome,
      round.stake,
      round.payout,
      round.won,
      round.round,
    ],
  );
  return { recorded: result.rowCount > 0, digest: round.digest };
}

export async function loadCasinoLeaderboard({ network, asset, limit = 50 } = {}) {
  const normalizedNetwork = typeof network === "string" && networkPattern.test(network) ? network : "testnet";
  const normalizedAsset = typeof asset === "string" && assets.has(asset.toUpperCase()) ? asset.toUpperCase() : "SUI";
  await ensureDatabaseSchema();
  const result = await getDatabasePool().query(
    `SELECT
       player_address,
       COUNT(*)::int AS games_played,
       COUNT(*) FILTER (WHERE won)::int AS wins,
       COALESCE(SUM(stake), 0)::text AS total_staked,
       COALESCE(SUM(payout), 0)::text AS total_payout,
       COALESCE(MAX(payout), 0)::text AS best_payout,
       MAX(created_at) AS last_played_at
     FROM casino_rounds
     WHERE network = $1 AND asset = $2
     GROUP BY player_address
     ORDER BY COALESCE(SUM(payout), 0) DESC, COUNT(*) FILTER (WHERE won) DESC, COUNT(*) ASC, MAX(created_at) DESC
     LIMIT $3`,
    [normalizedNetwork, normalizedAsset, Math.min(Math.max(Number(limit) || 50, 1), 100)],
  );
  return {
    network: normalizedNetwork,
    asset: normalizedAsset,
    entries: result.rows.map((row, index) => ({
      rank: index + 1,
      playerAddress: row.player_address,
      gamesPlayed: Number(row.games_played),
      wins: Number(row.wins),
      winRate: row.games_played ? Math.round((Number(row.wins) / Number(row.games_played)) * 100) : 0,
      totalStaked: String(row.total_staked),
      totalPayout: String(row.total_payout),
      bestPayout: String(row.best_payout),
      lastPlayedAt: row.last_played_at instanceof Date ? row.last_played_at.toISOString() : row.last_played_at,
    })),
  };
}

export async function loadCasinoRounds({ network, asset, playerAddress, limit = 50 } = {}) {
  const normalizedNetwork = typeof network === "string" && networkPattern.test(network) ? network : "testnet";
  const normalizedAsset = typeof asset === "string" && assets.has(asset.toUpperCase()) ? asset.toUpperCase() : "SUI";
  const normalizedPlayerAddress = normalizeRoundHistoryQuery(playerAddress);
  await ensureDatabaseSchema();
  const result = await getDatabasePool().query(
    `SELECT
       digest,
       player_address,
       network,
       package_id,
       game,
       asset,
       outcome,
       stake::text,
       payout::text,
       won,
       chain_round::text,
       (payout - stake)::text AS net,
       (stake * 250 / 10000)::text AS fee,
       created_at
     FROM casino_rounds
     WHERE network = $1 AND asset = $2 AND player_address = $3
     ORDER BY created_at DESC
     LIMIT $4`,
    [normalizedNetwork, normalizedAsset, normalizedPlayerAddress, Math.min(Math.max(Number(limit) || 50, 1), 100)],
  );
  return {
    network: normalizedNetwork,
    asset: normalizedAsset,
    playerAddress: normalizedPlayerAddress,
    entries: result.rows.map((row) => ({
      digest: row.digest,
      playerAddress: row.player_address,
      network: row.network,
      packageId: row.package_id,
      game: row.game,
      asset: row.asset,
      outcome: Number(row.outcome),
      stake: String(row.stake),
      payout: String(row.payout),
      net: String(row.net),
      fee: String(row.fee),
      won: Boolean(row.won),
      chainRound: row.chain_round === null ? null : String(row.chain_round),
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    })),
  };
}

export async function handleCasinoApi(request, response, requestPath) {
  if (requestPath === "/api/casino/chat") {
    try {
      if (request.method === "GET") {
        const url = new URL(request.url || requestPath, "http://localhost");
        sendJson(response, 200, await loadLiveChat({
          network: url.searchParams.get("network") || "testnet",
          asset: url.searchParams.get("asset") || "SUI",
          limit: url.searchParams.get("limit") || 60,
        }));
        return true;
      }
      if (request.method === "POST") {
        sendJson(response, 201, await postLiveChatMessage(await readJson(request)));
        return true;
      }
      response.writeHead(405, { Allow: "GET, POST" });
      response.end("Method Not Allowed");
      return true;
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : "The live chat is unavailable." });
      return true;
    }
  }

  if (requestPath === "/api/casino/leaderboard") {
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      response.end("Method Not Allowed");
      return true;
    }
    try {
      const url = new URL(request.url || requestPath, "http://localhost");
      const payload = await loadCasinoLeaderboard({
        network: url.searchParams.get("network") || "testnet",
        asset: url.searchParams.get("asset") || "SUI",
        limit: url.searchParams.get("limit") || 50,
      });
      sendJson(response, 200, payload);
    } catch (error) {
      console.error("Casino leaderboard request failed", error);
      sendJson(response, 500, { error: "The casino leaderboard is unavailable." });
    }
    return true;
  }

  if (requestPath === "/api/casino/rounds") {
    if (request.method === "GET") {
      try {
        const url = new URL(request.url || requestPath, "http://localhost");
        const payload = await loadCasinoRounds({
          network: url.searchParams.get("network") || "testnet",
          asset: url.searchParams.get("asset") || "SUI",
          playerAddress: url.searchParams.get("playerAddress") || "",
          limit: url.searchParams.get("limit") || 50,
        });
        sendJson(response, 200, payload);
      } catch (error) {
        sendJson(response, error instanceof CasinoValidationError ? 400 : 500, {
          error: error instanceof CasinoValidationError ? error.message : "The casino round history is unavailable.",
        });
      }
      return true;
    }
    if (request.method !== "POST") {
      response.writeHead(405, { Allow: "GET, POST" });
      response.end("Method Not Allowed");
      return true;
    }
    try {
      const payload = await readJson(request);
      sendJson(response, 201, await recordCasinoRound(payload));
    } catch (error) {
      if (!(error instanceof CasinoValidationError)) {
        console.error("Casino round request failed", error);
      }
      sendJson(response, error instanceof CasinoValidationError ? 400 : 500, {
        error: error instanceof CasinoValidationError ? error.message : "The casino ledger is unavailable.",
      });
    }
    return true;
  }

  return false;
}