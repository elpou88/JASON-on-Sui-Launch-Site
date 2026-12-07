import { ensureDatabaseSchema, getDatabasePool } from "./db-store.mjs";
import { loadVerifiedCasinoLeaderboard, loadVerifiedCasinoRounds } from "./casino-chain-ledger.mjs";

const networkPattern = /^(mainnet|testnet|devnet)$/;
const addressPattern = /^0x[0-9a-f]{1,64}$/i;
const assets = new Set(["SUI", "JASON"]);
const displayNamePattern = /^[A-Za-z0-9 _.-]{2,24}$/;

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

export async function loadCasinoLeaderboard({ network, asset, limit = 50 } = {}) {
  return loadVerifiedCasinoLeaderboard({ network, asset, limit });
}

export async function loadCasinoRounds({ network, asset, playerAddress, limit = 50 } = {}) {
  return loadVerifiedCasinoRounds({ network, asset, playerAddress, limit });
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
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      response.end("Method Not Allowed");
      return true;
    }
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
      console.error("Verified casino history request failed", error);
      sendJson(response, Number(error?.statusCode) || 502, { error: "The verified casino history is unavailable." });
    }
    return true;
  }

  return false;
}