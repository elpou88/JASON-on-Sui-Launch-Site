---
name: Sui object package lineage
description: How frontend validation should handle Move objects created by intermediate published versions.
---

Sui upgrades add a new callable package ID; they do not revoke prior package versions. Compatible older and newer packages may both act on shared objects whose type origin is retained. Validate upgraded Move object types against the strict lineage: current published ID, original ID, and verified intermediates. Do not accept arbitrary package IDs just because module and struct names match.

**Why:** Sui objects created before later package upgrades can retain the published package address from the version that created them, and old package code remains callable. Type lineage validation must not be confused with choosing the package ID used for new calls.

**How to apply:** Target only the newest approved package ID for calls; keep verified original/intermediate IDs only for object type checks. For additive structs, include each defining package ID reported by on-chain type-origin metadata. To isolate code versions, create a fresh type lineage and migrate to new objects; package upgrades alone cannot do this.

For Sui GraphQL history checks, `package(address: originalId)` may resolve to the latest package version in that lineage; pass an explicit `version` when inspecting older code. Objects and events can still use the original type-origin address. Event connections are limited to 50 items per page.

**Why:** A legacy Slots review showed the original package address resolving to v2, while the live House and commitment retained v1-origin types; requests over 50 events were rejected.

**How to apply:** Read the live object's type first, query the exact package version by address and version, and paginate event history in batches of 50 or fewer.