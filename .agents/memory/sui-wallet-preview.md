---
name: Sui wallet approval previews
description: Why wallet approval screens can show a different token amount than the exact casino wager.
---

Sui wallet approval UIs may display the simulated post-transaction balance delta rather than the coin amount supplied to the Move entrypoint. A winning wager can therefore appear as a positive net token change after the stake is returned and the gross payout is credited.

**Why:** The casino transaction splits the exact wager before calling Move, but the wallet preview also accounts for the contract's random settlement and can show the resulting net change.

**How to apply:** Keep the UI's exact contract input separate from the wallet preview, explain the distinction before signing, and verify the signed transaction input plus `PlayEvent` for the authoritative stake and payout.