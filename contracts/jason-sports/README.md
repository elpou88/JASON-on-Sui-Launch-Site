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
- `settle_offer<T>` consumes a filled offer and pays the entire escrow to the
  winning side. Only the publisher-controlled `SettlementCap` can authorize
  the result.
- `cancel_offer<T>` lets the maker cancel an untouched offer.
- `expire_offer<T>` is permissionless after the unfilled expiry deadline and
  refunds the maker.
- Every create, accept, settle, cancel, and expiry emits a public audit event.
- The browser must never hold `SettlementCap`, an `UpgradeCap`, or any private
  key. The settlement authority belongs in multisig or timelocked custody.

## Build and test before publish

From this directory:

```sh
sui move build
sui move test
```

The repository currently does not contain a Sui CLI or a published sports
package ID. Do not point the web app at an invented package ID. Publish to
testnet first, exercise two independent wallets and every failure path, then
publish/upgrade to mainnet only after the Move package and settlement
authority have been independently reviewed.

After a real publish, record the package ID and the `SettlementCap` owner in
the deployment notes, then configure:

```sh
VITE_JASON_SPORTS_NETWORK=mainnet
VITE_JASON_SPORTS_PACKAGE_ID=<PUBLISHED_PACKAGE_ID>
VITE_JASON_SPORTS_JASON_COIN_TYPE=0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP
```

The web app must verify the published package/module ABI before enabling live
offer creation or acceptance. The ESPN feed is data discovery only; it is not
an oracle and cannot sign or settle a bet.