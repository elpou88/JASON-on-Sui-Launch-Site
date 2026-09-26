---
name: Casino wallet-preview mitigation
description: Why the casino frontend must remain paused until the published settlement flow prevents selective signing.
---

The casino browser must fail closed while a one-transaction random payout can be exposed by wallet approval previews. A player who can reject simulated losses and approve simulated wins has an unfair selection advantage; result-reveal UI after confirmation cannot fix that. The safe staged replacement locks the stake in an owned commitment first, reveals with protocol randomness in a second transaction, and permissionlessly expires unrevealed commitments after a bounded window.

**Why:** The current Move package resolves randomness and payout inside the same transaction, and the published source has no commit/reveal entrypoints. The urgent safe mitigation is to create no wager transaction until a verified on-chain flow separates commitment from reveal/settlement.

**How to apply:** Keep all frontend wager handlers guarded, including SUI/JASON one-shot rounds and shared Blackjack actions. Re-enable only after the upgraded package and wallet flow are verified against the published ABI and tested for neutral pre-approval previews. A rejected reveal must not imply a refund; the commitment remains locked until expiry.