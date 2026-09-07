---
name: Wallet serialized PTBs
description: Some Sui wallet extensions reject valid generic Move PTBs when asked to reconstruct unresolved objects themselves.
---

When a valid Sui transaction uses generic `Coin<T>` inputs, shared framework objects, or other objects that a wallet preview must resolve, build it with the app's gRPC client first, reconstruct it with `Transaction.from(bytes)`, and pass that resolved transaction to dApp Kit. `toJSON({ client })` in Sui SDK 2.x can preserve `UnresolvedObject` inputs.

**Why:** A live mainnet simulation can accept the same PTB while a wallet extension fails earlier with an encoded `invalid object_type` / `invalid datatype` error during its own reconstruction step.

**How to apply:** Build and validate the PTB with the same gRPC client used for balance checks, reconstruct from the returned BCS bytes, and pass the resolved `Transaction` to `signAndExecuteTransaction`; keep final on-chain confirmation checks after signing.