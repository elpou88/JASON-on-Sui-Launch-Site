const GRAPHQL_URLS = {
  mainnet: "https://graphql.mainnet.sui.io/graphql",
  testnet: "https://graphql.testnet.sui.io/graphql",
  devnet: "https://graphql.devnet.sui.io/graphql",
};

const MAINNET_PACKAGE = "0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f";
const MAINNET_EVENT_ORIGINS = [
  "0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0",
  "0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde",
  MAINNET_PACKAGE,
];
const TESTNET_PACKAGE = "0x42f765f59674d01bfccf6b8b4b752e3dc6d87ae5de6535b527b2cf11ece8b115";
const EVENT_ORIGINS = {
  mainnet: MAINNET_EVENT_ORIGINS,
  testnet: [TESTNET_PACKAGE],
};
const NETWORK_PACKAGES = {
  mainnet: MAINNET_PACKAGE,
  testnet: TESTNET_PACKAGE,
};
const CACHE_TTL_MS = 15_000;
const EVENTS_PER_ORIGIN = 50;
const MAX_SETTLEMENTS = 100;
const cache = new Map();
const inflight = new Map();

const MODULE_EVENTS_QUERY = `
  query CasinoVerifiedEvents($module: String!) {
    events(last: 50, filter: { module: $module }) {
      nodes {
        contents { type { repr } json }
        timestamp
        transaction {
          digest
          kind {
            ... on ProgrammableTransaction {
              commands(first: 50) {
                nodes {
                  ... on MoveCallCommand {
                    function { fullyQualifiedName }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

const SUI_FUNCTIONS = new Set([
  "play",
  "play_with_revenue",
  "play_sui_round_claimable",
  "reveal_sui_round",
  "reveal_sui_round_safe",
  "open_blackjack",
  "hit_blackjack",
  "stand_blackjack",
  "forfeit_blackjack",
]);
const JASON_FUNCTIONS = new Set([
  "play_jason_with_revenue",
  "play_jason_round_claimable",
  "reveal_jason_round",
  "reveal_jason_round_safe",
  "open_jason_blackjack",
  "hit_jason_blackjack",
  "stand_jason_blackjack",
  "forfeit_jason_blackjack",
  "hit_jason_blackjack_table",
  "stand_jason_blackjack_table",
  "forfeit_jason_blackjack_table",
  "timeout_jason_blackjack_table",
  "hit_jason_blackjack_table_v2",
  "stand_jason_blackjack_table_v2",
  "forfeit_jason_blackjack_table_v2",
  "timeout_jason_blackjack_table_v2",
]);

const GAME_NAMES = [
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
  "crash",
  "sicbo",
  "craps",
  "casinoWar",
  "dragonTiger",
  "bingo",
  "darts",
  "threeDoors",
  "teddyPicker",
  "duckRace",
];

export class CasinoChainReadError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = "CasinoChainReadError";
    this.statusCode = statusCode;
  }
}

function normalizeId(value) {
  const raw = String(value ?? "").trim().toLowerCase().replace(/^0x/, "");
  return /^[0-9a-f]{1,64}$/.test(raw) ? `0x${raw.padStart(64, "0")}` : "";
}

function normalizeAddress(value) {
  const id = normalizeId(value);
  return id || "";
}

function networkConfig(network) {
  if (!Object.hasOwn(GRAPHQL_URLS, network) || !Object.hasOwn(NETWORK_PACKAGES, network)) {
    throw new CasinoChainReadError("On-chain casino history is not configured for this network.", 400);
  }
  const packageId = normalizeId(NETWORK_PACKAGES[network]);
  const eventOrigins = EVENT_ORIGINS[network].map(normalizeId).filter(Boolean);
  if (!packageId || !eventOrigins.length) {
    throw new CasinoChainReadError("The verified casino package is not configured.", 503);
  }
  return { url: GRAPHQL_URLS[network], packageId, eventOrigins };
}

function normalizeAsset(asset) {
  const value = String(asset ?? "SUI").trim().toUpperCase();
  if (value !== "SUI" && value !== "JASON") {
    throw new CasinoChainReadError("The casino asset is invalid.", 400);
  }
  return value;
}

function normalizePlayer(value) {
  const address = normalizeAddress(value);
  if (!address) throw new CasinoChainReadError("A valid public Sui address is required.", 400);
  return address;
}

function boundedLimit(value, fallback = 100) {
  const parsed = Number(value);
  return Number.isInteger(parsed) ? Math.min(Math.max(parsed, 1), 100) : fallback;
}

function scalar(value) {
  if (value && typeof value === "object" && "bytes" in value) {
    return String(value.bytes);
  }
  return String(value ?? "");
}

function validAmount(value) {
  const amount = scalar(value);
  return /^\d{1,40}$/.test(amount) ? amount : null;
}

function moveCallTarget(command) {
  const name = command?.function?.fullyQualifiedName;
  if (typeof name !== "string") return null;
  const [packageId, module, functionName] = name.split("::");
  if (!packageId || module !== "jason_casino" || !functionName) return null;
  return { packageId: normalizeId(packageId), module, functionName };
}

function assetForFunction(functionName) {
  if (SUI_FUNCTIONS.has(functionName)) return "SUI";
  if (JASON_FUNCTIONS.has(functionName)) return "JASON";
  return null;
}

function authorizedSettlementCalls(transaction, activePackageId) {
  const commands = transaction?.kind?.commands?.nodes;
  if (!Array.isArray(commands)) return [];
  return commands.flatMap((command) => {
    const target = moveCallTarget(command);
    if (!target || target.packageId !== activePackageId) return [];
    const asset = assetForFunction(target.functionName);
    return asset ? [{ functionName: target.functionName, asset }] : [];
  });
}

function eventOrigin(eventType, allowedOrigins) {
  const match = /^([^:]+)::jason_casino::([A-Za-z0-9_]+)$/.exec(String(eventType ?? ""));
  if (!match) return null;
  const packageId = normalizeId(match[1]);
  if (!allowedOrigins.includes(packageId)) return null;
  return { packageId, name: match[2] };
}

function settlementFromEvent(event, activePackageId, allowedOrigins) {
  const origin = eventOrigin(event?.contents?.type?.repr, allowedOrigins);
  const data = event?.contents?.json;
  const digest = String(event?.transaction?.digest ?? "");
  if (!origin || !data || typeof data !== "object" || !digest) return null;
  if (!["PlayEvent", "RoundRevealedEvent", "BlackjackSettledEvent"].includes(origin.name)) return null;

  const calls = authorizedSettlementCalls(event.transaction, activePackageId);
  const assets = [...new Set(calls.map((call) => call.asset))];
  if (assets.length !== 1) return null;
  const asset = assets[0];

  const playerAddress = normalizeAddress(data.player);
  const round = validAmount(data.round);
  const stake = validAmount(data.stake);
  const payout = validAmount(data.payout ?? 0);
  if (!playerAddress || !round || stake === null || payout === null || BigInt(stake) <= 0n) return null;

  let game;
  let outcome;
  let won;
  let fee = validAmount(data.fee) ?? "0";
  if (origin.name === "BlackjackSettledEvent") {
    game = "blackjack";
    const playerTotal = Number(scalar(data.player_total));
    const dealerTotal = Number(scalar(data.dealer_total));
    const result = Number(scalar(data.result));
    if (![playerTotal, dealerTotal, result].every(Number.isInteger)) return null;
    outcome = playerTotal * 100 + dealerTotal;
    won = result === 1 || result === 3;
  } else {
    const gameIndex = Number(scalar(data.game));
    const parsedOutcome = Number(scalar(data.outcome));
    if (!Number.isInteger(gameIndex) || !GAME_NAMES[gameIndex] || !Number.isInteger(parsedOutcome)) return null;
    game = GAME_NAMES[gameIndex];
    outcome = parsedOutcome;
    won = data.won === true || data.won === "true";
  }

  if (BigInt(payout) > 0n && !won) return null;
  if (won && BigInt(payout) <= 0n) return null;

  return {
    digest,
    playerAddress,
    network: "",
    packageId: activePackageId,
    game,
    asset,
    outcome,
    stake,
    payout,
    won,
    round,
    fee,
    createdAt: typeof event.timestamp === "string" ? event.timestamp : null,
    eventName: origin.name,
  };
}

async function queryModuleEvents({ url, module, fetchImpl }) {
  let response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: MODULE_EVENTS_QUERY, variables: { module } }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    throw new CasinoChainReadError(error instanceof Error ? error.message : "Sui GraphQL is unavailable.");
  }
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new CasinoChainReadError("Sui GraphQL returned an unreadable response.");
  }
  if (!response.ok || payload?.errors?.length || !Array.isArray(payload?.data?.events?.nodes)) {
    throw new CasinoChainReadError(
      payload?.errors?.map((error) => error.message).filter(Boolean).join("; ")
        || `Sui GraphQL returned ${response.status}.`,
    );
  }
  return payload.data.events.nodes;
}

async function readSettlements(network, fetchImpl) {
  const config = networkConfig(network);
  const rawEventsByOrigin = await Promise.all(config.eventOrigins.map((origin) =>
    queryModuleEvents({
      url: config.url,
      module: `${origin}::jason_casino`,
      fetchImpl,
    }),
  ));

  const events = rawEventsByOrigin.flat();
  const feeByRound = new Map();
  for (const event of events) {
    const origin = eventOrigin(event?.contents?.type?.repr, config.eventOrigins);
    const data = event?.contents?.json;
    if (!origin || origin.name !== "RevenueEvent" || !data || typeof data !== "object") continue;
    const calls = authorizedSettlementCalls(event.transaction, config.packageId);
    if (!calls.length) continue;
    const player = normalizeAddress(data.player);
    const round = validAmount(data.round);
    const fee = validAmount(data.fee);
    const digest = String(event?.transaction?.digest ?? "");
    if (player && round && fee !== null && digest) {
      feeByRound.set(`${digest}:${round}:${player}`, fee);
    }
  }

  const settlements = new Map();
  for (const event of events) {
    const row = settlementFromEvent(event, config.packageId, config.eventOrigins);
    if (!row) continue;
    row.network = network;
    if (row.fee === "0") {
      row.fee = feeByRound.get(`${row.digest}:${row.round}:${row.playerAddress}`) ?? "0";
    }
    const key = `${row.digest}:${row.round}:${row.playerAddress}`;
    const existing = settlements.get(key);
    const priority = (eventName) => eventName === "RoundRevealedEvent" ? 3
      : eventName === "BlackjackSettledEvent" ? 3
        : eventName === "PlayEvent" ? 1 : 0;
    if (!existing || priority(row.eventName) > priority(existing.eventName)) {
      settlements.set(key, row);
    }
  }

  return [...settlements.values()]
    .sort((left, right) => Date.parse(right.createdAt || "") - Date.parse(left.createdAt || ""))
    .slice(0, MAX_SETTLEMENTS);
}

export async function loadRecentCasinoSettlements({
  network,
  fetchImpl = globalThis.fetch,
  useCache = true,
} = {}) {
  networkConfig(network);
  if (typeof fetchImpl !== "function") throw new CasinoChainReadError("Sui GraphQL is unavailable.");
  const cached = cache.get(network);
  if (useCache && cached && cached.expiresAt > Date.now()) return cached.settlements;
  if (useCache && inflight.has(network)) return inflight.get(network);

  const request = readSettlements(network, fetchImpl);
  if (useCache) inflight.set(network, request);
  try {
    const settlements = await request;
    if (useCache) cache.set(network, { settlements, expiresAt: Date.now() + CACHE_TTL_MS });
    return settlements;
  } finally {
    if (useCache) inflight.delete(network);
  }
}

export async function loadVerifiedCasinoLeaderboard({ network, asset = "SUI", limit = 100, fetchImpl, useCache } = {}) {
  const normalizedAsset = normalizeAsset(asset);
  const normalizedLimit = boundedLimit(limit);
  const settlements = await loadRecentCasinoSettlements({ network, fetchImpl, useCache });
  const players = new Map();

  for (const round of settlements) {
    if (round.asset !== normalizedAsset) continue;
    const current = players.get(round.playerAddress) || {
      playerAddress: round.playerAddress,
      gamesPlayed: 0,
      wins: 0,
      totalStaked: 0n,
      totalPayout: 0n,
      bestPayout: 0n,
      lastPlayedAt: round.createdAt,
    };
    current.gamesPlayed += 1;
    if (round.won) current.wins += 1;
    current.totalStaked += BigInt(round.stake);
    current.totalPayout += BigInt(round.payout);
    if (BigInt(round.payout) > current.bestPayout) current.bestPayout = BigInt(round.payout);
    if (Date.parse(round.createdAt || "") > Date.parse(current.lastPlayedAt || "")) {
      current.lastPlayedAt = round.createdAt;
    }
    players.set(round.playerAddress, current);
  }

  return {
    network,
    asset: normalizedAsset,
    source: "sui-move-events",
    window: "latest-indexed-settlements",
    entries: [...players.values()]
      .map((entry) => ({
        ...entry,
        winRate: entry.gamesPlayed ? Math.round((entry.wins / entry.gamesPlayed) * 100) : 0,
        totalStaked: entry.totalStaked.toString(),
        totalPayout: entry.totalPayout.toString(),
        bestPayout: entry.bestPayout.toString(),
      }))
      .sort((left, right) =>
        BigInt(right.totalPayout) > BigInt(left.totalPayout) ? 1
          : BigInt(right.totalPayout) < BigInt(left.totalPayout) ? -1
            : right.wins - left.wins || left.playerAddress.localeCompare(right.playerAddress))
      .slice(0, normalizedLimit)
      .map((entry, index) => ({ ...entry, rank: index + 1 })),
  };
}

export async function loadVerifiedCasinoRounds({
  network,
  asset = "SUI",
  playerAddress,
  limit = 50,
  fetchImpl,
  useCache,
} = {}) {
  const normalizedAsset = normalizeAsset(asset);
  const normalizedPlayerAddress = normalizePlayer(playerAddress);
  const normalizedLimit = boundedLimit(limit, 50);
  const settlements = await loadRecentCasinoSettlements({ network, fetchImpl, useCache });

  return {
    network,
    asset: normalizedAsset,
    playerAddress: normalizedPlayerAddress,
    source: "sui-move-events",
    entries: settlements
      .filter((round) => round.asset === normalizedAsset && round.playerAddress === normalizedPlayerAddress)
      .slice(0, normalizedLimit)
      .map((round) => ({
        digest: round.digest,
        playerAddress: round.playerAddress,
        network: round.network,
        packageId: round.packageId,
        game: round.game,
        asset: round.asset.toLowerCase(),
        outcome: round.outcome,
        stake: round.stake,
        payout: round.payout,
        net: (BigInt(round.payout) - BigInt(round.stake)).toString(),
        fee: round.fee,
        won: round.won,
        chainRound: round.round,
        createdAt: round.createdAt,
      })),
  };
}

export function clearCasinoLedgerCache() {
  cache.clear();
  inflight.clear();
}
