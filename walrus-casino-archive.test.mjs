import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  buildWalrusCasinoBatch,
  buildWalrusCasinoManifest,
  casinoChatRowToWalrusRecord,
  casinoRoundRowToWalrusRecord,
  createWalrusCasinoBatchReference,
} from "./walrus-casino-archive.mjs";

const roundRow = (overrides = {}) => ({
  digest: "CwW1tG0Y5Qv7Z8nJ8b1a4SxZ",
  player_address: "0x00000000000000000000000000000000000000000000000000000000000000ab",
  network: "mainnet",
  package_id: "0x00000000000000000000000000000000000000000000000000000000000000cd",
  game: "blackjack",
  asset: "SUI",
  outcome: 21,
  stake: "90071992547409930001",
  payout: "0",
  won: false,
  chain_round: "12",
  created_at: new Date("2026-10-04T10:00:00.000Z"),
  ...overrides,
});

test("maps casino round rows without losing integer precision or overstating verification", () => {
  const record = casinoRoundRowToWalrusRecord(roundRow());

  assert.equal(record.type, "casino.round");
  assert.equal(record.id, "round:mainnet:CwW1tG0Y5Qv7Z8nJ8b1a4SxZ");
  assert.equal(record.stakeAtomic, "90071992547409930001");
  assert.equal(record.payoutAtomic, "0");
  assert.equal(record.displayAccounting.netAtomic, "-90071992547409930001");
  assert.equal(record.displayAccounting.feeAtomic, "2251799813685248250");
  assert.equal(record.displayAccounting.verifiedAgainstChain, false);
  assert.equal(record.provenance.verificationStatus, "not_verified_against_sui");
});

test("maps chat rows and marks wallet identity as unsigned", () => {
  const record = casinoChatRowToWalrusRecord({
    id: "42",
    network: "mainnet",
    asset: "JASON",
    wallet_address: null,
    display_name: "NeonPilot",
    message: "  Good spin  ",
    created_at: "2026-10-04T10:05:00.000Z",
  });

  assert.equal(record.id, "chat:mainnet:JASON:42");
  assert.equal(record.message, "Good spin");
  assert.equal(record.walletAddress, null);
  assert.equal(record.provenance.walletSignatureVerified, false);
});

test("builds a deterministic, chronological monthly batch", () => {
  const second = casinoRoundRowToWalrusRecord(roundRow({
    digest: "Db8g4j5c2n7r9p1v3x6z",
    created_at: new Date("2026-10-04T10:01:00.000Z"),
  }));
  const first = casinoRoundRowToWalrusRecord(roundRow());
  const batch = buildWalrusCasinoBatch({
    network: "mainnet",
    recordType: "casino.round",
    records: [second, first],
  });
  const rebuilt = buildWalrusCasinoBatch({
    network: "mainnet",
    recordType: "casino.round",
    records: [first, second],
  });

  assert.deepEqual(batch.bytes, rebuilt.bytes);
  assert.equal(batch.contentSha256, createHash("sha256").update(batch.bytes).digest("hex"));
  assert.equal(batch.recordCount, 2);
  assert.equal(batch.period, "2026-10");
  assert.equal(batch.payload.records[0].id, first.id);
});

test("rejects batches mixing networks, record types, or UTC months", () => {
  const mainnetRecord = casinoRoundRowToWalrusRecord(roundRow());
  const testnetRecord = casinoRoundRowToWalrusRecord(roundRow({
    digest: "Xy9v7q3m5n1b8c2d4f6h",
    network: "testnet",
  }));
  const nextMonthRecord = casinoRoundRowToWalrusRecord(roundRow({
    digest: "K9p4s7d2f5g8h1j3m6nq",
    created_at: new Date("2026-11-01T00:00:00.000Z"),
  }));

  assert.throws(() => buildWalrusCasinoBatch({
    network: "mainnet",
    recordType: "casino.round",
    records: [mainnetRecord, testnetRecord],
  }), /selected network/);
  assert.throws(() => buildWalrusCasinoBatch({
    network: "mainnet",
    recordType: "casino.chat_message",
    records: [mainnetRecord],
  }), /all have type/);
  assert.throws(() => buildWalrusCasinoBatch({
    network: "mainnet",
    recordType: "casino.round",
    records: [mainnetRecord, nextMonthRecord],
  }), /one UTC calendar month/);
});

test("builds a linked manifest referencing already-uploaded Walrus blobs", () => {
  const record = casinoRoundRowToWalrusRecord(roundRow());
  const batch = buildWalrusCasinoBatch({
    network: "mainnet",
    recordType: "casino.round",
    records: [record],
  });
  const reference = createWalrusCasinoBatchReference(batch, "walrus-blob-rounds-october");
  const manifest = buildWalrusCasinoManifest({
    network: "mainnet",
    revision: 1,
    generatedAt: "2026-10-04T10:10:00.000Z",
    batches: [reference],
  });

  assert.equal(manifest.payload.schema, "jason.casino.archive.manifest");
  assert.equal(manifest.payload.batches[0].walrusBlobId, "walrus-blob-rounds-october");
  assert.equal(manifest.payload.batches[0].contentSha256, batch.contentSha256);
  assert.equal(manifest.batchCount, 1);
  assert.throws(() => buildWalrusCasinoManifest({
    network: "mainnet",
    revision: 2,
    generatedAt: "2026-10-04T10:10:00.000Z",
    batches: [reference],
  }), /previous manifest blob/);
});