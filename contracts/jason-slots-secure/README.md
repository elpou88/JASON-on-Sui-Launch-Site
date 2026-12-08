# JASON Slots — secure package lineage

This package starts a fresh Move type lineage. It reuses the verified five-game
rules but defines new `SlotHouse`, `SlotCommitment`, `AdminCap`, and payout
types. The published isolated v2 package cannot accept these new House objects.

`reveal_slot_spin_safe` is an `entry` function without `public` visibility, so
wallets can call it as a top-level transaction command but wrappers cannot
compose it and selectively abort. Keep the old isolated v2 Houses empty and
paused; old package IDs remain callable.

This package is not yet published. Do not enable mainnet wagering, publish,
fund, or unpause any House until the exact package, dependencies, ABI, wallet
preview, reserve requirements, and mainnet transactions are reviewed.
