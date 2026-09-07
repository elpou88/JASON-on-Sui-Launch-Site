---
name: Sui gRPC consistency
description: Mainnet follow-up transactions can receive stale owned-object references immediately after a successful mutation.
---

After mutating a shared House or owned wallet coin on Sui mainnet, wait for the updated object version and digest to be visible through gRPC before building the next transaction. For fungible-token wagers, use the freshly listed coin objects as the exact spendable set; aggregate balance is only advisory when the two reads disagree. Use explicit shared-object references with the House's initial shared version. If submission times out, do not rebroadcast blindly: check sender history, the emitted event, and the created object because transaction-by-digest lookup can lag.

With `@mysten/sui` 2.27, gRPC transaction events requested with `include.events` expose normalized Move fields on `event.json`; do not depend on JSON-RPC-only `parsedJson`.

**Why:** A finalized transaction can be visible in transaction history while a subsequent gRPC object lookup still returns the previous AdminCap or coin state. Submitting stale references can be rejected by validators even though the prior transaction succeeded, while wallet previews can show only one stale coin's amount.

**How to apply:** Poll owned objects until their version/digest is stable, set an explicit gas budget, and construct the dependent transaction only from the verified coin set. Retry stale-reference errors only after rebuilding from fresh refs.