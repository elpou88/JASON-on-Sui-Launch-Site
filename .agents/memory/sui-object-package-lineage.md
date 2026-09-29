---
name: Sui object package lineage
description: How frontend validation should handle Move objects created by intermediate published versions.
---

Validate upgraded Move object types against a strict, explicit package lineage: current published ID, original ID, and any verified intermediate published IDs. Do not accept arbitrary package IDs just because the module and struct names match.

**Why:** Sui objects created before later package upgrades can retain the published package address from the version that created them. Checking only the current and original IDs can reject a valid shared object and disable the application.

**How to apply:** Keep the current deployment's verified intermediate IDs in the deployment configuration and expose a controlled lineage setting for future upgrades. For additive structs, also include each defining package ID reported by the current package's on-chain type-origin metadata. Preserve fail-closed checks for unrelated packages and validate the object's on-chain fields separately.