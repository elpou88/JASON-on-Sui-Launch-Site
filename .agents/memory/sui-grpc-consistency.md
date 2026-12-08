---
name: Sui gRPC consistency
description: Mainnet follow-up transactions can receive stale owned-object references immediately after a successful mutation.
---

After mutating a shared House or owned wallet coin on Sui mainnet, wait for the updated object version and digest to be visible through gRPC before building the next transaction. For fungible-token wagers, use the freshly listed coin objects as the exact spendable set; aggregate balance is only advisory when the two reads disagree. Use explicit shared-object references with the House's initial shared version. If submission times out, do not rebroadcast blindly: check sender history, the emitted event, and the created object because transaction-by-digest lookup can lag.

With `@mysten/sui` 2.27, gRPC transaction events requested with `include.events` expose normalized Move fields on `event.json`; do not depend on JSON-RPC-only `parsedJson`. After publishing a package, snapshot and diff `listOwnedObjects` to find its new AdminCap and UpgradeCap; the execute response may not expose the expected owned-object refs in `effects.created`. Read the package's `previousTransaction` to confirm its publish digest.

**Why:** A finalized transaction can be visible in transaction history while a subsequent gRPC object lookup still returns the previous AdminCap or coin state. Submitting stale references can be rejected by validators even though the prior transaction succeeded, while wallet previews can show only one stale coin's amount. A package publish can also succeed even when `effects.created` is insufficient for post-publish verification; blindly retrying that script risks creating a duplicate package lineage.

**How to apply:** Poll owned objects until their version/digest is stable, set an explicit gas budget, and construct the dependent transaction only from the verified coin set. After a publish, reconcile fresh owned caps and the package object before reporting failure or retrying.