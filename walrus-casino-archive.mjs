import { createHash } from "node:crypto";

export const WALRUS_CASINO_ARCHIVE_VERSION = 1;
export const WALRUS_CASINO_BATCH_SCHEMA = "jason.casino.archive.batch";
export const WALRUS_CASINO_MANIFEST_SCHEMA = "jason.casino.archive.manifest";

const networks = new Set(["mainnet", "testnet", "devnet"]);
const assets = new Set(["SUI", "JASON"]);
const games = new Set([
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
const recordTypes = new Set(["casino.round", "casino.chat_message"]);
const addressPattern = /^0x[0-9a-f]{1,64}$/i;
const digestPattern = /^[A-Za-z0-9+/=_-]{16,120}$/;
const amountPattern = /^\d{1,40}$/;
const displayNamePattern = /^[A-Za-z0-9 _.-]{2,24}$/;
const sha256Pattern = /^[a-f0-9]{64}$/;

function rowValue(row, databaseName, apiName) {
  return row[databaseName] ?? row[apiName];
}

function requiredText(value, name) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`${name} is required.`);
  }
  return value.trim();
}

function normalizeNetwork(value) {
  const network = requiredText(value, "Network").toLowerCase();
  if (!networks.has(network)) throw new TypeError("Network must be mainnet, testnet, or devnet.");
  return network;
}

function normalizeAsset(value) {
  const asset = requiredText(value, "Asset").toUpperCase();
  if (!assets.has(asset)) throw new TypeError("Asset must be SUI or JASON.");
  return asset;
}

function normalizeTimestamp(value, name = "Recorded timestamp") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new TypeError(`${name} is invalid.`);
  return date.toISOString();
}

function normalizeAmount(value, name, { allowZero = true } = {}) {
  const amount = String(value ?? "").trim();
  if (!amountPattern.test(amount)) throw new TypeError(`${name} must be an unsigned integer amount.`);
  if (!allowZero && BigInt(amount) === 0n) throw new TypeError(`${name} must be greater than zero.`);
  return amount;
}

function normalizeOptionalCounter(value, name) {
  if (value === null || value === undefined || value === "") return null;
  const counter = String(value).trim();
  if (!/^\d{1,40}$/.test(counter)) throw new TypeError(`${name} must be an unsigned integer.`);
  return counter;
}

function normalizeAddress(value, name) {
  const address = requiredText(value, name).toLowerCase();
  if (!addressPattern.test(address)) throw new TypeError(`${name} is invalid.`);
  return address;
}

function normalizeRecordIdentity(record, expectedType, network) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new TypeError("Each archive record must be an object.");
  }
  if (record.schemaVersion !== WALRUS_CASINO_ARCHIVE_VERSION) {
    throw new TypeError("Archive record schema version is unsupported.");
  }
  if (record.type !== expectedType || !recordTypes.has(record.type)) {
    throw new TypeError(`Batch records must all have type ${expectedType}.`);
  }
  if (record.network !== network) throw new TypeError("Batch records must all use the selected network.");
  const id = requiredText(record.id, "Record ID");
  const recordedAt = normalizeTimestamp(record.recordedAt);
  return { id, recordedAt };
}

function serializeJson(payload) {
  const bytes = Buffer.from(JSON.stringify(payload), "utf8");
  return {
    payload,
    bytes,
    byteLength: bytes.byteLength,
    contentSha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

export function casinoRoundRowToWalrusRecord(row) {
  const digest = requiredText(rowValue(row, "digest", "digest"), "Transaction digest");
  if (!digestPattern.test(digest)) throw new TypeError("Transaction digest is invalid.");

  const network = normalizeNetwork(rowValue(row, "network", "network"));
  const playerAddress = normalizeAddress(rowValue(row, "player_address", "playerAddress"), "Player address");
  const packageId = normalizeAddress(rowValue(row, "package_id", "packageId"), "Package ID");
  const game = requiredText(rowValue(row, "game", "game"), "Game").toLowerCase();
  if (!games.has(game)) throw new TypeError("Game is unsupported.");

  const asset = normalizeAsset(rowValue(row, "asset", "asset"));
  const outcome = Number(rowValue(row, "outcome", "outcome"));
  if (!Number.isInteger(outcome) || outcome < 0 || outcome > 99_999) {
    throw new TypeError("Outcome must be an integer between 0 and 99,999.");
  }

  const stakeAtomic = normalizeAmount(rowValue(row, "stake", "stake"), "Stake", { allowZero: false });
  const payoutAtomic = normalizeAmount(rowValue(row, "payout", "payout"), "Payout");
  const won = rowValue(row, "won", "won");
  if (typeof won !== "boolean") throw new TypeError("Won must be a boolean.");
  if (won !== (BigInt(payoutAtomic) > 0n)) {
    throw new TypeError("Won flag must agree with whether the payout is positive.");
  }

  const chainRound = normalizeOptionalCounter(rowValue(row, "chain_round", "chainRound"), "Chain round");
  const recordedAt = normalizeTimestamp(rowValue(row, "created_at", "createdAt"));
  const netAtomic = BigInt(payoutAtomic) - BigInt(stakeAtomic);
  const displayFeeAtomic = (BigInt(stakeAtomic) * 250n / 10_000n).toString();

  return {
    schemaVersion: WALRUS_CASINO_ARCHIVE_VERSION,
    type: "casino.round",
    id: `round:${network}:${digest}`,
    network,
    transactionDigest: digest,
    packageId,
    game,
    asset,
    playerAddress,
    chainRound,
    outcome,
    stakeAtomic,
    payoutAtomic,
    won,
    recordedAt,
    displayAccounting: {
      netAtomic: netAtomic.toString(),
      feeAtomic: displayFeeAtomic,
      feeBps: 250,
      verifiedAgainstChain: false,
    },
    provenance: {
      source: "legacy-casino-ledger",
      verificationStatus: "not_verified_against_sui",
    },
  };
}

export function casinoChatRowToWalrusRecord(row) {
  const messageId = normalizeOptionalCounter(rowValue(row, "id", "id"), "Legacy chat message ID");
  if (!messageId || BigInt(messageId) === 0n) {
    throw new TypeError("A positive legacy chat message ID is required.");
  }

  const network = normalizeNetwork(rowValue(row, "network", "network"));
  const asset = normalizeAsset(rowValue(row, "asset", "asset"));
  const displayName = requiredText(rowValue(row, "display_name", "displayName"), "Display name");
  if (!displayNamePattern.test(displayName)) throw new TypeError("Display name is invalid.");

  const message = rowValue(row, "message", "message");
  if (typeof message !== "string" || !message.trim() || message.length > 280) {
    throw new TypeError("Chat message must contain 1 to 280 characters.");
  }

  const rawWalletAddress = rowValue(row, "wallet_address", "walletAddress");
  const walletAddress = rawWalletAddress == null || rawWalletAddress === ""
    ? null
    : normalizeAddress(rawWalletAddress, "Wallet address");
  const recordedAt = normalizeTimestamp(rowValue(row, "created_at", "createdAt"));

  return {
    schemaVersion: WALRUS_CASINO_ARCHIVE_VERSION,
    type: "casino.chat_message",
    id: `chat:${network}:${asset}:${messageId}`,
    network,
    asset,
    legacyMessageId: messageId,
    walletAddress,
    displayName,
    message: message.trim(),
    recordedAt,
    provenance: {
      source: "legacy-casino-chat",
      walletSignatureVerified: false,
    },
  };
}

export function buildWalrusCasinoBatch({ network: inputNetwork, recordType, records }) {
  const network = normalizeNetwork(inputNetwork);
  if (!recordTypes.has(recordType)) throw new TypeError("Record type is unsupported.");
  if (!Array.isArray(records) || records.length === 0) {
    throw new TypeError("A batch must contain at least one record.");
  }

  const normalizedRecords = records.map((record) => {
    const identity = normalizeRecordIdentity(record, recordType, network);
    return { record, ...identity };
  });
  const periods = new Set(normalizedRecords.map(({ recordedAt }) => recordedAt.slice(0, 7)));
  if (periods.size !== 1) {
    throw new TypeError("A batch must contain records from one UTC calendar month.");
  }

  normalizedRecords.sort((left, right) =>
    left.recordedAt.localeCompare(right.recordedAt) || left.id.localeCompare(right.id));
  const orderedRecords = normalizedRecords.map(({ record }) => record);
  const recordedAt = normalizedRecords.map(({ recordedAt }) => recordedAt);
  const period = [...periods][0];
  const payload = {
    schema: WALRUS_CASINO_BATCH_SCHEMA,
    schemaVersion: WALRUS_CASINO_ARCHIVE_VERSION,
    network,
    recordType,
    period,
    recordCount: orderedRecords.length,
    range: {
      firstRecordedAt: recordedAt[0],
      lastRecordedAt: recordedAt[recordedAt.length - 1],
    },
    records: orderedRecords,
  };
  const serialized = serializeJson(payload);

  return {
    ...serialized,
    network,
    recordType,
    period,
    recordCount: orderedRecords.length,
    firstRecordedAt: payload.range.firstRecordedAt,
    lastRecordedAt: payload.range.lastRecordedAt,
  };
}

export function createWalrusCasinoBatchReference(batch, walrusBlobId) {
  if (!batch || typeof batch !== "object") throw new TypeError("A serialized archive batch is required.");
  const blobId = requiredText(walrusBlobId, "Walrus blob ID");
  if (!sha256Pattern.test(batch.contentSha256)) throw new TypeError("Batch SHA-256 digest is invalid.");
  if (!Number.isSafeInteger(batch.byteLength) || batch.byteLength <= 0) {
    throw new TypeError("Batch byte length is invalid.");
  }
  if (!Number.isSafeInteger(batch.recordCount) || batch.recordCount <= 0) {
    throw new TypeError("Batch record count is invalid.");
  }
  if (!recordTypes.has(batch.recordType)) throw new TypeError("Batch record type is unsupported.");

  return {
    walrusBlobId: blobId,
    contentSha256: batch.contentSha256,
    contentType: "application/json",
    byteLength: batch.byteLength,
    recordCount: batch.recordCount,
    network: normalizeNetwork(batch.network),
    recordType: batch.recordType,
    period: requiredText(batch.period, "Batch period"),
    firstRecordedAt: normalizeTimestamp(batch.firstRecordedAt),
    lastRecordedAt: normalizeTimestamp(batch.lastRecordedAt),
  };
}

export function buildWalrusCasinoManifest({
  network: inputNetwork,
  revision,
  generatedAt,
  previousManifestBlobId = null,
  batches,
}) {
  const network = normalizeNetwork(inputNetwork);
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throw new TypeError("Manifest revision must be a positive safe integer.");
  }
  if (revision === 1 && previousManifestBlobId) {
    throw new TypeError("The first manifest cannot reference a previous manifest.");
  }
  if (revision > 1 && !previousManifestBlobId) {
    throw new TypeError("A later manifest must reference the previous manifest blob.");
  }
  if (previousManifestBlobId !== null) {
    previousManifestBlobId = requiredText(previousManifestBlobId, "Previous manifest blob ID");
  }
  if (!Array.isArray(batches)) throw new TypeError("Manifest batches must be an array.");

  const normalizedBatches = batches.map((batch) => {
    if (!batch || typeof batch !== "object") throw new TypeError("Each manifest batch must be an object.");
    const normalized = {
      walrusBlobId: requiredText(batch.walrusBlobId, "Walrus blob ID"),
      contentSha256: requiredText(batch.contentSha256, "Batch SHA-256 digest"),
      contentType: requiredText(batch.contentType, "Batch content type"),
      byteLength: Number(batch.byteLength),
      recordCount: Number(batch.recordCount),
      network: normalizeNetwork(batch.network),
      recordType: requiredText(batch.recordType, "Batch record type"),
      period: requiredText(batch.period, "Batch period"),
      firstRecordedAt: normalizeTimestamp(batch.firstRecordedAt),
      lastRecordedAt: normalizeTimestamp(batch.lastRecordedAt),
    };
    if (normalized.network !== network) throw new TypeError("Manifest batches must all use the selected network.");
    if (!sha256Pattern.test(normalized.contentSha256)) throw new TypeError("Batch SHA-256 digest is invalid.");
    if (normalized.contentType !== "application/json") throw new TypeError("Batch content type must be application/json.");
    if (!Number.isSafeInteger(normalized.byteLength) || normalized.byteLength <= 0) {
      throw new TypeError("Batch byte length is invalid.");
    }
    if (!Number.isSafeInteger(normalized.recordCount) || normalized.recordCount <= 0) {
      throw new TypeError("Batch record count is invalid.");
    }
    if (!recordTypes.has(normalized.recordType)) throw new TypeError("Batch record type is unsupported.");
    if (!/^\d{4}-\d{2}$/.test(normalized.period)) throw new TypeError("Batch period must use YYYY-MM.");
    return normalized;
  });

  const blobIds = normalizedBatches.map(({ walrusBlobId }) => walrusBlobId);
  if (new Set(blobIds).size !== blobIds.length) {
    throw new TypeError("Manifest cannot reference the same Walrus blob more than once.");
  }
  normalizedBatches.sort((left, right) =>
    left.period.localeCompare(right.period)
    || left.recordType.localeCompare(right.recordType)
    || left.firstRecordedAt.localeCompare(right.firstRecordedAt)
    || left.walrusBlobId.localeCompare(right.walrusBlobId));

  const payload = {
    schema: WALRUS_CASINO_MANIFEST_SCHEMA,
    schemaVersion: WALRUS_CASINO_ARCHIVE_VERSION,
    archive: "jason-casino",
    network,
    revision,
    generatedAt: normalizeTimestamp(generatedAt, "Manifest generatedAt"),
    previousManifestBlobId,
    batches: normalizedBatches,
  };
  return {
    ...serializeJson(payload),
    network,
    revision,
    batchCount: normalizedBatches.length,
  };
}