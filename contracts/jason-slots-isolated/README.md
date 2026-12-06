# JASON Slots — isolated package lineage

This package is a fresh deployment candidate, not an upgrade of the original
slots package. Its `SlotHouse`, `SlotCommitment`, `AdminCap`, and payout object
types are defined under a new package origin. Existing v1/v2 packages therefore
cannot accept its objects.

It carries forward the fail-closed public `reveal_slot_spin` stub, the separate
safe reveal entrypoint, and the corrected 11% Afterburn/Sunforge virtual stake.
The browser wager lock must remain enabled until the package, ABI, and new
paused House IDs are verified.

This package has not been published or funded yet. Publishing creates permanent
on-chain code and a new AdminCap/UpgradeCap. Creating the SUI and JASON Houses
creates separate empty, paused objects. Do not fund or unpause them as part of
this deployment.
