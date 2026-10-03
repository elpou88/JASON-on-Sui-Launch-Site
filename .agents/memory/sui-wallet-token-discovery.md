---
name: Sui wallet token discovery
description: Cross-wallet fungible-token reads must separate aggregate balance from spendable coin-object discovery.
---

Read the aggregate balance directly for display and token eligibility, but distinguish `addressBalance` from `coinBalance` for SUI gas checks. The Sui SDK can source gas from address balance when it covers the transaction budget, otherwise it falls back to spendable `Coin<SUI>` objects. Do not block a transaction just because `listCoins` returns no SUI coins.

**Why:** A wallet can hold funds entirely in Sui address balance with no nonzero coin objects. Coin-only checks incorrectly report the wallet as unfunded and disable otherwise simulatable transactions.

**How to apply:** Use `getBalance` totals for asset eligibility. For gas, allow when address balance covers the gas budget or verify that spendable coin objects do; leave SDK gas selection automatic so it can use address balance first and coin objects as fallback. Use `tx.coin()` for fungible inputs rather than fabricating object references.