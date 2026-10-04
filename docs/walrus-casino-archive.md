# Walrus casino archive format

This is a versioned archive and a manual publisher for selected casino PostgreSQL records. The tool reads existing tables in bounded pages; it does not change casino rows or Move contracts. It never uploads unless `--publish` is supplied.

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

Use JSON batches per network, record type, and UTC calendar month. The serializer sorts records by `recordedAt` and stable record ID, rejects mixed-month batches, and hashes the exact UTF-8 JSON bytes with SHA-256. The publisher reads in pages and caps each batch at 250 records. The returned `contentSha256` is an integrity checksum; it is not the Walrus blob ID.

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

After a publisher uploads a batch, add its returned Walrus blob ID, checksum, byte length, record count, record type, period, and time range to a manifest. Manifests have a monotonically increasing revision; revisions after the first reference the preceding manifest blob ID. This creates a versioned index without pretending Walrus is a mutable SQL database. Walrus blobs can expire or be deletable, depending on the upload options; a manifest chain alone does not make storage permanent.

The manifest's batch list is the lookup index. To support efficient player/game queries at scale, a future reader may need secondary index blobs or an indexer; Walrus itself does not provide SQL-style filtering.

## Safe migration sequence

1. Preview without uploading:

   ```sh
   pnpm --filter @workspace/scripts run archive:walrus -- \
     --network testnet --records rounds
   ```

   Set `DATABASE_URL` or `RAILWAY_DATABASE_URL` to the app's PostgreSQL database first. Preview mode only runs `SELECT` queries and does not contact Walrus.

2. Uploading rounds requires explicit acknowledgement that these legacy records are not chain-verified. Walrus content is public; mainnet writes may cost real funds:

   ```sh
   pnpm --filter @workspace/scripts run archive:walrus -- \
     --network testnet --records rounds --publish --epochs 1 \
     --confirm-public-upload --allow-unverified-rounds
   ```

3. Chat is excluded unless `--records chat` or `--records all` is selected, and publishing it additionally requires `--confirm-public-chat`. This exposes message text, callsigns, and any claimed wallet addresses publicly.
4. Testnet uses Walrus's public test publisher by default and test data may be reset. Mainnet has no public unauthenticated publisher. Configure `WALRUS_PUBLISHER_URL` for a private authenticated publisher and, if needed, `WALRUS_PUBLISHER_TOKEN` as a workspace secret before using `--network mainnet --publish`. Do not pass tokens on the command line.
5. The tool uploads batches first and a new manifest last. It stores the latest manifest ID and revision in `.walrus-casino-archive-state.json` (gitignored). Back up that pointer, or use `--previous-manifest <blob-id>` when running from a different workspace. A retry reuses identical Walrus content and skips a new manifest when its batch index has not changed.
6. The `--epochs` value is required for every publish and supports 1–53 epochs. `--permanent` requests permanent blobs and may have different costs. Check current Walrus costs before publishing to Mainnet. Plan for storage renewal when using finite epochs.
7. Verify every round's transaction digest and fields against Sui before treating it as authoritative. The current publisher only marks rows `not_verified_against_sui`; it does not independently verify transactions. Keep PostgreSQL until archived counts and sampled records are checked.

The serializer itself does not read or upload records. The publisher reads the existing `casino_rounds` and, only when selected, `live_chat_messages` tables; it leaves those tables unchanged.