---
name: Sui live object reads
description: Which public Sui data service to use when checking live casino House state.
---

Use Sui GraphQL to inspect live object content such as a casino House's `paused`, `vault`, and `round` fields. The public fullnode JSON-RPC endpoint may return a method-deprecated error; the app's gRPC client remains appropriate for wallet-oriented reads and transaction preparation.

**Why:** A JSON-RPC probe failed because public fullnodes no longer expose that method, while the same object state was available through the configured public GraphQL endpoint.

**How to apply:** Verify the live object on the configured network before changing UI pause guards or claiming a House is playable; distinguish `paused: false` from sufficient vault liquidity.