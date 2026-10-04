---
name: Slot result presentation
description: How confirmed slot results should be revealed and explain payouts in the JASON Sui arcade.
---

When a slot round resolves, show the confirmed symbols and winning lines in the base machine, and stop all spinning as soon as the confirmed result is available. Keep bonus events secondary, but automatically expand the confirmed bonus sequence after a trigger so the bonus payout is explained by its individual outcomes. Present the base payout, bonus payout, gross payout, stake, contract fee, net game result, and claim state together.

**Why:** The user reported that reels kept spinning after confirmation and that an unexplained bonus payout looked wrong when the bonus plays were hidden.

**How to apply:** A pending unrevealed round must stay visibly locked without showing an outcome. Once a reveal is confirmed, render the event grid directly rather than depending on a reel transition to finish. Show bonus details only for a confirmed trigger, keep payout arithmetic tied to confirmed contract fields, and do not change settlement or imply a wallet transfer before the separate claim.