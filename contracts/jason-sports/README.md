# JASON Sports / Sui Move

This is a separate P2P sports escrow package for JASON. It does not extend or
reuse the casino House, and it does not depend on SuiBets. The same generic
contract supports native SUI and the JASON coin by making the escrow currency
part of the on-chain `Offer<T>` type:

- `Offer<0x2::sui::SUI>` — native SUI offers
- `Offer<0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP>` — JASON offers

## Contract behavior

- `create_offer<T>` escrows the maker stake in a shared offer and stores the
  ESPN event ID, teams, league, sport, market, prediction, odds, match time,
  expiry, and exact taker stake requirement.
- `accept_offer<T>` requires a different wallet and the exact taker amount.
  The offer object type prevents a SUI coin from filling a JASON offer.
- `settle_offer<T>` consumes a filled offer, deducts the fixed 2.5% fee from
  the matched pot, transfers that fee to the package-fixed JASON revenue
  recipient, and pays the remainder to the winning side.
- Settlement requires a valid Ed25519 signature from the public key stored in
  the shared `OracleConfig`. The signed payload is the Blake2b-256 digest of
  `JASON_SPORTS_SETTLEMENT_V1 || offer_id || outcome || match_start_ms`.
  Consuming the offer prevents signature replay.
- Only the publisher-controlled `SettlementCap` can change the oracle public
  key. Keep it in multisig or timelocked custody; it must never reach the
  browser.
- `cancel_offer<T>` lets the maker cancel an untouched offer.
- `expire_offer<T>` is permissionless after the unfilled expiry deadline and
  refunds the maker.
- `RevenueConfig`, `OracleConfig`, settlement events, and revenue events are
  created/discoverable on-chain during package initialization. The fee is
  fixed at 250 basis points and the recipient is fixed in package bytecode.
- Every create, accept, settle, cancel, and expiry emits a public audit event.
- The browser must never hold `SettlementCap`, an `UpgradeCap`, or any private
  key. The settlement authority belongs in multisig or timelocked custody.

## House-Funded Sportsbook & Markets (v2 candidate source)

The local Move source extends the package with an operator-priced House rail while
keeping all P2P `Offer<T>` and `AccumulatorOffer<T>` paths intact:

- Markets: `match_winner` (0 = Home, 1 = Away, 2 = Draw) and soccer-only
  `total_goals_1_5` (0 = Under 1.5 Goals, 1 = Over 1.5 Goals).
- `HouseMarketBook`: operator-managed shared board of active lines and prices
  (`set_house_market_line`, `set_house_market_book_paused`). Players never supply
  House odds; each `HouseBet<T>` snapshots its legs and odds at placement.
- `HouseBank<T>`: separately accounted SUI and JASON bankrolls with `max_bet`,
  `max_liability`, `locked_liability`, and `paused` controls. Withdrawals are
  restricted to unencumbered funds (`vault - locked_liability`) while paused.
- `place_house_bet<T>` (single) and `place_house_accumulator<T>` (2–10 unique
  events, combined odds capped at 100x / `1_000_000` bps).
- `settle_house_bet<T>`: verifies Ed25519 signature over Blake2b-256 of
  `JASON_SPORTS_HOUSE_BET_SETTLEMENT_V1 || bet_id || bcs(outcomes)`, deducts
  the 2.5% fee from gross profit on wins, releases `locked_liability`, and
  consumes the `HouseBet<T>` object.
- `void_house_bet<T>`: verifies Ed25519 signature over Blake2b-256 of
  `JASON_SPORTS_HOUSE_BET_VOID_V1 || bet_id || bcs(void_leg_index) || void_reason || bcs(match_start_ms) || event_id`,
  releases `locked_liability`, and refunds the full stake.
- `cancel_house_bet<T>`: lets the bettor cancel before the earliest kickoff.

## Server settlement worker

The root Railway server contains a disabled-by-default settlement worker. It
discovers `OfferAcceptedEvent` records through Sui GraphQL, reads the filled
offer before acting, fetches the exact ESPN event, requires a completed final
state with both scores and matching teams, and requires the same result in two
separate hourly observations. It then verifies the on-chain `OracleConfig` and
`RevenueConfig`, simulates `settle_offer`, signs the canonical payload, and
submits the transaction from a funded backend gas wallet.

Enable it only after custody and testnet validation:

```sh
JASON_SPORTS_SETTLEMENT_ENABLED=true
JASON_SPORTS_ORACLE_PRIVATE_KEY=<Sui Ed25519 bech32 secret>
JASON_SPORTS_SETTLEMENT_PRIVATE_KEY=<separate funded Sui Ed25519 bech32 secret>
JASON_SPORTS_SETTLEMENT_INTERVAL_MS=3600000
JASON_SPORTS_SETTLEMENT_CONFIRMATIONS=2
```

The oracle key must match the public key already stored in the shared
`OracleConfig`. The settlement key is only used to pay gas and submit the
transaction. Private keys must be Railway secrets, never browser build
variables or chat messages. The status endpoint is
`/api/sports/settlement-status`; it intentionally never reports key material.

## Build and test before publish

From this directory:

```sh
sui move build
sui move test
```

The repository does not contain a published sports package ID. Do not point
the web app at an invented package ID. Publish to testnet first, configure the
oracle key, exercise two independent wallets and every failure path, and
verify the exact fee transfer and signature rejection cases. Publish/upgrade
to mainnet only after the Move package and oracle custody have been
independently reviewed.

After a real publish, record the package ID, shared `OracleConfig`,
`RevenueConfig`, and the `SettlementCap` owner in deployment notes. Configure
the frontend only after the live ABI and object types have been verified:

```sh
VITE_JASON_SPORTS_NETWORK=mainnet
VITE_JASON_SPORTS_PACKAGE_ID=<PUBLISHED_PACKAGE_ID>
VITE_JASON_SPORTS_JASON_COIN_TYPE=0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP
```

The web app must verify the published package/module ABI and both shared
configuration object types before enabling live offer creation or acceptance.
The ESPN feed is data discovery only; it is not an oracle and cannot sign or
settle a bet. An oracle service must sign the canonical payload described
above with the key configured in `OracleConfig`.

## Confirmed mainnet v1 deployment

The sports package was published on Sui mainnet with Sui CLI `1.79.0`:

- Package ID: `0xec6d86145fb802d0ef2a4baf7eb7b4a7305a73ddf5eb2596355644ea5349e690`
- Publish transaction: `2QnrSRnC6e4oi91xZY7rLVCEKmfdudSEKCnAYxrEg4VK`
- UpgradeCap: `0x4b7b8f21cea15395bf89ed15597dcf9825875726a80cbd6f6c90fc0918159f3d`
- SettlementCap: `0x5035dbcf56ea7ab50de5f1bda96e81fa893de1de0b0c8225aa9bd538b8dfd954`
- Shared RevenueConfig: `0x963aae333484d5e5f193c1d04c86ce24279448569e831298a15178250ba71a56`
- Shared OracleConfig: `0xc1b87bf6029751e9f7cbd29c6af6ba7c2ef95840a422be1a9a2fd19da1779a99`
- UpgradeCap and SettlementCap owner: `0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`
- Oracle key configuration transaction: `2kxdCzsJ1FHuF7bLcY6fZgt3RU8CaVFenwnQwk8GMhrg`
- Configured oracle public key: `be43eaf76d4b6777d5afb13020ffd71ce0114f16c8e3d82f4637f3ac51d4d6f1`

The package is published but wagering remains fail-closed until the shared
OracleConfig and RevenueConfig are verified by the frontend. The configured
oracle key is currently the admin key by explicit operator choice; move it to
separate oracle custody before production wagering. The frontend must verify
the live ABI and configuration objects before enabling live offer creation or
acceptance.