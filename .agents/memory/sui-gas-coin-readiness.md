---
name: Sui gas coin readiness
description: Distinguish Sui address balances from spendable gas objects before submitting transactions.
---

Sui CLI transaction submission requires at least one spendable owned `Coin<SUI>`; an address balance reported by the newer balance system does not satisfy gas selection.

**Why:** A signer can show a nonzero aggregate SUI balance while `sui client gas <address>` returns no gas coins, causing dry runs and broadcasts to fail with `InsufficientGas`.

**How to apply:** Before a mainnet publish or upgrade, import the signer into an isolated keystore, run `sui client gas <address> --json`, and stop unless `gasCoins` contains a usable object. Fund the address with a normal SUI coin or use an explicit gas object/sponsor.