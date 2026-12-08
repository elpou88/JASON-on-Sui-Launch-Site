---
name: JASON slots mainnet deployment
description: Live ABI and type-origin checks required before activating standalone slots Houses.
---

A fresh package or House ID does not prove that the live slots ABI is safe. The current mainnet package still exposes `reveal_slot_spin_safe` as a public entrypoint even though the local source makes it a private entrypoint. The legacy v1 package also remains callable, while the new Houses use a separate type origin.

**Why:** A live Sui GraphQL check found the deployed visibility differs from the local source. Enabling a House before resolving that mismatch could expose wager outcomes to selective retries.

**How to apply:** Verify the live function visibility, package lineage, and House types before any wallet call. Keep activation locked until a compatible package passes controlled test deployment and real-wallet preview review; a frontend pin cannot disable legacy direct calls.
