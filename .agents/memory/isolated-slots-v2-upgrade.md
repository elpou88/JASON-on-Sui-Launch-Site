---
name: Isolated Slots v2 upgrade boundary
description: Why the live isolated Slots v2 public reveal cannot be fixed by a compatible visibility downgrade.
---

The live isolated Slots v2 package exposes `reveal_slot_spin_safe` as `public entry`, while the local source makes it transaction-only. Mainnet simulation rejects this visibility change under the package's current `COMPATIBLE` policy. Sui's compatible policy preserves existing public function signatures; old package versions also remain callable after upgrades.

**Why:** A normal upgrade cannot revoke the public call surface from the existing package lineage, and keeping the existing House type would leave it reachable through the old package.

**How to apply:** Keep the existing isolated Houses empty and paused. Safe activation requires a fresh package/type boundary and new Houses that old package versions cannot accept.
