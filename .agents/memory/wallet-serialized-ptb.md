---
name: Wallet serialized PTBs
description: Some Sui wallet extensions reject valid generic Move PTBs when asked to reconstruct unresolved objects themselves.
---

When a valid Sui transaction uses generic `Coin<T>` inputs, shared framework objects, or other objects that a wallet preview must resolve, pre-resolve it with the app's network client and pass the serialized transaction JSON to dApp Kit.

**Why:** A live mainnet simulation can accept the same PTB while a wallet extension fails earlier with an encoded `invalid object_type` error during its own reconstruction step.

**How to apply:** Build and validate the PTB with the same client used for balance checks, call `tx.toJSON({ client })`, and pass that string to `signAndExecuteTransaction`; keep final on-chain confirmation checks after signing.