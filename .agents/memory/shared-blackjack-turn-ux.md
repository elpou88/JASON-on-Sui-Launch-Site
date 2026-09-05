---
name: Shared Blackjack turn UX
description: Safety and interaction rules for the shared multiplayer Blackjack table.
---

The shared Blackjack table should present one prominent action dock, and it should only render Hit, Stand, or Fold controls when the connected wallet owns the current on-chain turn. Other players should see the active player and a live countdown, not disabled action buttons embedded in their seat cards.

**Why:** Disabled controls inside every seat card made it look like any player could act, while a stale table read could leave a wallet trying to sign an action after the turn had already moved.

**How to apply:** Keep the action dock driven by the parsed shared object, poll more frequently during an active round, and perform a final client-side ownership/phase/deadline check before constructing a transaction. The Move contract remains the final authority.