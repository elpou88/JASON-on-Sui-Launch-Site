# Jason Casino / Sui Move

This package is the on-chain settlement layer for the Jason Labs casino. It is intentionally **testnet-first**: the browser can only submit a real round after `VITE_JASON_CASINO_PACKAGE_ID` and `VITE_JASON_CASINO_HOUSE_ID` are configured for the same network.

## Contract guarantees

- Outcomes are generated inside Move with Sui's protocol `Random` object. The browser never supplies a roll, wheel slot, reel, payout, or settlement result.
- The shared `House` owns a native SUI vault. Winning payouts are split from that vault; there is no balance table or Firebase credit ledger.
- Bets are bounded by on-chain minimum/maximum limits. Payouts are bounded by both configured limits and an immutable maximum.
- `AdminCap` gates funding, withdrawals, pause/unpause, and limit changes. Never place it in a browser, server environment variable, or single hot wallet.
- A failed or underfunded payout aborts the whole transaction, so the stake is not silently accepted without settlement.
- `PlayEvent` records the player, game, outcome, stake, payout, and round for public auditability.

## Build and publish

Run these commands from this directory with a current Sui CLI:

```sh
sui move build
sui move test
sui client switch --env testnet
sui client publish --gas-budget 100000000 .
```

After publishing, record the package ID, the shared `House` object ID emitted during publish, and the `AdminCap` object ID. Fund the house with a deliberately small testnet amount first:

```sh
sui client call --package <PACKAGE_ID> --module casino --function deposit \
  --args <HOUSE_ID> <SUI_COIN_ID> <ADMIN_CAP_ID> --gas-budget 100000000
```

Set the frontend variables:

```sh
VITE_JASON_CASINO_NETWORK=testnet
VITE_JASON_CASINO_PACKAGE_ID=<PACKAGE_ID>
VITE_JASON_CASINO_HOUSE_ID=<HOUSE_ID>
```

## Upgrade and release controls

Sui returns an `UpgradeCap` to the publisher. Keep that object under a multisig or timelock, not a browser wallet. Publish upgrades with the compatible/additive policy only after:

1. `sui move build` and `sui move test` pass.
2. A fresh testnet deployment is exercised with a funded test vault.
3. The package bytecode and Move source are reviewed and independently audited.
4. The upgrade transaction and exact package digest are recorded for the community.
5. The house is paused during any migration or parameter change.

An upgrade capability is not a substitute for an audit. Mainnet wagering should not be enabled from this repository until the package has an independent Move review, treasury custody, jurisdiction review, and a verified deployment.