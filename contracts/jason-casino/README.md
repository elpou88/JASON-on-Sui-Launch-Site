# Jason Casino / Sui Move

This package is the on-chain settlement layer for the Jason Labs casino. The current published mainnet version is **v2**. The browser must have the package, shared House, and shared RevenueConfig IDs configured for the same network before it can submit a round.

## Contract guarantees

- Outcomes are generated inside Move with Sui's protocol `Random` object. The browser never supplies a roll, wheel slot, reel, payout, or settlement result.
- The shared `House` owns a native SUI vault. Winning payouts are split from that vault in the same transaction; there is no balance table or Firebase credit ledger.
- Bets are bounded by on-chain minimum/maximum limits. Payouts are bounded by both configured limits and an immutable maximum.
- `AdminCap` gates funding, withdrawals, pause/unpause, limit changes, and creation of the RevenueConfig. Never place it in a browser, server environment variable, or single hot wallet.
- Treasury withdrawals require the shared House to be paused first, preventing an operator from draining payout liquidity while rounds are active.
- `play_with_revenue` charges exactly 250 true basis points (2.5%) of every stake, calculated with integer MIST arithmetic, and transfers that fee atomically to the package-fixed revenue address `0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`.
- A failed or underfunded payout or fee transfer aborts the whole transaction, so the stake is not silently accepted without settlement.
- `PlayEvent`, `RevenueEvent`, and `HouseWithdrawalEvent` provide public audit trails for games, fees, and treasury withdrawals.

## Build and publish

Run these commands from this directory with a current Sui CLI:

```sh
sui move build
sui move test
sui client switch --env mainnet
sui client upgrade --upgrade-capability <UPGRADE_CAP_ID> --gas-budget 100000000 .
```

After the initial publish, record the package ID, shared `House` object ID, `AdminCap`, and `UpgradeCap`. After upgrading to v2, create exactly one shared RevenueConfig with the AdminCap:

```sh
sui client call --package <PACKAGE_ID> --module casino --function create_revenue_config \
  --args <ADMIN_CAP_ID> --gas-budget 100000000
```

The v2 RevenueConfig hardcodes the recipient and 2.5% fee in Move bytecode. Do not accept a browser-supplied fee or recipient. Fund the House only after the package and payout policy have been reviewed:

```sh
sui client call --package <PACKAGE_ID> --module casino --function deposit \
  --args <HOUSE_ID> <SUI_COIN_ID> <ADMIN_CAP_ID> --gas-budget 100000000
```

Set the frontend variables:

```sh
VITE_JASON_CASINO_NETWORK=testnet
VITE_JASON_CASINO_PACKAGE_ID=<PACKAGE_ID>
VITE_JASON_CASINO_HOUSE_ID=<HOUSE_ID>
VITE_JASON_CASINO_REVENUE_CONFIG_ID=<REVENUE_CONFIG_ID>
```

For the current mainnet deployment, the package and shared object IDs are recorded in the deployment runbook, not in frontend source. The House must remain paused or unconfigured until it has enough liquidity for the maximum advertised payout plus the 2.5% fee on each wager.

## Upgrade and release controls

Sui returns an `UpgradeCap` to the publisher. Keep that object under a multisig or timelock, not a browser wallet. Publish upgrades with the compatible/additive policy only after:

1. `sui move build` and `sui move test` pass.
2. A fresh testnet deployment is exercised with a funded test vault.
3. The package bytecode and Move source are reviewed and independently audited.
4. The upgrade transaction and exact package digest are recorded for the community.
5. The House is paused during any migration or parameter change.
6. AdminCap and UpgradeCap are held by separate multisig or timelock custody before funding.

An upgrade capability is not a substitute for an audit. Mainnet wagering should not be enabled from this repository until the package has an independent Move review, treasury custody, jurisdiction review, and a verified deployment.