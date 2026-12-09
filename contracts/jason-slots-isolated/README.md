# JASON Slots — isolated package lineage

This is a fresh package lineage, not an upgrade of the original slots package.
Version 1 is published at `0x6aab91065da794ec6f9bd2c3fa1a0103b5eb27a39c6976172309501a07c20c8e`;
its `SlotHouse`, `SlotCommitment`, `AdminCap`, and payout object types have a
new origin, so the old v1/v2 packages cannot accept its objects.

Version 1 has a fail-closed public `reveal_slot_spin` stub and corrected 11%
Afterburn/Sunforge virtual stake. Compatible version 2 is published at
`0x738b4e99fcbf465da573705967488f67ff4b390527222ef11488cc58f721e7bb`.

**Mainnet v2 is not ready for funding or activation.** Its live ABI exposes
`reveal_slot_spin_safe` as a public entrypoint. The local source makes safe
reveal transaction-only, but the live package's `COMPATIBLE` upgrade policy
rejects that public-to-private ABI change (`IncompatibleUpgrade`). The older v2
package also remains callable after any upgrade. Keep both Houses empty and
paused; safe play needs a new package/type lineage for new Houses, not a simple
visibility change on this lineage.

The local source now checks locked obligations plus the maximum-bet payout cap
and fee before unpausing. This change is not present in the published v2
package; do not treat a local source update as a live safety fix or publish an
in-place v2 update.

The new package's AdminCap is
`0xa10de64a2182f52a4e5164b51495e4e110084f7261a3bc87d1ef8d0ef8fd764c`; its
UpgradeCap is
`0x73e709cd4c13f2573dd40aa5fde4d7aee3e0be914d82ec96c50d7628e38d0086`.
Both capabilities are owned by the admin address. The new SUI House is
`0x7a421452ecfd25eb48fcb0b789beaf994aaa860f07ae32428a3f1f2045b5dc7e` and the
new JASON House is
`0x157ec730e2f2c4705b1d0247ae669b6c5a4961233065b2b9c4e239e961ea9515`. Both
were verified at round 0, paused, and empty with no locked reserve. Do not fund
or unpause them without a separate explicit decision.

The isolated upgrade script now defaults to a read-only simulation. It never
converts address balance into a spendable coin automatically; `--execute` is a
separate explicit step and still requires the admin signer.
