---
name: Casino wallet-preview mitigation
description: Why the casino frontend must remain paused until the published settlement flow prevents selective signing.
---

The casino browser must fail closed while a wallet can preview a random outcome and reject/retry the same settlement. Commit/reveal alone does not remove that veto when randomness is drawn during a player-controlled reveal; a separate payout claim protects transfer timing but does not prevent outcome selection. A non-public transaction entrypoint blocks composable Move wrappers, but direct wallet simulation can still reveal outcomes. Randomness must be fixed and settlement made irrevocable before the participant can preview it, or an independent settlement mechanism must guarantee the outcome is applied. Permissionless expiry bounds the retry window but does not prevent selective retries before expiry.

**Why:** A deployed entrypoint can be payout-unsafe even when its name and result events look correct. The live Slots v2 safe-reveal ABI was public, and a participant could still withhold a player-controlled reveal after preview. ABI presence proves callable names, not fairness or irrevocable settlement.

**How to apply:** Keep all frontend wager handlers guarded, including SUI/JASON slots, one-shot rounds, Blackjack sessions, and shared Blackjack actions. Verify live visibility and settlement behavior, then test whether a real wallet can inspect and veto a result or retry a commitment. Do not enable wagers merely because the package has commit/reveal, a separate claim, or an expiry path.

The unified casino-and-slots package must use one shared House object with separate typed SUI and JASON balances and reserves. Keep commit and reveal as separate finalized transactions; the app may present one Play flow, but must not combine random settlement into one PTB.

The requested unified package includes Poker and shared-game modules while preserving their player-to-player escrow model. Sports remains in its existing package.