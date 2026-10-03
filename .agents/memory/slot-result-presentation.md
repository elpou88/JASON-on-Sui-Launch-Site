---
name: Slot result presentation
description: How confirmed slot results should be revealed and explain payouts in the JASON Sui arcade.
---

When a slot round resolves, animate the reels during the commit/reveal transactions and land the confirmed symbols and winning lines on the machine. Keep bonus events secondary and collapsed by default; do not replace the normal result with a full-size bonus splash. Present gross payout, stake, contract fee, net game result, and claim state together so a partial return is not mistaken for a profit.

**Why:** The user said separate win/bonus imagery looked bad, expects the normal reels to visibly spin and stop when transactions finish, and wants the result and payout to be clear.

**How to apply:** Spin only while a commit or reveal transaction is active; once the reveal is confirmed, stop on its event grid and paylines. A pending unrevealed round must stay visibly locked without showing an outcome. Show bonus details only for a confirmed trigger, and keep payout arithmetic tied to confirmed contract fields. Do not change settlement or imply a wallet transfer before the separate claim.