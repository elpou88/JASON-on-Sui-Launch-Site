# JASON Slots — secure package lineage

This package starts a fresh Move type lineage. It reuses the verified five-game
rules but defines new `SlotHouse`, `SlotCommitment`, `AdminCap`, and payout
types. The published isolated v2 package cannot accept these new House objects.

`reveal_slot_spin_safe` is an `entry` function without `public` visibility, so
wallets can call it as a top-level transaction command but wrappers cannot
compose it and selectively abort. Keep the old isolated v2 Houses empty and
paused; old package IDs remain callable.

This package is published on mainnet as package
`0x1dd0fa764455d889a97b962020c089fa47344ae3405824091bebc4a113abfd41`.
Its live ABI confirms `reveal_slot_spin_safe` is a private entrypoint. The
admin and upgrade capabilities are recorded in `Published.mainnet.json`.

The new SUI and JASON Houses are recorded in `Houses.mainnet.json`. Both are
empty, paused, at round zero, and have zero locked reserve. Keep wagering and
the admin controls disabled until limits, reserve requirements, and the wallet
flow are reviewed. Do not fund or unpause either House without separate
approval. The old v2 package remains callable and its Houses must stay empty
and paused.

The source now enforces reserve headroom on-chain before `set_paused(false)`.
The vault must cover all locked obligations plus the maximum-bet payout cap and
fee. This source change has not been published; the live package remains
unchanged until a separately approved deployment.
