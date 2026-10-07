---
name: Casino admin stake changes
description: The user's preferred workflow for changing main-casino wager limits.
---

For this product, make casino House max-stake changes available through the private `/admin` area and have the connected wallet that owns the package AdminCap authorize the on-chain transaction. Do not treat a request to change the admin control as authorization to sign and send the transaction from the agent session. Keep the Slots package distinct from the casino House controls.

**Why:** The user clarified on 2026-10-07 that they wanted an admin-panel control so they could change casino House stakes themselves, rather than having the agent submit a transaction directly.

**How to apply:** For casino max-stake requests, ensure `/admin` has a control for the relevant SUI or JASON House, show its live reserve and payout settings, simulate the proposed update, and leave final signing to the connected AdminCap wallet.
