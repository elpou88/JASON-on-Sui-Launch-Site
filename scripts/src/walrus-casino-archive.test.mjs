import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { __testOnly } from "./archive-casino-to-walrus.mjs";

test("requires explicit network and archive record selection", () => {
  assert.throws(
    () => __testOnly.parseArguments(["--records", "rounds"]),
    /--network must be mainnet or testnet/,
  );
  assert.throws(
    () => __testOnly.parseArguments(["--network", "mainnet", "--records", "everything"]),
    /--records must be rounds, chat, or all/,
  );
  assert.equal(
    __testOnly.parseArguments(["--network", "mainnet", "--records", "all"]).records,
    "all",
  );
  assert.equal(__testOnly.parseArguments(["--help"]).help, true);
});

test("requires explicit public-data and unverified-record acknowledgements before upload", () => {
  assert.throws(() => __testOnly.parseArguments([
    "--network", "mainnet",
    "--records", "rounds",
    "--publish",
    "--epochs", "1",
  ]), /confirm-public-upload/);

  assert.throws(() => __testOnly.parseArguments([
    "--network", "mainnet",
    "--records", "rounds",
    "--publish",
    "--epochs", "1",
    "--confirm-public-upload",
  ]), /allow-unverified-rounds/);

  assert.throws(() => __testOnly.parseArguments([
    "--network", "testnet",
    "--records", "all",
    "--publish",
    "--epochs", "1",
    "--confirm-public-upload",
    "--allow-unverified-rounds",
  ]), /confirm-public-chat/);

  const options = __testOnly.parseArguments([
    "--network", "testnet",
    "--records", "all",
    "--publish",
    "--epochs", "2",
    "--confirm-public-upload",
    "--allow-unverified-rounds",
    "--confirm-public-chat",
  ]);
  assert.equal(options.publish, true);
  assert.equal(options.epochs, 2);
});

test("requires an explicit private publisher URL for mainnet publishing", async () => {
  const options = __testOnly.parseArguments([
    "--network", "mainnet",
    "--records", "rounds",
    "--publish",
    "--epochs", "1",
    "--confirm-public-upload",
    "--allow-unverified-rounds",
  ]);
  const previousPublisherUrl = process.env.WALRUS_PUBLISHER_URL;
  delete process.env.WALRUS_PUBLISHER_URL;
  try {
    await assert.rejects(__testOnly.runArchive(options, {
      client: { query: async () => ({ rows: [] }) },
      output: { log() {} },
    }), /no public unauthenticated publisher/);
  } finally {
    if (previousPublisherUrl !== undefined) {
      process.env.WALRUS_PUBLISHER_URL = previousPublisherUrl;
    }
  }
});

test("replaces only the selected record type and month in the current manifest index", () => {
  const oldRound = { recordType: "casino.round", period: "2026-10", walrusBlobId: "old-round-blob" };
  const oldChat = { recordType: "casino.chat_message", period: "2026-10", walrusBlobId: "chat-blob" };
  const oldMonth = { recordType: "casino.round", period: "2026-09", walrusBlobId: "september-blob" };
  const newRound = { recordType: "casino.round", period: "2026-10", walrusBlobId: "new-round-blob" };
  assert.deepEqual(
    __testOnly.mergeManifestBatches([oldRound, oldChat, oldMonth], [newRound]),
    [oldChat, oldMonth, newRound],
  );
});

test("validates manifest schema, network, revision and batch references before extending it", () => {
  const valid = {
    schema: "jason.casino.archive.manifest",
    schemaVersion: 1,
    archive: "jason-casino",
    network: "mainnet",
    revision: 1,
    generatedAt: "2026-10-04T10:00:00.000Z",
    previousManifestBlobId: null,
    batches: [{
      walrusBlobId: "M4hsZGQ1oCktdzegB6HnI6Mi28S2nqOPHxK-W7_4BUk",
      contentSha256: "a".repeat(64),
      contentType: "application/json",
      byteLength: 100,
      recordCount: 1,
      network: "mainnet",
      recordType: "casino.round",
      period: "2026-10",
      firstRecordedAt: "2026-10-04T10:00:00.000Z",
      lastRecordedAt: "2026-10-04T10:00:00.000Z",
    }],
  };
  assert.equal(__testOnly.validatePreviousManifest(valid, "mainnet").revision, 1);
  assert.throws(() => __testOnly.validatePreviousManifest(valid, "testnet"), /for this network/);
  assert.throws(() => __testOnly.validatePreviousManifest({
    ...valid,
    revision: 2,
  }, "mainnet"), /previous manifest blob/);
});

test("scans casino rounds with keyset pagination and caps batches at 250 records", async () => {
  const rows = Array.from({ length: 251 }, (_, index) => ({
    digest: `D${String(index).padStart(19, "0")}W1Z9`,
    player_address: "0xabc",
    network: "testnet",
    package_id: "0xdef",
    game: "blackjack",
    asset: "SUI",
    outcome: index % 22,
    stake: "1000000000",
    payout: "0",
    won: false,
    chain_round: null,
    created_at: new Date(Date.UTC(2026, 9, 4, 10, 0, 0, index)),
  }));
  let queryCount = 0;
  const client = {
    async query(sql, values) {
      queryCount += 1;
      assert.match(sql, /ORDER BY created_at ASC, digest ASC/);
      const cursorAt = values.length === 4 ? new Date(values[1]).getTime() : -Infinity;
      const cursorDigest = values.length === 4 ? values[2] : "";
      const pageSize = values.at(-1);
      const page = rows.filter((row) => row.created_at.getTime() > cursorAt
        || (row.created_at.getTime() === cursorAt && row.digest > cursorDigest)).slice(0, pageSize);
      return { rows: page };
    },
  };
  const batches = [];
  const count = await __testOnly.scanRecords({
    client,
    network: "testnet",
    tableType: "rounds",
    onBatch: async (batch) => batches.push(batch),
  });

  assert.equal(count, 251);
  assert.equal(queryCount, 2);
  assert.deepEqual(batches.map(({ recordCount }) => recordCount), [250, 1]);
  assert.equal(batches[0].period, "2026-10");
  assert.equal(batches[0].payload.records[0].id, "round:testnet:D0000000000000000000W1Z9");
});

test("publishes a batch before its manifest and saves the new pointer", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "walrus-casino-archive-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const stateFile = path.join(directory, "state.json");
  const options = __testOnly.parseArguments([
    "--network", "testnet",
    "--records", "rounds",
    "--publish",
    "--epochs", "1",
    "--confirm-public-upload",
    "--allow-unverified-rounds",
    "--state-file", stateFile,
  ]);
  const row = {
    digest: "CwW1tG0Y5Qv7Z8nJ8b1a4SxZ",
    player_address: "0xabc",
    network: "testnet",
    package_id: "0xdef",
    game: "blackjack",
    asset: "SUI",
    outcome: 21,
    stake: "1000000000",
    payout: "0",
    won: false,
    chain_round: "12",
    created_at: new Date("2026-10-04T10:00:00.000Z"),
  };
  const client = {
    async query(sql) {
      assert.match(sql, /FROM casino_rounds/);
      return { rows: [row] };
    },
  };
  const blobIds = [
    "A12345678901234567890123456789012345678901",
    "B12345678901234567890123456789012345678901",
  ];
  const uploads = [];
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, "PUT");
    uploads.push({
      url: String(url),
      payload: JSON.parse(Buffer.from(init.body).toString("utf8")),
    });
    const blobId = blobIds[uploads.length - 1];
    return new Response(JSON.stringify({
      newlyCreated: {
        blobObject: {
          id: "0x123",
          blobId,
          storage: { endEpoch: 10 },
        },
      },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const logs = [];

  const result = await __testOnly.runArchive(options, {
    client,
    fetchImpl,
    output: { log: (message) => logs.push(message) },
  });

  assert.equal(uploads.length, 2);
  assert.equal(uploads[0].payload.schema, "jason.casino.archive.batch");
  assert.equal(uploads[1].payload.schema, "jason.casino.archive.manifest");
  assert.equal(uploads[1].payload.revision, 1);
  assert.equal(uploads[1].payload.batches[0].walrusBlobId, blobIds[0]);
  assert.equal(result.manifestBlobId, blobIds[1]);
  assert.match(uploads[0].url, /publisher\.walrus-testnet\.walrus\.space\/v1\/blobs\?epochs=1/);

  const savedState = JSON.parse(await readFile(stateFile, "utf8"));
  assert.deepEqual(savedState.networks.testnet, {
    manifestBlobId: blobIds[1],
    revision: 1,
  });
  assert.ok(logs.some((line) => line.includes("Published manifest revision 1")));

  const retryRequests = [];
  const retryResult = await __testOnly.runArchive(options, {
    client,
    fetchImpl: async (url, init) => {
      if (init.method === "GET") {
        return new Response(JSON.stringify(uploads[1].payload), { status: 200 });
      }
      retryRequests.push({
        url: String(url),
        payload: JSON.parse(Buffer.from(init.body).toString("utf8")),
      });
      return new Response(JSON.stringify({
        alreadyCertified: { blobId: blobIds[0], endEpoch: 10 },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
    output: { log() {} },
  });
  assert.equal(retryRequests.length, 1);
  assert.equal(retryRequests[0].payload.schema, "jason.casino.archive.batch");
  assert.equal(retryResult.manifestBlobId, blobIds[1]);
});