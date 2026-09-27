---
name: Sui address-balance withdrawal tooling
description: How to create a spendable SUI gas coin when the pinned upgrade CLI cannot parse current withdrawal PTB syntax.
---

The pinned Sui CLI may lag the current PTB documentation: `withdrawal(...)` can be treated as a pure string instead of an address-balance input. Use the workspace `@mysten/sui` SDK's `Transaction.withdrawal({ amount })` with `SuiGrpcClient` to simulate and sign the self-transfer, then use the pinned CLI for the package upgrade.

**Why:** Upgrade tooling must stay pinned to the package's recorded release, while address-balance PTB syntax may be documented for a newer CLI. Mixing the latest CLI into an upgrade can create compatibility risk.

**How to apply:** Simulate the SDK PTB with an explicit existing gas coin, verify the transaction only withdraws to the same signer, execute it, wait for the new coin reference, and use that coin for the exact pinned upgrade dry run.