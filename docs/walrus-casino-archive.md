# Walrus casino archive format

This is a versioned storage format for the current casino PostgreSQL tables. It does not upload data, change the database, or change any Move contract.

## What is archived

| PostgreSQL source | Walrus record | Notes |
| --- | --- | --- |
| `casino_rounds` | `casino.round` | Stores transaction digest, submitted result fields, exact integer amounts, and the database recording time. |
| `live_chat_messages` | `casino.chat_message` | Stores public chat text, callsign, optional wallet address, and database recording time. Wallet ownership is not signature-verified by the current chat endpoint. |
| Leaderboard query | Not stored separately | Rebuild it from round records after validating them against Sui. |

Poker is not included: the current single-round ledger explicitly excludes its shared-table preview.

## Record rules

- Every integer token amount is a decimal string in the token's atomic units. Never convert SUI/JASON amounts through JavaScript `Number`.
- `recordedAt` is PostgreSQL's `created_at`, not a claimed Sui block timestamp.
- Existing casino round rows are marked `not_verified_against_sui`. The write endpoint validates their shape but does not independently fetch the transaction and verify its event. An archive publisher must verify each transaction digest and the stored fields against Sui before treating a record as authoritative.
- The round's `displayAccounting` values are derived for display: net is `payout - stake`, and the displayed fee uses the current 250-basis-point formula. `verifiedAgainstChain` remains false until those values are checked against the actual transaction.
- Chat records preserve the legacy database ID for migration deduplication. The optional wallet address and callsign are claims; the current endpoint does not verify wallet signatures.
- Walrus content is public. Do not add secrets or private user data to these records.

## Batch layout

Use one JSON batch per network, record type, and UTC calendar month. The serializer sorts records by `recordedAt` and stable record ID, rejects mixed-month batches, and hashes the exact UTF-8 JSON bytes with SHA-256. The returned `contentSha256` is an integrity checksum; it is not the Walrus blob ID.

Example shape:

```json
{
  "schema": "jason.casino.archive.batch",
  "schemaVersion": 1,
  "network": "mainnet",
  "recordType": "casino.round",
  "period": "2026-10",
  "recordCount": 1,
  "range": {
    "firstRecordedAt": "2026-10-04T10:00:00.000Z",
    "lastRecordedAt": "2026-10-04T10:00:00.000Z"
  },
  "records": []
}
```

## Manifest layout

After a publisher uploads a batch, add its returned Walrus blob ID, checksum, byte length, record count, record type, period, and time range to a manifest. Manifests have a monotonically increasing revision; revisions after the first must reference the preceding manifest blob ID. This creates an append-only version chain without pretending Walrus is a mutable SQL database.

The manifest's batch list is the lookup index. To support efficient player/game queries at scale, a future reader may need secondary index blobs or an indexer; Walrus itself does not provide SQL-style filtering.

## Safe migration sequence

1. Read PostgreSQL in bounded pages and map each row with `casinoRoundRowToWalrusRecord` or `casinoChatRowToWalrusRecord`.
2. Verify every round's transaction digest and fields against Sui. Keep unverified rows visibly marked; do not use a client-submitted history row as payout evidence.
3. Build batches with `buildWalrusCasinoBatch`, upload them, and record the returned blob IDs with `createWalrusCasinoBatchReference`.
4. Build and upload a new manifest with `buildWalrusCasinoManifest`; publish the new manifest reference for readers.
5. Keep PostgreSQL until archived counts and sampled records are checked. Plan for Walrus epoch-based storage renewal before removing the database.

No live records are read or uploaded by the serializer. The `casino_rounds` and `live_chat_messages` tables remain unchanged.