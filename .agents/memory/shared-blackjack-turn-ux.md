---
name: Shared Blackjack turn UX
description: Safety and interaction rules for the shared multiplayer Blackjack table.
---

The shared Blackjack table should present one prominent action dock, and it should only render Hit, Stand, or Fold controls when the connected wallet owns the current on-chain turn. Other players should see the active player and a live countdown, not disabled action buttons embedded in their seat cards.

**Why:** Disabled controls inside every seat card made it look like any player could act, while a stale table read could leave a wallet trying to sign an action after the turn had already moved.

**How to apply:** Keep the action dock driven by the parsed shared object, poll more frequently during an active round, and perform a final client-side ownership/phase/deadline check before constructing a transaction. The Move contract remains the final authority.

Shared settlement is atomic on-chain, so every seated observer should poll the table on a live-round cadence through the completed phase. The winner overlay should keep a game-specific fallback image in case the shared payout artwork misses under a routed preview.

**Why:** Non-signing wallets otherwise remained on the previous turn or showed a broken winner image even though the settlement and payout were already finalized.

**How to apply:** Treat phase 2 and its settled seat results as the shared reveal source; keep the normal payout artwork first, with Blackjack and Plinko board fallbacks for routed or stale asset paths.

The shared Blackjack object exposes ranks but not suits, so card visuals should emphasize rank hierarchy and table context without implying suit data that was never provided by the contract.

**Why:** A more realistic card face improves legibility, but fabricated suits would make the UI communicate unsupported game state.

**How to apply:** Use rank-forward face cards with clear dealer/player styling, and keep the seat hand tray compact enough for multiple ranks.