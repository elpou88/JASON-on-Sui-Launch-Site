---
name: Sui address-balance wagers
description: How fungible wager transactions must consume Sui address balances
---

Use the Sui transaction SDK's `tx.coin({ balance, type })` for fungible wager inputs instead of requiring a discovered `Coin<T>` object. The resolver can withdraw from an address balance, split the exact amount, and return the `Coin<T>` required by published Move entrypoints.

**Why:** Sui aggregate balances can be nonzero while `coinBalance` and owned `Coin<T>` discovery are zero. Treating the aggregate as evidence of a coin object makes affected wallets fail even though the funds are spendable.

**How to apply:** Build the PTB with a current gRPC client before wallet approval so address-balance withdrawals and shared-object versions are concrete. Keep explicit gas checks and verify the resolved withdrawal amount before signing when the flow has a high-value wager.

For the current Sui mainnet client, `tx.withdrawal({ amount })` plus `0x2::coin::redeem_funds` also successfully converted an address-balance SUI withdrawal into a self-owned gas coin when simulated first and executed with `setGasPayment([])`.

**Why:** The upgrade signer had enough aggregate SUI but no sufficiently large owned gas coin; the documented SDK path worked on mainnet despite older SDK text warning that withdrawals were limited to devnet/testnet.

**How to apply:** Treat this as a compatibility-tested fallback, not a guarantee across releases: simulate the exact PTB, withdraw only to the same signer, verify the created coin, and never include unrelated capability or treasury objects.