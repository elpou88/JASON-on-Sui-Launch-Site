# Standalone mainnet casino release

This release must be a **fresh package publish**, not an upgrade. The old
v10-v12 package lineage remains callable on Sui, so a new House created by an
upgrade is not an isolation boundary.

## Selective-abort fix and no-pause migration

All casino, shared-game, and Poker transaction entrypoints in source are
private `entry fun` functions. The separate slots package uses the same rule.
Wallets still submit these functions directly; another Move package cannot
call them as composable functions and wrap settlement in an outcome-dependent
abort.

This change does not alter any package already published on mainnet. Publish
two fresh packages: one for slots and one for the casino and all other games.
Create and verify their own objects, then route new play to those package IDs.
The new packages can run while the existing service remains available; do not
treat this source change as protection for the old houses, which remain
callable until their funds and traffic are fully migrated or retired. Do not
broadcast either publish or house-funding transaction until the exact packages,
object IDs, custody, and cutover plan have been independently checked.

The fresh Casino source also rejects unpausing either asset House, or raising
limits on an active House, unless the vault covers all locked liabilities plus
the configured max-bet payout and 2.5% fee reserve. This does not protect the
currently published v3 package or its old-lineage Houses.

The existing source in this directory is the complete casino surface. Do not
copy only the JASON functions or remove the SUI paths: the package includes:

- SUI and JASON Houses
- capability-gated deposit, withdrawal, pause, and limit controls
- RevenueConfig and fixed 2.5% fee routing
- all game codes `0` through `13`
- commit/reveal/expire settlement
- separate SUI and JASON payout claims
- V1 and V2 Blackjack entrypoints
- the six-seat Texas Hold'em module; Video Poker and Three-Card Poker are out of scope
- public play, payout, revenue, deposit, pause, and limit events

## 1. Build and test the exact source

Use the pinned Sui CLI compatible with the source package. Do not use
`sui client upgrade` for this release.

```sh
$HOME/.local/bin/sui --version
cd contracts/jason-casino
$HOME/.local/bin/sui move build
$HOME/.local/bin/sui move test
```

## 2. Publish a new package

Publish from this package directory with a funded deployment signer. The
publish command is intentionally different from the upgrade command:

```sh
$HOME/.local/bin/sui client switch --env mainnet
$HOME/.local/bin/sui client publish \
  --gas-budget 100000000 \
  .
```

The original standalone package was published as
`0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0`
(package version 1, digest
`6mgiv9rEXo9HX1fmakCwRkyBme9Jdrc7pV1V6Y2fztAh`). Record the newly created
**SUI House** and the new owned **AdminCap** from the publish effects. The
package ID must not be any ID in the retired v10-v12 lineage recorded in
`lib/casino-target/src/index.ts`.

## Current mainnet package (version 3)

The active package is
`0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f`,
published by upgrade transaction
`3tKqaMyxKEYWMCzbvGmdrFhnxYBz2MinaxXbHqAQrW9q`. Its original package ID is
`0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0`;
UpgradeCap `0x85b08c4200d10de9a54d2e25b7a362c9a68855fb6dc4d9f7aaede4e1b939abbe`
is now at version 3 and points to the active package.

This in-place upgrade does not retire the previous package ID; old package
entrypoints remain callable. The Houses created under the upgraded package still
have the original `0x008b…` type origin, so the upgrade did not isolate them from
older package versions. Pause/cut over the existing Houses before treating
direct-call exposure as closed.

Keep the new AdminCap and the new UpgradeCap in separate multisig or timelock
custody. Neither capability belongs in the browser or a server environment
variable.

## 3. Create the new RevenueConfig and JasonHouse

Use the new package ID and new AdminCap. These calls create new shared objects;
they do not touch the old v12 House or RevenueConfig.

```sh
$HOME/.local/bin/sui client call \
  --package <NEW_PACKAGE_ID> \
  --module casino \
  --function create_revenue_config \
  --args <NEW_ADMIN_CAP_ID> \
  --gas-budget 100000000

$HOME/.local/bin/sui client call \
  --package <NEW_PACKAGE_ID> \
  --module casino \
  --function create_jason_house \
  --args <NEW_ADMIN_CAP_ID> \
  --gas-budget 100000000
```

These are the current object IDs, but live mainnet reads confirm they are not a
fresh type lineage:

- `RevenueConfig`: `0x4870bd514c4c171237889d4f2d727794063b09280aae0ed677b1a2f14be7641c`
  from `9jhJf2JMTFZ4NQgnscEznyeH4DkTwX7u6KBE8WYeJjJp`
- `JasonHouse`: `0x3f095614fc0c903138921da24ced99a7342025a19113be3383f2b9749b9eee86`
  from `GVgccckKUk9GDSCAndN49mEkt7VDpVeqQHS4LBhqADvK`

Both object types still begin with original package ID
`0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0`, so
older packages can still target them. Current on-chain state:

- SUI House `0x2b699747b029164c9391bd2fa03b4db3d8205a8e5faefc7fad1e7c5c9f523fc2`:
  unpaused, zero vault, round 0, 0.001–10 SUI limits.
- JasonHouse `0x3f095614fc0c903138921da24ced99a7342025a19113be3383f2b9749b9eee86`:
  unpaused, vault `29,406,735,460` base units (29,406.73546 SBR at 6 decimals),
  round 261, max bet 100,000 SBR.

The current v3 package and its AdminCap do not by themselves close the old
package exposure. Do not enable browser wagers or claim a complete mainnet
cutover while these House states and the Sic Bo result mismatch remain unresolved.

## 4. Verify before funding

Before sending any JASON to the new vault, inspect the package and objects
through Sui GraphQL or the current gRPC client:

- package exists and exposes `casino` and `poker`
- `House`, `JasonHouse`, and `RevenueConfig` types use the new package ID
- RevenueConfig recipient and fee are the expected fixed values
- JasonHouse is paused
- JasonHouse starts with zero vault and the expected minimum, maximum, and
  payout cap
- the package exposes `commit_jason_round`, `reveal_jason_round`,
  `expire_jason_round`, `claim_jason_payout`, `play_jason_round_claimable`,
  `open_jason_blackjack`, `hit_jason_blackjack`, `stand_jason_blackjack`,
  `forfeit_jason_blackjack`, and every game code needed by the UI
- codes `14`–`23` each pass Move tests and an isolated testnet settlement check;
  verify the emitted outcome, gross payout, fee, and claim for both supported
  wager assets before considering a mainnet release
- all relevant payout and revenue events are present in the published ABI
- wallet previews show the exact intended stake and no random payout; verify
  this before setting the browser's reviewed-package pin

Do not proceed if any object type resolves to the old package lineage.

## 5. Fund, configure limits, and unpause

Only after the verification above, fund the new JasonHouse with a spendable
SUIPUMP coin. Use a fresh object reference and wait for the transaction to be
visible through gRPC before the next dependent transaction.

```sh
$HOME/.local/bin/sui client call \
  --package <NEW_PACKAGE_ID> \
  --module casino \
  --function deposit_jason \
  --args <NEW_JASON_HOUSE_ID> <SPENDABLE_JASON_COIN_ID> <NEW_ADMIN_CAP_ID> \
  --gas-budget 100000000

$HOME/.local/bin/sui client call \
  --package <NEW_PACKAGE_ID> \
  --module casino \
  --function set_jason_limits \
  --args <NEW_JASON_HOUSE_ID> 1000000 10000000000 500 <NEW_ADMIN_CAP_ID> \
  --gas-budget 100000000

$HOME/.local/bin/sui client call \
  --package <NEW_PACKAGE_ID> \
  --module casino \
  --function set_jason_paused \
  --args <NEW_JASON_HOUSE_ID> false <NEW_ADMIN_CAP_ID> \
  --gas-budget 100000000
```

The old House is deliberately not modified by this sequence. The old
deployment remains a separate incident-response concern.

## 6. Configure the browser only with the new IDs

Set these values in the build environment and redeploy the static frontend.
Restarting a running container does not change `VITE_*` values already baked
into the bundle.

```sh
VITE_JASON_CASINO_NETWORK=mainnet
VITE_JASON_CASINO_STANDALONE_MAINNET=true
VITE_JASON_CASINO_PACKAGE_ID=<NEW_PACKAGE_ID>
VITE_JASON_CASINO_HOUSE_ID=<NEW_SUI_HOUSE_ID>
VITE_JASON_CASINO_JASON_HOUSE_ID=<NEW_JASON_HOUSE_ID>
VITE_JASON_CASINO_REVENUE_CONFIG_ID=<NEW_REVENUE_CONFIG_ID>
VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID=<NEW_PACKAGE_ID>
VITE_JASON_CASINO_PACKAGE_LINEAGE=<NEW_PACKAGE_ID>
VITE_JASON_CASINO_NEW_GAMES_ENABLED=true
VITE_JASON_CASINO_COMMIT_REVEAL_ENABLED=true
VITE_JASON_CASINO_PAYOUT_CLAIM_ENABLED=true
VITE_JASON_CASINO_FAIR_ODDS_ENABLED=true
VITE_JASON_HOUSE_GAMES_ENABLED=true
VITE_JASON_HOUSE_GAMES_VERIFIED_PACKAGE_ID=<NEW_PACKAGE_ID>
```

For a fresh publish, the package ID and original package ID are the new
package. Do not carry over the v2 package or the retired v10-v12 upgrade
lineage. Enable the source-only game pack only after all package, ABI,
settlement, and wallet-preview checks pass; its verified package pin must
exactly match `VITE_JASON_CASINO_PACKAGE_ID`. Do not fund or unpause the new
House until the release review approves the payout schedules and limits.