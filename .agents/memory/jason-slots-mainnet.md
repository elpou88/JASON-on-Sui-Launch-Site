---
name: JASON slots mainnet deployment
description: Live ABI and type-origin checks required before activating standalone slots Houses.
---

A v2 label is not enough to identify a Slots deployment: legacy Slots v2 and isolated Slots v2 are separate type lineages. The legacy v2 safe-reveal entrypoint is private, while the currently published isolated v2 safe-reveal entrypoint is public. Houses created in the isolated lineage cannot be used by the legacy package.

**Why:** A live Sui GraphQL check showed that the two v2 packages have different entrypoint visibility and cannot consume each other's House objects. Treating their shared version label as one deployment obscures which fix is actually live.

**How to apply:** Verify each package lineage, live function visibility, and House type origin before any wallet call. Do not infer that a fix in one lineage applies to the other; keep activation locked until the exact House-compatible package passes controlled test deployment and real-wallet preview review.
