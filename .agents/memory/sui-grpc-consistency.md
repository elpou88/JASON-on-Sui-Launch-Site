---
name: Sui gRPC consistency
description: Mainnet follow-up transactions can receive stale owned-object references immediately after a successful mutation.
---

After mutating a shared House or owned AdminCap on Sui mainnet, wait for the updated object version and digest to be visible through gRPC before building the next transaction. Use explicit shared-object references with the House's initial shared version.

**Why:** A finalized transaction can be visible in transaction history while a subsequent gRPC object lookup still returns the previous AdminCap version. Submitting that stale reference is rejected by validators even though the prior transaction succeeded.

**How to apply:** Poll the AdminCap until its version/digest is stable, poll the House until its expected state is visible, then construct the dependent transaction. Retry stale-reference errors only after rebuilding from fresh refs.