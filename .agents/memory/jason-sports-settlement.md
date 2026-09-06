---
name: JASON sports settlement
description: Boundary between ESPN fixture discovery and real mainnet sports betting.
---

The JASON sports desk uses ESPN only for upcoming fixture discovery. It must not import SuiBets branding or API assumptions, invent live offers, or submit a sports wallet transaction until the dedicated JASON-owned sports escrow package, published mainnet package ID, settlement authority, and market source are all live.

**Why:** The imported project contains a deployed JASON casino contract; the separate sports escrow source now exists but has not been published or independently reviewed. Sending a casino transaction for a sports selection would be misleading and unsafe.

**How to apply:** Keep the sports UI mainnet-oriented and wallet-aware, but fail closed on live sports actions. When the JASON sports rail is deployed, add its explicit package/object configuration, published ABI verification, offer freshness checks, transaction builder, and settlement confirmation before enabling the action.