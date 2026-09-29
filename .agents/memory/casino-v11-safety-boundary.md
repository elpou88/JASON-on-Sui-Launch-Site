---
name: Live v11 casino safety boundary
description: The distinction between frontend v11 routing, claim-safe browser flows, and the still-pending on-chain vault reserve guard.
---

Mainnet casino calls must use the verified v11 package ID. Single-round casino, Blackjack, and shared Blackjack flows are only browser-safe when settlement creates a separate owned payout claim; Poker's published direct-transfer settlement must remain locked.

**Why:** A frontend can point at v11 and still expose an unsafe published entrypoint. Also, a Move source change does not protect the live vault until the package is upgraded and its ABI and behavior are verified.

**How to apply:** Keep v11 target enforcement and fail-closed browser guards. Treat any source-only withdrawal reserve change as pending until the live package upgrade, ABI check, dry run, and real-wallet preview verification are complete.

The mainnet browser must keep the one-transaction `play_*_round_claimable` rail disabled, even if an old deployment variable tries to enable it; use commit/reveal with a separate payout claim instead.

**Why:** The retired v10 flow can continue submitting claimable rounds from a stale browser or cached deployment even when the configured package target has moved forward.

**How to apply:** Treat `VITE_JASON_CASINO_CLAIMABLE_PLAY_ENABLED` as non-authoritative on mainnet. It may only opt in explicitly configured non-mainnet environments after their ABI and wallet-preview checks pass.