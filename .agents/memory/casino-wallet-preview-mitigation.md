---
name: Casino wallet-preview mitigation
description: Why the casino frontend must remain paused until the published settlement flow prevents selective signing.
---

The casino browser must fail closed while a wallet approval can expose a random payout before the player signs. A player who can reject simulated losses and approve simulated wins has an unfair selection advantage; result-reveal UI after confirmation cannot fix that. This applies to one-shot rounds, commit/reveal, owned Blackjack sessions, V1 shared tables, and V2 shared tables. Every random settlement path needs a payout-neutral result transaction plus a separate claim, with permissionless expiry where commitments can remain locked.

**Why:** A deployed entrypoint can be payout-unsafe even when its name and result events look correct: the wallet simulates direct token transfers from Blackjack stand/table actions just as it simulates a direct single-round win. ABI presence proves callable names, not transfer behavior. The safe mitigation is to create no wager transaction until every published random-action path separates result settlement from payout transfer.

**How to apply:** Keep all frontend wager handlers guarded, including SUI/JASON one-shot rounds, Blackjack sessions, and shared Blackjack actions. Re-enable only after the upgraded package and wallet flow are verified against the published ABI and a real wallet shows no payout delta before the separate claim approval. A rejected reveal must not imply a refund; the commitment remains locked until expiry.

The unified casino-and-slots package must use one shared House object with separate typed SUI and JASON balances and reserves. Keep commit and reveal as separate finalized transactions; the app may present one Play flow, but must not combine random settlement into one PTB.

The requested unified package includes Poker and shared-game modules while preserving their player-to-player escrow model. Sports remains in its existing package.