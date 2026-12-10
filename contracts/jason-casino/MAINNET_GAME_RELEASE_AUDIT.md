# Mainnet game release audit

**Current read-only check:** 2026-12-10  
**Current result:** Casino is deployed and its two Houses are funded and
unpaused. Slots is pointed at the secure package, but its separate Houses are
empty and paused. No real-money browser play is ready: the controlled wallet
preview has not passed. No mainnet transaction was signed or submitted during
this audit.

## Current release decision

Keep browser wagering locked until a controlled wallet preview verifies the
exact transaction bytes and settlement behavior. The main preview is now
configured to the current fresh Casino package and the separate secure Slots
package, rather than the testnet Slots package that was previously in its
startup command.

### Casino package and Houses

- Current package: `0xfd4db7b6abd1910eccc6c990e2bc178b09c7cef609f8f06a6cd949c1dc131030`,
  version 1 in the fresh type lineage. The former Casino v3 package is not the
  package the app should use.
- The 2026-12-10 GraphQL recheck returned 126 `casino` functions, including 52
  entrypoints; all 52 are `PRIVATE`. The live package also contains 20 private
  `poker`, 21 private `shared_games`, and 7 private `slots` entrypoints.
- Current package-object digest:
  `Gj2pr96JQRzCppGwrjSdzX6or8ACVWkDMo8FtJpYimFW`. The live SUI House, JASON
  House, and RevenueConfig content types all begin with the fresh `0xfd4…`
  package ID.
- Current SUI House
  `0x335d3b6fd98005bd82f621f1a988c54bd7e83ed68295866cad9beb7b12454be0`:
  2 SUI vault, 0.05 SUI maximum bet, 1,960 bps maximum payout, unpaused,
  round 0. Its maximum-bet reserve is 0.98125 SUI.
- Current JASON House
  `0x5a83c77db891d65f6457a3a27fe828d86531b4d8463bc8008873da5d5006548a`:
  10,100 JASON vault, 1,000 JASON maximum bet, 500 bps maximum payout,
  unpaused, round 0. Its maximum-bet reserve is 5,025 JASON.
- Both live vaults exceed the reserve required by their current House limits.
  The UI's package, ABI/result, and House pins now match this release; wallet
  preview remains the outstanding House-game release gate.

### Deployed game results

The audit inspected the current package's on-chain Move disassembly, not only
local source. The deployed resolver covers game IDs 0–23 and the current
Sic-Bo result encoding now matches the client verifier:

- Crash uses a random signal from 1–100 and a selected 2×–5× target.
- Sic Bo records all three dice as a three-digit outcome; triples lose, low is
  4–10, high is 11–17, and a win returns 1.90× gross.
- Craps resolves the pass line with a 32-roll bound and a 1.89× gross win.
- Casino War and Dragon Tiger use two ranks, ace high, tie push, and a
  1.89× gross non-tie win.
- **Bingo is still the old one-of-four exact-match game at 3.80× gross.** The
  requested paid 100-number cards, 20 draws, 10-hit threshold, and 1.60× fixed
  payout are not in the live contract and cannot be wagered yet.
- Darts is still a one-of-four zone prediction at 3.80× gross; Three Doors is
  a one-of-three prediction at 2.85×; Duck Race is a one-of-four prediction
  at 3.80×; Teddy Picker uses the deployed 35/30/20/10/5 prize schedule.
- Core Jackpot, Wheel, Dice, Blackjack, Plinko, Coinflip, RPS, Limbo, Mines,
  Keno, Hi/Lo, Range, Tower, and Baccarat resolvers were also present in the
  live game dispatch and inspected in the package disassembly.

The local Casino build bytecode did not match the live module bytecode hash.
This report relies on the deployed disassembly for game-rule checks; it does
not certify that a future local build is byte-for-byte the published package.
The live Casino package still contains a `poker` module. The main Casino floor
does not list Poker, but removing a module from a published package was not
performed.

### Current legacy House recheck

A 2026-12-10 read-only GraphQL recheck confirmed that the older objects remain
unpaused and are distinct from the new `0xfd4…` types:

| Legacy House | Current read-only state | Maximum-bet reserve |
|---|---|---|
| Original v1–v3 SUI `0x2b699747b029164c9391bd2fa03b4db3d8205a8e5faefc7fad1e7c5c9f523fc2` | Type origin `0x008b…`; empty vault; 10 SUI max bet; 1,960 bps cap; unpaused; round 0. | 196.25 SUI required; short by 196.25 SUI. |
| Original v1–v3 JASON `0x3f095614fc0c903138921da24ced99a7342025a19113be3383f2b9749b9eee86` | Type origin `0x008b…`; 29,406.735460 JASON; 100,000 JASON max bet; 500 bps cap; unpaused; round 261. | 502,500 JASON required; short by 473,093.264540 JASON. |
| Retired v4–v12 SUI `0xe3d7a8dd7bbf3c838e974a9726f6a3e2efff602a5465249d5fd8a664429c3e2b` | Type origin `0x99d3…`; empty vault; 10 SUI max bet; 1,960 bps cap; unpaused; round 0. | 196.25 SUI required; short by 196.25 SUI. |
| Retired v4–v12 JASON `0x077fb88be727cca2ea33b881278e062ed2de665a56fc9acf064bb440603d4bd8` | Type origin `0x57a0…`; 14,976.190893 JASON; 10,000 JASON max bet; 300 bps cap; unpaused; round 613. | 30,250 JASON required; short by 15,273.809107 JASON. |

No legacy House was changed. Old package IDs remain callable against their
original House lineage; the fresh package and browser lock do not neutralize
those old deployments. Any pause, withdrawal, funding, or migration requires a
separate review of exact transaction effects and separate approval.

### Current test results

- `sui 1.85.2 move test --path contracts/jason-casino --silence-warnings` —
  53 passed, 0 failed, including Move-side exhaustive Sic Bo coverage.
- `pnpm --filter @workspace/scripts run test:sicbo-safety` — 3 passed; its
  client verifier checks all 216 dice results and all six triples.
- `pnpm --filter @workspace/scripts run test:casino` — 10 passed; five optional
  testnet transaction tests were skipped because controlled fixtures were not
  configured.

### Slots package and Houses

- The app targets the fresh secure Slots package
  `0x1dd0fa764455d889a97b962020c089fa47344ae3405824091bebc4a113abfd41`,
  version 1 and its own type origin. The live package-object digest is
  `B5W7gbAx4XQfDgjjJk7t7dd4uTvyvs3oKkH1wtfD3DLx`. A 2026-12-10 GraphQL ABI
  recheck found `reveal_slot_spin_safe` is a private entrypoint; the public
  `reveal_slot_spin` entrypoint is the fail-closed stub. The safe reveal checks
  the player, deadline, matching House, protocol randomness, and reserve.
- The secure SUI House
  `0x38645a914e4c48ad8646af9c2c337950de60feea2cd893d2233547ba11972081` and
  JASON House
  `0xe15f2d49492178305ab981ede632939e3c8da5170c9fc7d10acedf756c620224` both
  have the fresh package type origin. The live objects are empty, paused, at
  round 0, with zero locked reserve. Their current limits imply 2.5025 SUI and
  62,562.5 JASON of max-bet reserve, respectively; neither House has funds for
  wagers. Funding, reserve, and wallet-preview checks remain outstanding.
- The separate isolated Slots v2 package
  `0x738b4e99fcbf465da573705967488f67ff4b390527222ef11488cc58f721e7bb` still
  exposes `reveal_slot_spin_safe` as a public entrypoint. Its SUI and JASON
  Houses remain empty and paused under the `0x6aab…` type origin. A compatible
  upgrade cannot remove that public ABI, and the package remains callable.
- The older standalone Slots v2 package
  `0x0e4a2851a38645532b96790f359e99662a8b184b1680932e20a0bbeaa002e778` has a
  private safe-reveal entrypoint, but its legacy JASON House
  `0x942adc6ec7de99043f3c42ab25458a7042fd50fa3ecaec4f286a6f127fd79716`
  remains paused with 16,557.495 JASON in its vault and 250.25 JASON locked at
  round 349. Its 2,500 JASON max bet requires 62,562.5 JASON plus the existing
  250.25 JASON locked reserve; the vault is short by 46,255.255 JASON. Its
  original v1 package also remains callable. Recheck the pending commitment
  before any action; do not settle, fund, or unpause it without separate
  approval.

### Paid Bingo and practice rooms

The Casino floor now puts Battlefield, Dominoes, and Hangman in the same game
grid and offers local practice rooms for the House games. These rooms do not
use a wallet or simulate online opponents. Bingo practice implements the
approved 100-number/20-draw/10-hit rules, but on-chain card purchase and payout
are still blocked pending a compatible contract release and its tests.

## Historical audit from 2026-12-09 (superseded)

The following snapshot predates the current package, House funding, workflow
target correction, and read-only bytecode inspection. Its chain balances and
release status are historical, not current.

### Historical release decision

The 2026-12-09 audit concluded that no game passed its then-known release
checks. Do not use its package, House-balance, or ABI claims as current state.

### Historical mainnet inventory

### Casino package lineage and capabilities

| Object/package | Mainnet evidence | Release relevance |
|---|---|---|
| Original package `0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0` | Package version 1; the type origin for `casino::House`, `JasonHouse`, `RevenueConfig`, and Casino payout/session types. | The current Houses still have this origin. |
| Previous package `0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde` | Package version 2; exact package-object ABI lists `casino` and `poker` modules. | It remains a callable package and exposes public entrypoints with the same original House and payout types. ABI alone cannot prove those entrypoints abort. |
| Current package `0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f` | Package version 3; exact package-object ABI lists `casino`, `poker`, and `shared_games`. | This is the configured target, but it is not a fresh type lineage. |
| UpgradeCap `0x85b08c4200d10de9a54d2e25b7a362c9a68855fb6dc4d9f7aaede4e1b939abbe` | Current package is v3; policy 0; directly owned by `0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`. | Direct address ownership was observed; multisig or timelock custody was not established. |
| AdminCap `0x3afae90cad04909f67612beec0202a91386c61002e7d033049695a06a5b61a6c` | Type `0x008b…::casino::AdminCap`; directly owned by the same address. | It is not a fresh-lineage capability. |
| RevenueConfig `0x4870bd514c4c171237889d4f2d727794063b09280aae0ed677b1a2f14be7641c` | Type origin `0x008b…`; fee 250 bps; recipient is the same owner address. | Matches the configured object, but remains in the old type lineage. |

The separate retired v4–v12 lineage is also still represented by a live
UpgradeCap. Its recorded package IDs are:

`0x57a0bbe112184a395e35494871a3f65e420fde2624ca6da8de1144021475d03b`
(v4), `0x0181780b0d56f09557679a8e46335ed941a550e51221598ad8fa9e59a62a87a0`
(v5), `0xed40b90097e36a14dc6ca00562ec781a060a344d9e4175db18a80893687ad9c4`
(v6), `0xa4a19191fd9de314736ecba219d39b98b133e9830325077bccdf811c8f88db09`
(v7), `0x76dc245d97ca2c7730d27362410192fe3c9b7fa97e8665dfdaf3f92a8d2bc1ca`
(v8), `0x1ccf57aaa87ebd0cf425cd0c43e36d9ad5544625a4e6e95db244c78177b06b28`
(v9), `0x2e8ab7383bf6310a49310645ab74814a313bd6fc8b266672a36eb5043b02ab03`
(v10), `0x96c40614b4aac3f26691859dde24ccc33d309ac5130f3f66f92c8a0a85ff8b64`
(v11), and `0x3e3c6e11f502a40e696c62e9299f830c69e66e80c4d71024efba6e9bc10e4994`
(v12). UpgradeCap
`0xbab3837be86c760e860e7dc83b4cb2b94baa7843382bf4c9ec315a533a6c555b`
currently points to v12, version 12, policy 0, and is directly owned by the
same address above. Its package object ABI was not returned by the mainnet
GraphQL package lookup, so this audit does not certify the v12 ABI.

“House v3” refers to the **package version**, not to a House-object version:
the SUI House object is version 1, and the JASON House object is version
1109704976. Both House types still originate from package `0x008b…`.

| House | Type and object state | Reserve result at configured maximum |
|---|---|---|
| SUI `0x2b699747b029164c9391bd2fa03b4db3d8205a8e5faefc7fad1e7c5c9f523fc2` | `0x008b…::casino::House`; version 1; vault 0 MIST; min 0.001 SUI; max 10 SUI; payout cap 1,960 bps; unpaused; round 0; locked reserve 0. | 10 × (19.60x payout + 0.025x fee) = **196.25 SUI** required; short by 196.25 SUI. |
| JASON `0x3f095614fc0c903138921da24ced99a7342025a19113be3383f2b9749b9eee86` | `0x008b…::casino::JasonHouse`; version 1109704976; vault 29,406,735,460 base units = 29,406.735460 JASON; min 1 JASON; max 100,000 JASON; payout cap 500 bps; unpaused; round 261; locked reserve 0. | 100,000 × (5.00x payout + 0.025x fee) = **502,500 JASON** required; short by **473,093.264540 JASON**. |

The SUI House's zero vault rules out any funded SUI release. The JASON House is
not paused on chain, so its on-chain state is not itself a safety lock. The
browser lock is still required; this audit did not pause or otherwise mutate
either House.

### Retired v4–v12 Casino Houses

These Houses belong to the separate legacy lineage, not the configured v3
standalone deployment. Their live objects are still shared and unpaused:

| House | Type and object state | Reserve result at configured maximum |
|---|---|---|
| SUI `0xe3d7a8dd7bbf3c838e974a9726f6a3e2efff602a5465249d5fd8a664429c3e2b` | Type origin `0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4::casino::House`; version 1; vault 0; max 10 SUI; payout cap 1,960 bps; unpaused; round 0; no dynamic reserve fields. | **196.25 SUI** required at the maximum House cap; short by 196.25 SUI. |
| JASON `0x077fb88be727cca2ea33b881278e062ed2de665a56fc9acf064bb440603d4bd8` | Type origin `0x57a0bbe112184a395e35494871a3f65e420fde2624ca6da8de1144021475d03b::casino::JasonHouse`; version 1024680310; vault 14,976,190,893 base units = 14,976.190893 JASON; max 10,000 JASON; payout cap 300 bps; unpaused; round 613; no dynamic reserve fields. | 10,000 × (3.00x payout + 0.025x fee) = **30,250 JASON** required; short by **15,273.809107 JASON**. |
| RevenueConfig `0x1e521a7c78f8f2150c0e8d912b9641ebf49d4a6765093ed10a748f891ccc6e89` | Shared; recipient `0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`; fee 250 bps. | Legacy configuration; do not use it for the current v3 target. |
| AdminCap `0x946bd5904a635dd9920df8124068b1caffc6350cac8ad8955ac5fa8541b86365` | Type `0x99d3…::casino::AdminCap`; directly owned by the same address. | Capability for the legacy lineage; not the configured v3 AdminCap. |

The old SUI and JASON Houses are distinct from the v3 Houses. The legacy JASON
House is live and unpaused despite having less vault balance than the
max-payout reserve for its configured maximum bet. The old package IDs are
explicitly rejected by the browser target guard; do not use them as a release
fallback.

### Slots package and capabilities

| Object/package | Mainnet evidence | Release relevance |
|---|---|---|
| Secure Slots package `0x1dd0fa764455d889a97b962020c089fa47344ae3405824091bebc4a113abfd41` | Package version 1; `slots` module present; `SlotHouse`, `AdminCap`, and payout types originate here. | Matches the app's standalone mainnet target. |
| UpgradeCap `0xc09ca5cf41435886372e7eb6ed45af91bdc3bf0bee38d494f68450bb2073597a` | Points to the secure package; directly owned by `0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`. | Direct address ownership was observed; custody was not established. |
| AdminCap `0xdd03f31eefb7e6ddbb92645bd494ba8b9303250298ffc6c72512ebe3b3cf5c2d` | Type `0x1dd…::slots::AdminCap`; directly owned by the same address. | Matches the configured secure package. |
| SUI Slot House `0x38645a914e4c48ad8646af9c2c337950de60feea2cd893d2233547ba11972081` | `0x1dd…::slots::SlotHouse<SUI>`; version 3; vault 0; max 0.1 SUI; paused; round 0; locked reserve 0. | 25x payout plus 2.5% fee requires **2.5025 SUI** at max bet. |
| JASON Slot House `0xe15f2d49492178305ab981ede632939e3c8da5170c9fc7d10acedf756c620224` | `0x1dd…::slots::SlotHouse<SUIPUMP>`; version 3; vault 0; max 2,500 JASON; paused; round 0; locked reserve 0. | 25x payout plus 2.5% fee requires **62,562.5 JASON** at max bet. |

The older isolated Slots lineage (`0x6aab…` / `0x738b…`) is not the app's
configured target and has different House types. Do not repoint the app to it.
The secure Slots source contains a 25x activation-reserve check, but the local
Slots README says that reserve-guard source is not yet published. The v1 ABI
does not reveal the deployed body of its admin functions, so the source check
cannot be credited as a live-chain guarantee.

### Historical published ABI, settlement, and browser targets

#### Casino

The v2 and v3 package-object ABIs both expose public
`commit_sui_round`/`commit_jason_round`, `reveal_*_round`,
`play_*_round_claimable`, and payout-claim entrypoints using the original
`0x008b…` House/RevenueConfig/RoundPayout types and SUI/SUIPUMP coins. Both
also expose the private-entrypoint `reveal_*_round_safe` path. This is a
visibility mismatch with the checked-in Casino source: it declares the
corresponding commit, public reveal stubs, claimable-play stubs, and claim
functions as private `entry fun`, while the live ABI reports those named
functions as `PUBLIC`. The v3 ABI also lists the new `resolve_*` functions for
the ten additional House games. A signature listing does not prove resolver
behavior or that a public entrypoint is a fail-closed stub; that is especially
important for the still-callable v2 package and shared House type origin.

The frontend's intended mainnet Casino target is v3. For codes 0–23, it builds
targets in the configured `casino` module and uses typed SUI or SUIPUMP
`commit_*_round`, `reveal_*_round_safe`, and separate `claim_*_payout` calls
with the configured House and RevenueConfig. It does not enable the claimable
one-transaction path on mainnet. However, `BROWSER_WAGERING_ENABLED` is false
and `JasonCasino` pauses all mainnet wagers. The local Casino source describes
public reveal/claimable methods as fail-closed, but that source does not prove
the body deployed in v2 or v3.

Blackjack has an additional mismatch: the live ABI exposes public
`open_*_blackjack`, `hit_*_blackjack`, and `stand_*_blackjack` entrypoints that
accept the original House and protocol Random; the checked-in source declares
the corresponding entry functions non-public. No controlled wallet preview
was run to settle this source/ABI and transaction-target discrepancy.

#### Poker and shared games

- **Poker:** the current `poker` ABI exposes public SUI/JASON table entrypoints.
  The local implementation settles the pot and fee through direct transfers
  from the shared table rather than a separate payout claim. The browser Poker
  wallet rail is explicitly paused. No release is approved until deployed
  visibility, settlement, and wallet-preview behavior are reconciled.
- **Horse-Race Pools and Tic-Tac-Toe:** the current v3 `shared_games` ABI has
  the create/join/play/settle/refund and claim entrypoints as private
  transaction entrypoints, with the module included in the v3 package. The
  mainnet browser gate still rejects shared games. No controlled wallet
  preview or release-specific test was run.

#### Slots

The secure Slots ABI is typed to the configured `0x1dd…::slots::SlotHouse<T>`
and `SlotCommitment<T>` / `SlotPayout<T>` objects. It exposes
`commit_slot_spin<T>` and `claim_slot_payout<T>` as public entrypoints,
`reveal_slot_spin_safe<T>` as a private entrypoint, and the older
`reveal_slot_spin<T>` public entrypoint. The checked-in secure source makes
that public reveal abort, but the ABI cannot confirm the deployed body.
`JasonSlotsArcade` targets `reveal_slot_spin_safe` for the standalone package.
The target is structurally correct; the empty paused Houses, reserve evidence,
deployed admin-body uncertainty, and missing controlled wallet preview still
block all five games.

### Historical per-game readiness matrix

No row below is cleared for a separately approved release. Common blockers:

- **C1 — Casino House funding:** SUI vault is zero; JASON is short of the
  configured 100,000-JASON maximum-bet House-wide reserve by 473,093.264540
  JASON. These are House-wide ceilings; they are not per-game payout claims.
- **C2 — Casino lineage and callable ABI:** current v3 Houses retain original
  type origin `0x008b…`; old v2 also has public ABI entrypoints against that
  type. Their deployed function bodies were not proven to abort.
- **C3 — No controlled release preview:** no dedicated testnet wallet
  fixtures were available; no mainnet wallet transaction was signed.
- **C4 — Move suite unavailable:** no Sui CLI is installed, so on-chain Move
  unit tests could not run.
- **C5 — Casino source/ABI visibility mismatch:** live v2/v3 ABI reports
  commit, public reveal, claimable-play, and claim functions as `PUBLIC`, while
  checked-in source declares those same functions as private `entry fun`.
- **C6 — Retired Casino path not release-verified:** the v10–v12 package
  lineage is still controlled by an UpgradeCap, its JASON House is unpaused
  and under-reserved at max bet, and the mainnet GraphQL package lookup did not
  return the v12 ABI.
- **S1 — Slots reserve and pause:** both secure Slot Houses are empty and
  paused; their max-bet reserves are 2.5025 SUI and 62,562.5 JASON.
- **S2 — Slots deployed reserve guard:** source has a reserve gate, but the
  current v1 package body was not established from its ABI.
- **S3 — No controlled Slots wallet preview:** no testnet wallet preview ran.

The next table covers the current v3 browser path. The retired v10–v12 path is
separately blocked under C6 and is not an alternate release target.

| Casino game | Code | Status | Game-specific finding / next safe action |
|---|---:|---|---|
| Jackpot | 0 | Blocked — C1–C5 | Generic round ABI only; verify deployed payout result and claim on controlled testnet after a fresh-lineage cutover. |
| Roulette Wheel | 1 | Blocked — C1–C5 | Generic round ABI only; verify wheel outcome encoding and gross payout against a controlled testnet settlement. |
| High / Low | 2 | Blocked — C1–C5 | Generic round ABI only; verify target/side semantics and payout against the deployed resolver before release. |
| Blackjack | 3 | Blocked — C1–C5 | Also has the public-ABI versus non-public-source mismatch for open/hit/stand; reconcile the exact deployed entrypoints and preview each action on testnet. |
| Plinko | 4 | Blocked — C1–C5 | Verify deployed lane/volatility payout behavior and House cap with controlled tests; no mainnet preview. |
| Coinflip | 5 | Blocked — C1–C5 | Generic round ABI only; verify result encoding and payout against deployed behavior. |
| RPS | 6 | Blocked — C1–C5 | Generic round ABI only; verify house-throw and tie/payout behavior against deployed behavior. |
| Limbo | 7 | Blocked — C1–C5 | Verify target/multiplier bounds and the deployed maximum payout calculation. |
| Mines | 8 | Blocked — C1–C5 | Verify mine layout, reveal, and settlement behavior against deployed behavior. |
| Keno | 9 | Blocked — C1–C5 | Verify number-draw and payout mapping against deployed behavior. |
| Hi / Lo | 10 | Blocked — C1–C5 | Verify card/rank encoding and deployed payout behavior. |
| Range | 11 | Blocked — C1–C5 | Verify target-band bounds and payout calculation against deployed behavior. |
| Tower | 12 | Blocked — C1–C5 | Verify floor sequence, outcome encoding, and payout behavior against deployed behavior. |
| Baccarat | 13 | Blocked — C1–C5 | Verify the two-draw result and settlement mapping against deployed behavior. |
| Crash | 14 | Blocked — C1–C5 | v3 ABI includes `resolve_crash`; ABI does not expose its body. Keep the package-specific House-game gate closed until a controlled test verifies cash-out and payout. |
| Sic Bo | 15 | Blocked — C1–C5 | Known release blocker: the deployed v3 behavior does not establish all-triples-lose semantics, while local source/client now encode all three dice and exclude all six triples. Do not target the old resolver; prove all 216 outcomes on a fresh package/testnet first. |
| Craps | 16 | Blocked — C1–C5 | v3 ABI includes `resolve_craps`; verify the full point sequence, result encoding, and payout in controlled tests. |
| Casino War | 17 | Blocked — C1–C5 | Verify tie handling and whether stake return is encoded consistently by the deployed resolver. |
| Dragon Tiger | 18 | Blocked — C1–C5 | Verify rank encoding, tie handling, and deployed payout mapping. |
| Bingo | 19 | Blocked — C1–C5 | v3 ABI includes `resolve_bingo`; verify draw count, winning condition, and payout in controlled tests. |
| Darts | 20 | Blocked — C1–C5 | v3 ABI includes `resolve_darts`; verify zone encoding and payout mapping in controlled tests. |
| Three Doors | 21 | Blocked — C1–C5 | v3 ABI includes `resolve_three_doors`; verify prize/bust mapping and payout in controlled tests. |
| Teddy Picker | 22 | Blocked — C1–C5 | v3 ABI includes `resolve_teddy_picker`; verify prize-tier probabilities and payout in controlled tests. |
| Duck Race | 23 | Blocked — C1–C5 | v3 ABI includes `resolve_duck_race`; verify lane/result encoding and payout in controlled tests. |
| Poker | — | Blocked — ABI/settlement review | Public live ABI and direct pot transfers do not match the source's non-public declarations; keep the explicit Poker wallet pause until reconciled and previewed. |

#### Historical Slots game readiness

Each game uses the same generic typed commit, safe reveal, and separate claim
flow. The game code is passed as `0`–`4`; the live ABI does not expose the
game-specific payout body.

| Slots game | Code | Status | Next safe action |
|---|---:|---|---|
| Afterburn | 0 | Blocked — S1–S3 | Keep locked; verify the deployed bonus/payout path and run the exact two-step wallet flow on testnet after reserve/source review. |
| Tidal Vault | 1 | Blocked — S1–S3 | Keep locked; verify the deployed pick schedule, payout ceiling, and claim flow on testnet. |
| Sunforge | 2 | Blocked — S1–S3 | Keep locked; verify its bonus path and payout cap against the deployed package on testnet. |
| Chronodrift | 3 | Blocked — S1–S3 | Keep locked; verify its retrigger/bonus path and payout cap against the deployed package on testnet. |
| Jadefire | 4 | Blocked — S1–S3 | Keep locked; verify its retrigger window, bonus path, and payout cap against the deployed package on testnet. |

#### Historical backlog reconciliation

The Casino README identifies **five**, not seven, backlog games. The two
additional names requested by the task are not present in the repository's
backlog list; they are recorded as unresolved inventory items instead of
inventing games.

Hidden-information games remain **BLOCKED · PROOF SETUP**: no game circuits, proving keys, trusted-setup records, or reviewed verifying keys exist.

| Backlog item | Status | Evidence / next safe action |
|---|---|---|
| Battlefield PvP | Blocked — privacy proof | No circuit, proving key, trusted-setup transcript, verifying key, on-chain state, or entrypoint. Complete independent proof design/review before contract work. |
| Dominoes | Blocked — privacy proof | Same missing proof artifacts plus no approved private-deal/hand-delivery protocol. Design and review those first. |
| Hangman | Blocked — privacy proof | No proof artifacts or approved production dictionary. Complete both before implementation. |
| Horse-Race Pools | Blocked — C3/C4 and mainnet UI gate | Module and private entrypoints exist in v3, but no controlled settlement preview was run; keep the mainnet shared-games gate closed. |
| Tic-Tac-Toe | Blocked — C3/C4 and mainnet UI gate | Module and private entrypoints exist in v3, but no controlled invite/join/settlement preview was run; keep the mainnet shared-games gate closed. |
| Unidentified backlog game 6 | Blocked — inventory gap | No name, source, or ABI entry is identified in the repository. Identify the intended game before release work. |
| Unidentified backlog game 7 | Blocked — inventory gap | No name, source, or ABI entry is identified in the repository. Identify the intended game before release work. |

Video Poker and Three-Card Poker are explicitly out of scope in the standalone
Casino release notes; neither is counted as a backlog item or release
candidate.

### Historical locks and verification

The inspected source/config keeps mainnet wagering locked: browser wagering is
globally disabled; `JasonCasino` pauses all mainnet wagers; the ten additional
House games require four exact-package attestations and explicitly reject the
current v3 package; shared games reject the mainnet target; Poker's wallet rail
is paused; Slots' `SLOTS_MAINNET_RELEASE_ENABLED` is false and
`SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID` is null. No flag was changed.

Checks completed:

- `pnpm --filter @workspace/scripts run test:casino` — passed 10 static tests;
  five optional live testnet transactions were skipped because controlled
  fixtures were unavailable.
- `pnpm --filter @workspace/scripts run test:house-games-safety` — passed 9.
- `pnpm --filter @workspace/scripts run test:sicbo-safety` — passed 3.
- `pnpm --filter @workspace/scripts run test:shared-games-safety` — passed 6.
- `pnpm --filter @workspace/scripts run test:slots-activation-safety` — passed
  10.
- `pnpm --filter @workspace/scripts run test:hidden-game-privacy` — checks
  that the privacy backlog in this audit remains blocked.
- `pnpm --filter @workspace/scripts run typecheck` — passed.
- `sui move test` — not run; the Sui CLI is not installed in this workspace.

**Next safe action:** keep all gates closed; run Move unit tests and controlled
testnet wallet previews against the exact reviewed source/package, then prepare
the separately reviewed fresh Casino lineage and reserve plan. The hidden-game
proof work and Slots reserve/source review remain separate blockers.
