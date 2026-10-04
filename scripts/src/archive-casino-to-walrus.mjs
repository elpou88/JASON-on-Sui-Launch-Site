import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  buildWalrusCasinoBatch,
  buildWalrusCasinoManifest,
  casinoChatRowToWalrusRecord,
  casinoRoundRowToWalrusRecord,
  createWalrusCasinoBatchReference,
} from "../../walrus-casino-archive.mjs";
import {
  getWalrusNetworkDefaults,
  readWalrusJsonBlob,
  storeWalrusBlob,
} from "../../walrus-casino-client.mjs";

const PAGE_SIZE = 250;
const ROUND_SELECT = `SELECT digest, player_address, network, package_id, game, asset,
                             outcome, stake::text, payout::text, won, chain_round::text, created_at
                        FROM casino_rounds`;
const CHAT_SELECT = `SELECT id::text, network, asset, wallet_address, display_name, message, created_at
                       FROM live_chat_messages`;
const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(SCRIPT_DIRECTORY, "../..");
const DEFAULT_STATE_FILE = path.join(WORKSPACE_ROOT, ".walrus-casino-archive-state.json");

function usage() {
  return `Usage:
  pnpm --filter @workspace/scripts run archive:walrus -- --network <mainnet|testnet> --records <rounds|chat|all> [options]

The default mode reads the selected records and prints batch counts/checksums without uploading.

Options:
  --publish                    Upload batches and a versioned manifest to Walrus.
  --epochs <1..53>             Required with --publish; storage duration per blob.
  --permanent                  Request permanent blobs instead of epoch-limited storage.
  --confirm-public-upload      Confirm that uploaded data is public and mainnet writes may cost funds.
  --allow-unverified-rounds    Allow legacy round rows marked not verified against Sui.
  --confirm-public-chat        Confirm that names, messages, and claimed wallet addresses become public.
  --previous-manifest <id>     Use this manifest instead of the local state pointer.
  --state-file <path>          Store the latest manifest pointer (default: .walrus-casino-archive-state.json).
  --help                       Show this help.

Mainnet requires WALRUS_PUBLISHER_URL for a private authenticated publisher.
WALRUS_PUBLISHER_TOKEN is optional and should be stored as a workspace secret.
Testnet uses Walrus's public test publisher unless WALRUS_PUBLISHER_URL is set.
`;
}

function parseArguments(args) {
  const options = {
    publish: false,
    permanent: false,
    confirmPublicUpload: false,
    allowUnverifiedRounds: false,
    confirmPublicChat: false,
    previousManifest: null,
    stateFile: DEFAULT_STATE_FILE,
    epochs: null,
  };
  const values = new Map([
    ["--network", "network"],
    ["--records", "records"],
    ["--epochs", "epochs"],
    ["--previous-manifest", "previousManifest"],
    ["--state-file", "stateFile"],
  ]);
  const flags = new Map([
    ["--publish", "publish"],
    ["--permanent", "permanent"],
    ["--confirm-public-upload", "confirmPublicUpload"],
    ["--allow-unverified-rounds", "allowUnverifiedRounds"],
    ["--confirm-public-chat", "confirmPublicChat"],
  ]);

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;
    if (arg === "--help" || arg === "-h") return { help: true };
    if (flags.has(arg)) {
      options[flags.get(arg)] = true;
      continue;
    }
    if (values.has(arg)) {
      const value = args[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`${arg} requires a value.`);
      options[values.get(arg)] = value;
      index += 1;
      continue;
    }
    throw new Error(`Unknown option: ${arg}`);
  }

  options.stateFile = path.resolve(WORKSPACE_ROOT, options.stateFile);
  if (options.network !== "mainnet" && options.network !== "testnet") {
    throw new Error("--network must be mainnet or testnet.");
  }
  if (!["rounds", "chat", "all"].includes(options.records)) {
    throw new Error("--records must be rounds, chat, or all.");
  }
  if (options.epochs !== null) {
    options.epochs = Number(options.epochs);
    if (!Number.isSafeInteger(options.epochs) || options.epochs < 1 || options.epochs > 53) {
      throw new Error("--epochs must be an integer from 1 to 53.");
    }
  }
  if (options.previousManifest && !/^[A-Za-z0-9_-]{16,128}$/.test(options.previousManifest)) {
    throw new Error("--previous-manifest must be a Walrus blob ID.");
  }
  if (options.publish) {
    if (!options.confirmPublicUpload) {
      throw new Error("Publishing requires --confirm-public-upload because Walrus data is public.");
    }
    if (options.epochs === null) {
      throw new Error("Publishing requires an explicit --epochs value.");
    }
    if (options.records !== "chat" && !options.allowUnverifiedRounds) {
      throw new Error("Publishing casino rounds requires --allow-unverified-rounds.");
    }
    if (options.records !== "rounds" && !options.confirmPublicChat) {
      throw new Error("Publishing chat requires --confirm-public-chat.");
    }
  }
  return options;
}

function selectedTypes(records) {
  if (records === "all") return ["rounds", "chat"];
  return [records];
}

function stateEntry(state, network) {
  if (!state || state.version !== 1 || typeof state.networks !== "object" || Array.isArray(state.networks)) {
    throw new Error("The Walrus archive state file has an unsupported format. Preserve it and inspect it before continuing.");
  }
  const entry = state.networks[network];
  if (entry === undefined) return null;
  if (!entry || typeof entry.manifestBlobId !== "string"
      || !/^[A-Za-z0-9_-]{16,128}$/.test(entry.manifestBlobId)
      || !Number.isSafeInteger(entry.revision) || entry.revision < 1) {
    throw new Error("The Walrus archive state file contains an invalid network entry.");
  }
  return entry;
}

async function readStateFile(filePath) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return { version: 1, networks: {} };
    throw new Error(`Could not read the Walrus archive state file: ${error.message}`);
  }
}

async function writeStateFile(filePath, state) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  await rename(temporaryPath, filePath);
}

function validatePreviousManifest(manifest, network) {
  if (!manifest || manifest.schema !== "jason.casino.archive.manifest"
      || manifest.schemaVersion !== 1 || manifest.archive !== "jason-casino"
      || manifest.network !== network || !Number.isSafeInteger(manifest.revision)
      || !Array.isArray(manifest.batches)) {
    throw new Error("The previous Walrus blob is not a supported casino archive manifest for this network.");
  }
  try {
    const normalized = buildWalrusCasinoManifest({
      network,
      revision: manifest.revision,
      generatedAt: manifest.generatedAt,
      previousManifestBlobId: manifest.previousManifestBlobId ?? null,
      batches: manifest.batches,
    });
    return normalized.payload;
  } catch (error) {
    throw new Error(`The previous Walrus manifest failed validation: ${error.message}`);
  }
}

async function resolvePreviousManifest(options, endpoints, fetchImpl = globalThis.fetch) {
  const state = await readStateFile(options.stateFile);
  const savedEntry = stateEntry(state, options.network);
  const previousBlobId = options.previousManifest ?? savedEntry?.manifestBlobId ?? null;
  if (!previousBlobId) return { blobId: null, payload: null, state };

  const payload = validatePreviousManifest(await readWalrusJsonBlob({
    aggregatorUrl: endpoints.aggregatorUrl,
    blobId: previousBlobId,
    fetchImpl,
  }), options.network);
  if (!options.previousManifest && savedEntry?.revision !== payload.revision) {
    throw new Error("The saved Walrus manifest revision does not match the public manifest; inspect the state file before continuing.");
  }
  return {
    blobId: previousBlobId,
    payload,
    state,
  };
}

function monthKey(record) {
  return record.recordedAt.slice(0, 7);
}

function batchSummary(batch) {
  return {
    recordType: batch.recordType,
    period: batch.period,
    recordCount: batch.recordCount,
    byteLength: batch.byteLength,
    contentSha256: batch.contentSha256,
    firstRecordedAt: batch.firstRecordedAt,
    lastRecordedAt: batch.lastRecordedAt,
  };
}

async function scanRecords({ client, network, tableType, onBatch }) {
  const isRounds = tableType === "rounds";
  const mapRow = isRounds ? casinoRoundRowToWalrusRecord : casinoChatRowToWalrusRecord;
  const recordType = isRounds ? "casino.round" : "casino.chat_message";
  const select = isRounds ? ROUND_SELECT : CHAT_SELECT;
  let cursor = null;
  let currentPeriod = null;
  let records = [];
  let rowCount = 0;

  async function flush() {
    if (!records.length) return;
    const batch = buildWalrusCasinoBatch({ network, recordType, records });
    await onBatch(batch);
    records = [];
  }

  while (true) {
    let query;
    if (isRounds) {
      query = cursor
        ? `${select}
            WHERE network = $1 AND (created_at, digest) > ($2::timestamptz, $3::text)
            ORDER BY created_at ASC, digest ASC LIMIT $4`
        : `${select}
            WHERE network = $1
            ORDER BY created_at ASC, digest ASC LIMIT $2`;
    } else {
      query = cursor
        ? `${select}
            WHERE network = $1 AND (created_at, id) > ($2::timestamptz, $3::bigint)
            ORDER BY created_at ASC, id ASC LIMIT $4`
        : `${select}
            WHERE network = $1
            ORDER BY created_at ASC, id ASC LIMIT $2`;
    }
    const values = cursor
      ? [network, cursor.createdAt, cursor.id, PAGE_SIZE]
      : [network, PAGE_SIZE];
    const result = await client.query(query, values);
    if (result.rows.length === 0) break;

    for (const row of result.rows) {
      const record = mapRow(row);
      const period = monthKey(record);
      if (currentPeriod !== null && (period !== currentPeriod || records.length >= PAGE_SIZE)) {
        await flush();
      }
      currentPeriod = period;
      records.push(record);
      rowCount += 1;
    }

    const last = result.rows[result.rows.length - 1];
    cursor = {
      createdAt: last.created_at instanceof Date ? last.created_at.toISOString() : new Date(last.created_at).toISOString(),
      id: isRounds ? last.digest : last.id,
    };
    if (result.rows.length < PAGE_SIZE) break;
  }
  await flush();
  return rowCount;
}

function mergeManifestBatches(previousBatches, newReferences) {
  const replacedPeriods = new Set(newReferences.map((batch) => `${batch.recordType}:${batch.period}`));
  return [
    ...previousBatches.filter((batch) => !replacedPeriods.has(`${batch.recordType}:${batch.period}`)),
    ...newReferences,
  ];
}

function sameBatchReferences(left, right) {
  const stable = (items) => [...items]
    .map((item) => JSON.stringify(item))
    .sort();
  return JSON.stringify(stable(left)) === JSON.stringify(stable(right));
}

async function runArchive(options, { client, fetchImpl = globalThis.fetch, output = console } = {}) {
  const defaults = getWalrusNetworkDefaults(options.network);
  const endpoints = {
    aggregatorUrl: process.env.WALRUS_AGGREGATOR_URL || defaults.aggregatorUrl,
    publisherUrl: process.env.WALRUS_PUBLISHER_URL || defaults.publisherUrl,
  };
  if (options.publish && !endpoints.publisherUrl) {
    throw new Error("Walrus Mainnet has no public unauthenticated publisher. Set WALRUS_PUBLISHER_URL to your private authenticated publisher.");
  }
  if (options.publish && !client) throw new Error("A database client is required to publish an archive.");

  let previous = { blobId: null, payload: null, state: null };
  if (options.publish) {
    previous = await resolvePreviousManifest(options, endpoints, fetchImpl);
  }

  const summaries = [];
  const references = [];
  let totalRows = 0;
  for (const tableType of selectedTypes(options.records)) {
    const count = await scanRecords({
      client,
      network: options.network,
      tableType,
      onBatch: async (batch) => {
        const summary = batchSummary(batch);
        summaries.push(summary);
        if (options.publish) {
          const uploaded = await storeWalrusBlob({
            publisherUrl: endpoints.publisherUrl,
            bytes: batch.bytes,
            epochs: options.epochs,
            permanent: options.permanent,
            bearerToken: process.env.WALRUS_PUBLISHER_TOKEN,
            fetchImpl,
          });
          references.push(createWalrusCasinoBatchReference(batch, uploaded.blobId));
          output.log(`Uploaded ${batch.recordType} ${batch.period}: ${uploaded.blobId} (${uploaded.status})`);
        }
      },
    });
    totalRows += count;
  }

  output.log(JSON.stringify({
    network: options.network,
    records: options.records,
    totalRows,
    batchCount: summaries.length,
    batches: summaries,
    mode: options.publish ? "publish" : "preview-only",
    publishedToWalrus: Boolean(options.publish),
    unverifiedRoundData: selectedTypes(options.records).includes("rounds"),
  }, null, 2));

  if (!options.publish) return { summaries, totalRows, manifestBlobId: null };
  if (references.length === 0 && !previous.payload) {
    throw new Error("No records were found and no previous manifest exists; nothing was published.");
  }

  const previousBatches = previous.payload?.batches ?? [];
  const mergedBatches = mergeManifestBatches(previousBatches, references);
  if (previous.payload && sameBatchReferences(previousBatches, mergedBatches)) {
    output.log(`No archive content changed. Current manifest: ${previous.blobId}`);
    return { summaries, totalRows, manifestBlobId: previous.blobId };
  }

  const manifest = buildWalrusCasinoManifest({
    network: options.network,
    revision: (previous.payload?.revision ?? 0) + 1,
    generatedAt: new Date().toISOString(),
    previousManifestBlobId: previous.blobId,
    batches: mergedBatches,
  });
  const uploadedManifest = await storeWalrusBlob({
    publisherUrl: endpoints.publisherUrl,
    bytes: manifest.bytes,
    epochs: options.epochs,
    permanent: options.permanent,
    bearerToken: process.env.WALRUS_PUBLISHER_TOKEN,
    fetchImpl,
  });

  output.log(`Published manifest revision ${manifest.revision}: ${uploadedManifest.blobId}`);
  const state = previous.state;
  state.networks[options.network] = {
    manifestBlobId: uploadedManifest.blobId,
    revision: manifest.revision,
  };
  try {
    await writeStateFile(options.stateFile, state);
  } catch (error) {
    throw new Error(`Manifest ${uploadedManifest.blobId} was published, but local state could not be saved: ${error.message}`);
  }
  return { summaries, totalRows, manifestBlobId: uploadedManifest.blobId };
}

export async function main(args = process.argv.slice(2)) {
  let options;
  try {
    options = parseArguments(args);
  } catch (error) {
    console.error(error.message);
    console.error("\nRun with --help for usage.");
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    console.log(usage());
    return;
  }
  if (!process.env.DATABASE_URL && !process.env.RAILWAY_DATABASE_URL) {
    throw new Error("DATABASE_URL is required. Configure it as a workspace secret/environment variable.");
  }
  if (options.publish && options.network === "mainnet" && !process.env.WALRUS_PUBLISHER_URL) {
    throw new Error("Mainnet publishing requires WALRUS_PUBLISHER_URL for a private authenticated Walrus publisher.");
  }

  const { getDatabasePool } = await import("../../db-store.mjs");
  const pool = getDatabasePool();
  let client;
  try {
    client = await pool.connect();
    await runArchive(options, { client });
  } finally {
    client?.release();
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`Walrus casino archive failed: ${error.message}`);
    process.exitCode = 1;
  });
}

export const __testOnly = {
  parseArguments,
  mergeManifestBatches,
  validatePreviousManifest,
  scanRecords,
  runArchive,
};