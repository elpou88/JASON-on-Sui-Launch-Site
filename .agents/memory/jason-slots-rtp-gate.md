---
name: JASON slots RTP funding gate
description: Preliminary return estimates for the published five-game slots schedule and the production funding condition.
---

Do not fund or unpause the initial JASON slots schedule until its payout math is corrected and independently reviewed. A separate 1,000,000-spin-per-game simulation estimated payout RTP at Afterburn 114.431%, Tidal Vault 83.109%, Sunforge 114.523%, Chronodrift 90.602%, and Jadefire 104.627%. With the 2.5% vault fee, estimated house margins were -16.931%, +14.391%, -17.023%, +6.898%, and -7.127%, respectively. Approximate 95% intervals were about ±0.3 percentage points.

Treat these as warning estimates, not a formal audit: they came from a separate Monte Carlo mirror and still need exact expected-value verification against the published Move rules and independent review.

**Why:** The contract README requires expected-return review before production funding, and the preliminary estimates show player-positive games.

**How to apply:** Before funding or unpausing either house, correct affected schedules, produce reproducible analysis that includes bonus behavior, caps, and fees, obtain independent review, then get approval for the exact onchain transaction bytes.