---
name: Casino result reveal
description: The casino contract pays atomically with the confirmed play transaction; the browser must stage the verified Move outcome before opening payout presentation.
---

The wallet settlement cannot be delayed by browser UI because the Move play entrypoint transfers the payout in the same confirmed transaction. Keep the user-facing result flow separate: validate the PlayEvent first, reveal the game outcome, then show the payout summary.

**Why:** Showing only the payout modal makes additive games appear to pay before the player sees whether the round won, even when the on-chain settlement is correct.

**How to apply:** Any new one-shot game must use the shared verified-result reveal state and exact outcome bounds before setting the final settlement/modal state.