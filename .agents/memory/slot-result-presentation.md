---
name: Slot result presentation
description: How confirmed slot results should be revealed and explain payouts in the JASON Sui arcade.
---

When a slot round resolves, visibly spin during the pending transaction, then animate the confirmed symbols into the machine and stop on the exact 5×3 event grid. Keep bonus events secondary, but automatically expand the confirmed bonus sequence after a trigger so the bonus payout is explained by its individual outcomes. Present the base payout, bonus payout, gross payout, stake, contract fee, net game result, and claim state together.

**Why:** The user reported both reels spinning after confirmation and an abrupt static-result swap that did not feel like a reel landing; hidden bonus plays also made bonus payouts look unexplained.

**How to apply:** A pending unrevealed round must stay visibly locked without showing an outcome. After confirmation, use a bounded reel-landing animation that cannot spin indefinitely and ends on the event grid. Show bonus details only for a confirmed trigger, keep payout arithmetic tied to confirmed contract fields, and do not change settlement or imply a wallet transfer before the separate claim.