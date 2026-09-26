---
name: Casino wallet-preview mitigation
description: Why the casino frontend must remain paused until the published settlement flow prevents selective signing.
---

The casino browser must fail closed while a wallet approval can expose a random payout before the player signs. A player who can reject simulated losses and approve simulated wins has an unfair selection advantage; result-reveal UI after confirmation cannot fix that. The current mainnet v8 package exposes staged commit/reveal entrypoints, but its reveal path still transfers winnings in the reveal transaction, so it does not yet satisfy the wallet-preview requirement. The safe replacement needs a payout-neutral reveal plus a separate claim, with permissionless expiry for unrevealed commitments.

**Why:** The deployed reveal entrypoint resolves randomness and transfers the payout inside the same transaction, which the wallet correctly simulates as a positive token delta. ABI presence proves callable names, not transfer behavior. The urgent safe mitigation is to create no wager transaction until the published contract separates commitment, reveal, and payout claim.

**How to apply:** Keep all frontend wager handlers guarded, including SUI/JASON one-shot rounds and shared Blackjack actions. Re-enable only after the upgraded package and wallet flow are verified against the published ABI and a real wallet shows no payout delta before the separate claim approval. A rejected reveal must not imply a refund; the commitment remains locked until expiry.