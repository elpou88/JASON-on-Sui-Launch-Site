---
name: Sui address-balance withdrawal tooling
description: How to create a spendable SUI gas coin when the pinned upgrade CLI cannot parse current withdrawal PTB syntax.
---

An address balance is not a spendable `Coin<SUI>`. The SDK can materialize it with `Transaction.coin({ type: "0x2::sui::SUI", balance, useGasCoin: false })`, then transfer that result back to the same address. Simulate this self-transfer with an existing owned gas coin and verify the amount, recipient, created coin, and gas cost before execution. An unused `Transaction.withdrawal()` input plus empty gas payment returned `InsufficientGas` for a package-publish PTB; do not assume address-balance gas works for every transaction.

**Why:** Upgrade tooling must stay pinned to the package's recorded release, while address-balance PTB syntax and network support may lag in CLI/docs. Mixing the latest CLI into an upgrade can create compatibility risk, and the CLI gas-object list does not include address-balance funds.

**How to apply:** For conversion, use the SDK coin intent and an explicitly selected owned gas coin; verify that only the requested amount becomes a new coin owned by the sender. Execute only with approval, wait for the new coin reference, and use that coin for the exact pinned upgrade or publish dry run. For direct address-balance gas, test the complete intended transaction end-to-end in simulation; stop on `InsufficientGas` rather than treating the address balance as a gas coin.