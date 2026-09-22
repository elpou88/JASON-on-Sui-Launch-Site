---
name: Sui wallet token discovery
description: Cross-wallet fungible-token reads must separate aggregate balance from spendable coin-object discovery.
---

Read the aggregate balance directly for display and eligibility. Use owned `Coin<T>` objects only when constructing a transaction, because wallet/browser transports can lag or disagree on filtered coin indexing. Normalize the owner address and full Move type before both queries.

**Why:** A wallet can own JASON on-chain while `listCoins` temporarily returns an empty page. Treating that page as a zero balance makes the behavior appear wallet-specific and blocks users who actually hold the token.

**How to apply:** Keep balance UI backed by `getBalance`; fall back to an unfiltered owned-object scan for signing; never fabricate a coin object when only the aggregate balance is available.