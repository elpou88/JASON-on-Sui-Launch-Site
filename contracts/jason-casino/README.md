# Jason Casino / Sui Move

This package is the on-chain settlement layer for the Jason Labs casino. The current mainnet target is the fresh package `0xfd4db7b6abd1910eccc6c990e2bc178b09c7cef609f8f06a6cd949c1dc131030`, with new SUI and JASON Houses and a fresh RevenueConfig. The browser still blocks mainnet wagering because the controlled wallet-preview review has not passed. The former v1-v3 and separate v4-v12 package lineages remain callable against their original House types; see `STANDALONE_MAINNET_RELEASE.md` before any release or legacy-house action.

## Selective-abort security boundary

The fresh source keeps the one-transaction `play_sui_round_claimable`,
`play_jason_round_claimable`, `reveal_sui_round`, and `reveal_jason_round`
paths fail-closed. It uses private transaction entrypoints for staged
commit/reveal and separate claims. The fresh package has a new type origin,
but older package IDs remain callable and cannot be disabled by a frontend
package pin. The deployed ABI and game results were checked against the live
package; controlled SUI and JASON wallet previews remain outstanding.

## Contract guarantees

- Outcomes are generated inside Move with Sui's protocol `Random` object. The browser never supplies a roll, wheel slot, reel, payout, or settlement result.
- Every game return schedule is bounded to a non-positive player expected return before the separate 2.5% protocol fee. In particular, Coinflip returns 1.90x; RPS wins return 1.85x with pushes returning 1.00x; Dice and variable-width games target a 95% gross RTP; Tower returns 2.85x; Baccarat pays 1.90x on Player or Banker with ties returning 1.00x; Blackjack uses 2.30x natural, 1.85x win, and 1.00x push across every settlement path.
- The shared `House` owns a native SUI vault. Winning balances are split from that vault into owned payout claims; there is no balance table or Firebase credit ledger.
- Bets are bounded by on-chain minimum/maximum limits. Payouts are bounded by both configured limits and an immutable maximum.
- `AdminCap` gates funding, withdrawals, pause/unpause, limit changes, and creation of the RevenueConfig. Never place it in a browser, server environment variable, or single hot wallet.
- Treasury withdrawals require the shared House to be paused first, preventing an operator from draining payout liquidity while rounds are active.
- The fresh source disables the one-transaction `play_*_round_claimable` methods with fail-closed stubs. Old package methods remain callable through their prior package IDs.
- A failed or underfunded payout or fee transfer aborts the whole transaction, so the stake is not silently accepted without settlement.
- `PlayEvent`, `RevenueEvent`, and `HouseWithdrawalEvent` provide public audit trails for games, fees, and treasury withdrawals.
- `DepositEvent`, `PauseChangeEvent`, and `LimitChangeEvent` provide public audit trails for funding and operator configuration changes.
- The claimable and commit/reveal paths check the existing vault against the selected wager's worst-case payout plus its 2.5% fee before accepting the stake. The wager itself is not counted as pre-existing reserve liquidity.
- `JasonHouse` uses the published `0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP` type and six decimals. A new house starts with a 1 JASON minimum and 10,000 JASON maximum; its AdminCap may raise or lower the maximum up to the 1,000,000 JASON contract ceiling through `set_jason_limits`. Raising the ceiling in source does not change the currently published mainnet package until that package is upgraded. All Blackjack settlement paths create a separate payout claim instead of transferring a winning balance in the random-action transaction.
- The additive play branch currently defines nine additional one-transaction game codes: Coinflip (`5`), RPS (`6`), Limbo (`7`), Mines (`8`), Keno (`9`), Hi/Lo (`10`), Range (`11`), Tower (`12`), and Baccarat (`13`). Each has its own Move randomness branch, target validation, worst-case liquidity reserve, and payout calculation; none reuses Jackpot settlement semantics.
- Blackjack V2 is an additive feature introduced in the mainnet v8 package and carried forward in v12. It introduces `JasonBlackjackTableV2` and leaves the live V1 table type and entrypoints unchanged. V2 holds six fixed seats, keeps wagers escrowed until one final multi-seat settlement, and uses the shared Sui `Clock` object `0x6` for lobby and turn deadlines. Winning seats receive owned payout claims rather than a direct random-action transfer.
- V2 actions include an expected `action_seq`, so a browser must refresh after a conflict instead of retrying against stale state. Anyone may call the timeout entrypoint after the on-chain turn deadline; lobby cancellation refunds are available to the host or permissionless after the lobby deadline.

## Mainnet v11 claimable settlement upgrade

The v11 additive upgrade carries `play_sui_round_claimable` and
`play_jason_round_claimable` for game codes `0`–`13`. Each entrypoint:

- validates pause state, the fixed `RevenueConfig`, wager limits, game target, fee rounding, and worst-case House liquidity;
- joins the wager into the correct House vault and consumes Sui protocol `Random` inside Move;
- resolves and caps the payout, increments the round, creates an owned `RoundPayout<T>` only for a win, and pays the fixed revenue fee;
- emits `PlayEvent` and `RevenueEvent`, plus `RoundPayoutCreatedEvent` when a claim object is created.

The player approves the wager settlement once. A winning player then approves
`claim_sui_payout` or `claim_jason_payout` separately. The v11 ABI and a
funded-JasonHouse dev-inspect were verified before enabling the browser rail.

## Mainnet v12 corrected payout upgrade

The v12 additive upgrade keeps the v11 claimable, commit/reveal, payout-claim,
and Blackjack V2 entrypoints while correcting the advertised payout schedules:

- Coinflip returns `1.90x`.
- RPS wins return `1.85x`.
- Dice, Limbo, and Range use the `9,500` bps base RTP schedule.
- Tower returns `2.85x`.
- Baccarat Player and Banker wins return `1.90x`, with ties returning `1.00x`.

The v12 package was verified on mainnet before recording it here. The shared
SUI House remained paused throughout the upgrade and verification.

## Staged commit/reveal upgrade

The v9 upgrade adds a two-phase settlement path for every single-round game code `0`–`13`:

- `commit_sui_round` / `commit_jason_round` validate the game parameters, reserve pre-existing House liquidity, and move the stake into an owned `RoundCommitment<T>` object.
- `reveal_sui_round_safe` / `reveal_jason_round_safe` are private transaction targets in the local source. A prior stake commitment and separate payout claim do not by themselves prove a wallet preview cannot reveal a result; verify the exact wallet preview before enabling play.
- A winning reveal creates an owned `RoundPayout<T>` object without transferring tokens. The player must approve `claim_sui_payout` or `claim_jason_payout` separately to receive the payout.
- `expire_sui_round` / `expire_jason_round` are permissionless timeout paths after the five-minute reveal window. They settle the locked stake as a loss and pay the fixed revenue fee.

The browser retains commit/reveal/claim as the fallback when
`VITE_JASON_CASINO_CLAIMABLE_PLAY_ENABLED=false`. It validates the confirmed
`PlayEvent` and owned `RoundPayout<T>` before presenting any separate claim
approval.

## Additional JASON House games (release-gated)

The local package source adds game codes `14`–`23` to the same bounded
commit/reveal/claim settlement path:

| Code | Game | Contract result and gross payout |
| --- | --- | --- |
| 14 | Crash | Cash-out `2x`–`5x`; discrete crash signal; selected multiplier × 95% |
| 15 | Sic Bo | Three dice; low `4`–`10` or high `11`–`17`; every triple loses; event encodes all three dice; `1.90x` |
| 16 | Craps | Pass line; point repeats before seven; bounded to 32 point rolls; `1.89x` |
| 17 | Casino War | Higher of two ranks wins; tie returns `1.00x`; win returns `1.89x` |
| 18 | Dragon Tiger | Higher of two ranks wins; tie returns `1.00x`; win returns `1.89x` |
| 19 | Bingo | Exact match on one of four equally likely cells; `3.80x` |
| 20 | Darts | Exact match on one of four equally likely zones; `3.80x` |
| 21 | Three Doors | Exact match on one of three doors; `2.85x` |
| 22 | Teddy Picker | Fixed 100-slot prize schedule, maximum `3.00x`; same odds for every lane |
| 23 | Duck Race | Solo winner prediction across four lanes; `3.80x`; not a shared pool |

Read-only inspection of the fresh mainnet package
`0xfd4db7b6abd1910eccc6c990e2bc178b09c7cef609f8f06a6cd949c1dc131030`
confirmed codes 0–23 and the Sic Bo three-die result encoding. The published
resolver and client verifier agree: all three dice are independently
reconstructed, low/high totals are checked, and triples lose. The deployed
Bingo resolver is still the one-of-four exact-match game shown above; the
approved paid-card rules are not part of this package.

The current local Sic Bo event stores `first * 100 + second * 10 + third`
(valid dice digits 1–6). The browser decodes and verifies each die, the total,
triple-loss rule, win flag, and exact payout before clearing a pending
commitment or showing a settlement.

The browser requires `VITE_JASON_HOUSE_GAMES_ENABLED=true` plus all four exact
package-ID pins to match `VITE_JASON_CASINO_PACKAGE_ID`:

- `VITE_JASON_HOUSE_GAMES_VERIFIED_PACKAGE_ID` — source/package compatibility.
- `VITE_JASON_HOUSE_GAMES_ABI_VERIFIED_PACKAGE_ID` — required published ABI.
- `VITE_JASON_HOUSE_GAMES_WALLET_PREVIEW_VERIFIED_PACKAGE_ID` — controlled
  wallet preview for both SUI and JASON.
- `VITE_JASON_HOUSE_GAMES_HOUSES_VERIFIED_PACKAGE_ID` — SUI/JASON House
  configuration and reserve checks.

Set each pin only after that check passes for the exact package. A package pin
alone cannot unlock the games. The 2.5% fee remains separate from the listed
gross payout schedules. The global browser-wagering kill switch and the mainnet
pause remain separate and must stay active until explicitly reviewed.

The current mainnet app targets the fresh package and its new Houses. Its
package, ABI/result, and House pins match that package, but no wallet-preview
pin has been set. `BROWSER_WAGERING_ENABLED` remains `false`, and the mainnet
wagering pause remains active. Do not set any additional pins or release flags
until controlled SUI and JASON wallet previews pass and are reviewed.

### Local House-game verification

Run `sui move test --path contracts/jason-casino --silence-warnings` from the
repository root. The suite includes:

- Actual random resolver dispatch across all valid choices for the ten games,
  checking result domains, wins/pushes, and maximum payout reserve bounds.
- Exhaustive enumeration of all 216 Sic Bo dice combinations, with 105 winning
  combinations per side and all six triples losing; every event encoding keeps
  all three dice available for independent client verification.
- Multi-transaction SUI **and** JASON commit/reveal/claim scenarios for every
  additional game, checking stake escrow, exact fee rounding, locked reserve
  release, vault accounting, round counts, and owned payout claim amounts.
- Every game's valid target domain and minimum payout-cap boundary, plus
  invalid target and under-cap rejection cases.
- Concurrent reserve accumulation/release, overflow-safe vault availability,
  underfunded SUI/JASON commit aborts, and five-minute expiry settlement for
  both assets (expired stakes are losses, not refunds).

These are local Move tests, not mainnet wager transactions or real-wallet
preview tests. They do not complete the five-game backlog described below.

The package source includes shared-pool escrow and settlement for Horse-Race
Pools, plus two-player escrow, turn sequencing, timeouts, draws, refunds, and
claim settlement for Tic-Tac-Toe in `sources/shared_games.move`. The browser
reads the shared objects, discovers pools and tables from creation events,
builds SUI/JASON transactions, and displays owned payout claims. This module is
source-only: the configured package is not proof that it contains
`shared_games`, and the browser requires
`VITE_JASON_CASINO_SHARED_GAMES_ENABLED=true` plus an exact
`VITE_JASON_CASINO_SHARED_GAMES_VERIFIED_PACKAGE_ID` match before it may submit
transactions. The shared-games browser gate explicitly rejects mainnet even
when those variables are set.

Horse-Race Pools accept one entry per wallet on one runner, permit the host to
close early after two entries, and otherwise close automatically at the
two-minute deadline. Anyone can settle a closed pool. The protocol fee is 2.5%
when at least one entry backed the selected runner; if the selected runner has
no backing, every entry is refunded. An expired pool with fewer than two
entries is refunded without a fee. Tic-Tac-Toe uses a five-minute join lobby
and 90-second turns. A completed win or draw settles to owned claims; a
missed-turn timeout awards the opponent, and an expired one-player lobby
refunds its host.

These functions still require a compatible package build, published ABI
verification, and exact wallet-preview checks before any non-mainnet test
deployment opts in. Mainnet wagering is out of scope and must remain locked.
The transaction-construction checks use local test networks only; they are not
evidence that a package has been published or that a real wallet preview is
safe.

The remaining five-game backlog is Battlefield PvP, Dominoes, Hangman,
Horse-Race Pools, and Tic-Tac-Toe. The first three still need contract work.
Horse-Race Pools and Tic-Tac-Toe have local shared-game source and browser
rooms, but remain release-locked. Battlefield, Dominoes, and Hangman contain hidden information; do not put private state in
public Move objects or unlock them without circuit-specific Groth16 proofs,
pinned verifying keys from a reviewed trusted setup, and end-to-end tests.
The owner selected a trustless proof-based privacy model for Dominoes and
Hangman. Battlefield ship placement is also secret in the practice rules and
must follow the same privacy gate. The repository currently has the Sui
Groth16/Poseidon primitives but no game circuits, proving keys, trusted-setup
records, or reviewed game verifying keys. Dominoes also needs a trustless
private shuffle and hand-delivery design. See
[`PRIVACY_GAMES_DESIGN.md`](PRIVACY_GAMES_DESIGN.md) for proposed proof inputs,
settlement rules, and the full blocker list. The existing Duck Race is a solo
prediction, not a shared pool. Do not represent any source-only code as live
or playable until its package, UI, and release gates are complete.

The current mainnet release record is documented in
[`STANDALONE_MAINNET_RELEASE.md`](STANDALONE_MAINNET_RELEASE.md). The fresh
package is deployed and its Houses are funded and unpaused, but mainnet browser
wagering is still disabled pending controlled SUI and JASON wallet previews.
Old package versions and their Houses remain a separate callable legacy path.

Local Move tests use Sui CLI 1.85.2, the version recorded for this source
lineage. The current suite passes 53 tests. Mainnet publish, House creation,
funding, activation, legacy-house changes, and release-flag changes are
separate operations; review each exact effect and obtain separate approval
before any new transaction.

## Blackjack V2 ABI and release sequence

The configured standalone mainnet package exposes the V1 solo-session entrypoints `open_blackjack` / `open_jason_blackjack`, `hit_blackjack` / `hit_jason_blackjack`, and `stand_blackjack` / `stand_jason_blackjack`; its live GraphQL ABI was verified to expose these as public entry functions. Solo Hit/Stand therefore does not require a package upgrade. The session settlement path must still be checked for separate claim-object payouts and wallet-preview behavior before mainnet signing is unpaused.

V2 is a separate shared-table interface and does not replace the V1 solo session. Use the V2 table flow only when its live ABI and settlement behavior have been verified. Create or configure the V2 table:

```sh
# The create entrypoint takes the shared Clock object and emits
# JasonBlackjackTableV2CreatedEvent with the new table ID.
sui client call --package <PACKAGE_ID> --module casino \
  --function create_jason_blackjack_table_v2 \
  --args 0x6 --gas-budget 100000000
```

The browser calls these V2 entrypoints with the arguments below:

- `join_jason_blackjack_table_v2(table, jason_house, revenue_config, stake)`
- `set_jason_blackjack_table_v2_ready(table, ready)`
- `transfer_jason_blackjack_table_v2_host(table, new_host)`
- `start_jason_blackjack_table_v2(table, jason_house, revenue_config, random 0x8, clock 0x6)`
- `hit_jason_blackjack_table_v2(table, jason_house, revenue_config, random 0x8, clock 0x6, seat, expected_action_seq)`
- `stand_jason_blackjack_table_v2(table, jason_house, revenue_config, random 0x8, clock 0x6, seat, expected_action_seq)`
- `forfeit_jason_blackjack_table_v2(table, jason_house, revenue_config, random 0x8, clock 0x6, seat, expected_action_seq)`
- `timeout_jason_blackjack_table_v2(table, jason_house, revenue_config, random 0x8, clock 0x6, expected_action_seq)`
- `cancel_jason_blackjack_table_v2(table)` or `cancel_expired_jason_blackjack_table_v2(table, clock 0x6)`
- `rematch_jason_blackjack_table_v2(table, clock 0x6)`

The V2 table must have at least one occupied seat marked ready before the host can start. The active turn, deadline, sequence, six-seat records, and final payout events are read from the confirmed shared object; clients must not infer them from local UI state.

## Transaction test suite

The repository includes a deterministic safety suite and an opt-in testnet transaction suite:

```sh
pnpm --filter @workspace/scripts run test:casino
```

The hidden-game blocker guard is `pnpm --filter @workspace/scripts run test:hidden-game-privacy`.
It checks that the three games remain visibly locked and have no on-chain
entrypoints while reviewed circuit artifacts are missing. It does not verify a
Groth16 proof.

The live cases require `SUI_CASINO_RUN_LIVE_TESTS=1`, a fresh testnet package/House/underfunded House/RevenueConfig, an AdminCap, a deposit coin, a wrong RevenueConfig fixture, two player SUI coins, and dedicated testnet Ed25519 keys in `SUI_CASINO_TEST_PRIVATE_KEY` and `SUI_CASINO_TEST_SECOND_PRIVATE_KEY`. They cover wrong RevenueConfig, preservation of rejected user stake coins, underfunded play, paused play, unpaused withdrawal, invalid limits, invalid dice targets, SUI-only deposit/play, and two funded rounds from independent users. Each successful round asserts both the `RevenueEvent` and the actual balance change crediting exactly 2.5% to the fixed revenue recipient. Never point these variables at mainnet.

## Confirmed mainnet v7 deployment

The v7 upgrade was executed successfully with Sui CLI `1.79.0`:

- Package ID: `0xa4a19191fd9de314736ecba219d39b98b133e9830325077bccdf811c8f88db09`
- Upgrade transaction: `5w8djDZEMvpk1yjEAfF4ViLETSAS8ofwmFrPXTqeykNC`
- Published package digest: `5V5xAbsDMP2dsfoDH3dmzFWcDHNQGkpCE3djbMbvwN9u`
- Previous package ID: `0xed40b90097e36a14dc6ca00562ec781a060a344d9e4175db18a80893687ad9c4`
- Original package ID: `0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4`
- UpgradeCap: `0xbab3837be86c760e860e7dc83b4cb2b94baa7843382bf4c9ec315a533a6c555b`

The upgrade used gas coin `0xab117c01a84edb17eb6972c10eae4af0773cbfd02e0782263617078e3d0a1d09` and charged `292409620` MIST.

## Confirmed mainnet v11 deployment

The v11 math-safety upgrade was executed successfully with Sui CLI `1.80.1`:

- Package ID: `0x96c40614b4aac3f26691859dde24ccc33d309ac5130f3f66f92c8a0a85ff8b64`
- Upgrade transaction: `A8LAjdz1x1qnXf4QB5hXasuFFFR6ejRm7aJXcr3yw7xS`
- Checkpoint: `327615703`
- Gas charged: `315714580` MIST
- Previous package ID: `0x2e8ab7383bf6310a49310645ab74814a313bd6fc8b266672a36eb5043b02ab03`
- Published package digest: `5gm9hNRgiRCYzFp4XrnRkvF7UcZkKqF5cnDu8WkGxPJw`
- Original package ID: `0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4`
- UpgradeCap: `0xbab3837be86c760e860e7dc83b4cb2b94baa7843382bf4c9ec315a533a6c555b`
- The prepared bounded-return corrections for the affected game schedules are live in the v11 package.

## Confirmed mainnet v12 deployment

The v12 corrected-payout upgrade was executed successfully against mainnet
with the pinned Sui `1.80.1` toolchain:

- Package ID: `0x3e3c6e11f502a40e696c62e9299f830c69e66e80c4d71024efba6e9bc10e4994`
- Upgrade transaction: `HMtP5BwNT4ysg2THdiVukqHVvcdRMTA9AX2jdREYNaYV`
- Checkpoint: `328011541`
- Gas charged: `316235740` MIST
- Previous package ID: `0x96c40614b4aac3f26691859dde24ccc33d309ac5130f3f66f92c8a0a85ff8b64`
- Published package digest: `HdTQHUv4YzJzBQA4PGCerqqJVj4hv9pwnFbEubq4Xiom`
- Original package ID: `0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4`
- UpgradeCap: `0xbab3837be86c760e860e7dc83b4cb2b94baa7843382bf4c9ec315a533a6c555b`
- The shared SUI House remained paused after the upgrade.

## Confirmed mainnet v10 deployment

The v10 upgrade was executed successfully with Sui CLI `1.80.1`:

- Package ID: `0x2e8ab7383bf6310a49310645ab74814a313bd6fc8b266672a36eb5043b02ab03`
- Upgrade transaction: `AJrMctAn8khXJKqikYFLUNZ599NGZ9wbs5peSoEKPVZe`
- Checkpoint: `327511314`
- Gas charged: `331827420` MIST
- Previous package ID: `0x1ccf57aaa87ebd0cf425cd0c43e36d9ad5544625a4e6e95db244c78177b06b28`
- Published package digest: `3p97tk2qrrWMt8npSyTNnN5BhThh9qhNLPdBbVPSkLyd`
- Original package ID: `0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4`
- UpgradeCap: `0xbab3837be86c760e860e7dc83b4cb2b94baa7843382bf4c9ec315a533a6c555b`
- Live ABI: `play_sui_round_claimable`, `play_jason_round_claimable`,
  `claim_sui_payout`, and `claim_jason_payout` are public entrypoints.
- Wallet preview: a mainnet dev-inspect against the funded JasonHouse
  succeeded and created the expected `RoundPayout<SUIPUMP>` preview object plus
  `PlayEvent`, `RevenueEvent`, and `RoundPayoutCreatedEvent` without broadcasting.

The recorded shared House, RevenueConfig, and JasonHouse objects remain valid
through the package lineage. The SUI House is currently empty, so its live
liquidity check keeps SUI play blocked; the funded, unpaused JasonHouse is the
active mainnet wagering rail.

## Confirmed mainnet v9 deployment

The v9 upgrade was executed successfully with Sui CLI `1.80.1`:

- Package ID: `0x1ccf57aaa87ebd0cf425cd0c43e36d9ad5544625a4e6e95db244c78177b06b28`
- Upgrade transaction: `8J1Bo6G6Lxzw5kmaAJZx1U1ENwFT73V6e1PSKBbuyRKm`
- Checkpoint: `327497705`
- Gas charged: `322134020` MIST
- Previous package ID: `0x76dc245d97ca2c7730d27362410192fe3c9b7fa97e8665dfdaf3f92a8d2bc1ca`
- Original package ID: `0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4`
- UpgradeCap: `0xbab3837be86c760e860e7dc83b4cb2b94baa7843382bf4c9ec315a533a6c555b`
- Live ABI: `claim_sui_payout` and `claim_jason_payout` are public entrypoints.

## Confirmed mainnet v8 deployment

The v8 additive upgrade was executed successfully with Sui CLI `1.80.1`:

- Package ID: `0x76dc245d97ca2c7730d27362410192fe3c9b7fa97e8665dfdaf3f92a8d2bc1ca`
- Upgrade transaction: `7e7TYpTNwrp5j1prB2vAGwkvmSVSipahgJMzE5472fDr`
- Published package digest: `5snvM1yuM1DMScEb2xS1FShXavDWRoRuvBpJaspnAzW4`
- Previous package ID: `0xa4a19191fd9de314736ecba219d39b98b133e9830325077bccdf811c8f88db09`
- Original package ID: `0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4`
- UpgradeCap: `0xbab3837be86c760e860e7dc83b4cb2b94baa7843382bf4c9ec315a533a6c555b`
- Gas charged: `318250020` MIST

## Mainnet consistency check for the reveal fix

The reported mainnet transaction `7e7TYpTNwrp5j1prB2vAGwkvmSVSipahgJMzE5472fDr` is confirmed successful. The live package at `0x76dc245d97ca2c7730d27362410192fe3c9b7fa97e8665dfdaf3f92a8d2bc1ca` reports Move package version `8` and digest `5snvM1yuM1DMScEb2xS1FShXavDWRoRuvBpJaspnAzW4`.

The v8 ABI exposed `commit_sui_round`, `commit_jason_round`, `reveal_sui_round`, and `reveal_jason_round`, but did not expose `claim_sui_payout` or `claim_jason_payout`. The v9 deployment above is the verified payout-neutral release; do not point the browser at the v8 package or enable the claim flags for it.

## Confirmed mainnet v5 deployment

The v5 upgrade was executed successfully with Sui CLI `1.79.0`:

- Package ID: `0x0181780b0d56f09557679a8e46335ed941a550e51221598ad8fa9e59a62a87a0`
- Upgrade transaction: `EZCPWykEMPKCze82s6U1WRVEdptRZ3Mswb6e4rzmwkaZ`
- Previous package ID: `0x57a0bbe112184a395e35494871a3f65e420fde2624ca6da8de1144021475d03b`
- Original package ID: `0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4`
- UpgradeCap: `0xbab3837be86c760e860e7dc83b4cb2b94baa7843382bf4c9ec315a533a6c555b`

The v4 upgrade was executed successfully with Sui CLI `1.78.1`:

- Package ID: `0x57a0bbe112184a395e35494871a3f65e420fde2624ca6da8de1144021475d03b`
- Upgrade transaction: `4sC7SQS2t2Wbmn5e6QSrDdeV4WQLDEzSejgeaHhVfNYa`
- Original package ID: `0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4`
- UpgradeCap: `0xbab3837be86c760e860e7dc83b4cb2b94baa7843382bf4c9ec315a533a6c555b`
- Shared House: `0xe3d7a8dd7bbf3c838e974a9726f6a3e2efff602a5465249d5fd8a664429c3e2b`
- Shared RevenueConfig: `0x1e521a7c78f8f2150c0e8d912b9641ebf49d4a6765093ed10a748f891ccc6e89`

The new JasonHouse was created paused in transaction `HsSQ1ki23DhFskRBs6HBvQr7EFNZcTqEj1GZsu6kgRih`:

- JasonHouse: `0x077fb88be727cca2ea33b881278e062ed2de665a56fc9acf064bb440603d4bd8`
- Initial shared version: `3`
- Deposit transaction: `7StJ1b46HkY7kSvivHcfv8e6CozWSBz3CvXty82bVkP3`
- Vault balance: `1,438,888.078740 JASON`
- Runtime payout cap: `300` payout units at the time of the recorded validation, which caps a 10,000 JASON stake at 30,000 JASON
- Status: unpaused after mainnet jackpot, wheel, and dice validation

The existing SUI House was unpaused and empty at upgrade time (`round = 0`, `vault = 0`). The JASON House was kept paused during funding, parameter changes, and mainnet validation. Keep either House paused or unconfigured until it has enough liquidity for the maximum advertised payout plus the 2.5% fee on each wager.

To activate the 5.00x maximum on the existing JASON House, an authorized AdminCap holder must review liquidity and submit this capability-gated state change. This does not require a package upgrade:

```sh
sui client call --package <PACKAGE_ID> --module casino --function set_jason_limits \
  --args <JASON_HOUSE_ID> 1000000 10000000000 500 <ADMIN_CAP_ID> --gas-budget 100000000
```

After confirmation, verify the live `JasonHouse.max_payout_bps` is `500` before advertising the 5.00x wheel tier.

## Upgrade and release controls

Sui returns an `UpgradeCap` to the publisher. Keep that object under a multisig or timelock, not a browser wallet. Publish upgrades with the compatible/additive policy only after:

1. `sui move build` and `sui move test` pass.
2. A fresh testnet deployment is exercised with a funded test vault.
3. The package bytecode and Move source are reviewed and independently audited.
4. The upgrade transaction and exact package digest are recorded for the community.
5. The House is paused during any migration or parameter change.
6. AdminCap and UpgradeCap are held by separate multisig or timelock custody before funding.

An upgrade capability is not a substitute for an audit. Mainnet wagering should not be enabled from this repository until the package has an independent Move review, treasury custody, jurisdiction review, and a verified deployment.