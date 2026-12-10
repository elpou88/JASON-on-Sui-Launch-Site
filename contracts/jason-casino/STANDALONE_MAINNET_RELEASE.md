# Casino mainnet release and cutover status

**Read-only status:** 2026-12-10

**Decision:** The fresh Casino package and Houses are deployed, but browser wagering remains locked. This document supersedes the pre-publish checklist below; it contains no commands for submitting mainnet transactions.

## Current deployment

The Casino uses one fresh package lineage. The package is version 1 at
`0xfd4db7b6abd1910eccc6c990e2bc178b09c7cef609f8f06a6cd949c1dc131030`;
its compiled bundle digest is
`22b96409ad08a7f9ff855da7d17d153b00289af989d8798432a97d25db2db106`, and its
publish transaction digest is
`8MUQSivTGdt1513NQMbfoSWFdFThkHFFdWnUGcFgCY4C`. It was published as a fresh
type lineage, not as an upgrade. The former v1–v3 and v4–v12 package lineages
remain on chain and callable.

The published package contains `casino`, `poker`, `shared_games`, and `slots`
modules. The Poker module was not removed from this already-published package;
the browser does not expose it for play. Do not treat the module's presence as
approval to use Poker or Slots.

The package includes:

- SUI and JASON Houses and a fixed-fee RevenueConfig;
- commit/reveal/expiry settlement and separate payout claims;
- House games with codes 0–23, including the corrected Sic Bo result format;
- private transaction entrypoints in the reviewed live ABI.

The 2026-12-10 GraphQL recheck returned 126 `casino` functions, including 52
entrypoints; all 52 are `PRIVATE`. The package also exposes 20 private Poker,
21 private shared-game, and 7 private Slots entrypoints. The SUI House,
JASON House, and RevenueConfig object types all use the exact fresh package
type origin. Live package-object digest:
`Gj2pr96JQRzCppGwrjSdzX6or8ACVWkDMo8FtJpYimFW`.

The current live package disassembly was inspected for result behavior. The
local build bytecode hash did not match the deployed module hash, so this
verification is based on the published disassembly, not a claim that the
current local build reproduces the published bytes.

## Published objects and current reserve checks

The new SUI House is
`0x335d3b6fd98005bd82f621f1a988c54bd7e83ed68295866cad9beb7b12454be0`.
Its latest recorded state is unpaused with a 2 SUI vault, 0.001–0.05 SUI
limits, a 1,960 bps payout cap, and round 0. The maximum-bet reserve is
0.98125 SUI.

The new JASON House is
`0x5a83c77db891d65f6457a3a27fe828d86531b4d8463bc8008873da5d5006548a`.
Its latest recorded state is unpaused with 10,100 JASON, 1–1,000 JASON limits,
a 500 bps payout cap, and round 0. The maximum-bet reserve is 5,025 JASON.

RevenueConfig
`0x45a238693e0a4a7438185754ab3d8e8c0eb38a3bc8efa41c84042f653a6cb943`
uses a fixed 250 bps fee and the configured recipient
`0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`.
These three object types begin with the fresh `0xfd4…` package origin.

`Published.fresh.mainnet.json` records the publish, support-object creation,
House activation, and funding state. Separate approvals were collected before
those previously completed transactions. No mainnet transaction was signed or
submitted during this verification.

## Sic Bo and local verification

The published Sic Bo resolver encodes the three dice as
`first * 100 + second * 10 + third`. The client decodes each die, recomputes the
total, verifies the selected side, rejects every triple, and checks the exact
win flag and payout. Low is 4–10, high is 11–17, and a win returns 1.90× gross.

The pinned Sui CLI 1.85.2 Move suite passed all 53 tests, including exhaustive
coverage of all 216 dice outcomes. The TypeScript Sic Bo regression tests also
passed. These tests do not replace a controlled wallet preview.

The live Bingo contract remains the earlier one-of-four exact-match game at
3.80× gross. The planned paid Bingo format—100 unique numbers per card, 20
calls, 10 hits, and 1.60× gross—is not in the published package and stays
locked.

## Legacy package and House exposure

A fresh package origin isolates the new Houses from older package types. It
does **not** revoke old packages or protect old Houses from calls to their
original lineage.

The original Casino lineage includes package IDs:

- v1: `0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0`
- v2: `0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde`
- v3: `0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f`

The 2026-12-10 read-only recheck found the v1–v3 SUI House
`0x2b699747b029164c9391bd2fa03b4db3d8205a8e5faefc7fad1e7c5c9f523fc2`
unpaused with a zero vault, a 10 SUI maximum bet, and round 0. The v1–v3
JASON House
`0x3f095614fc0c903138921da24ced99a7342025a19113be3383f2b9749b9eee86`
was unpaused with 29,406.735460 JASON, a 100,000 JASON maximum bet, a 500 bps
payout cap, and round 261. Its maximum-bet reserve is 502,500 JASON, a
shortfall of 473,093.264540 JASON.

The separate retired v4–v12 lineage also remains callable and has its own
unpaused Houses. The 2026-12-10 read-only check found its SUI House
`0xe3d7a8dd7bbf3c838e974a9726f6a3e2efff602a5465249d5fd8a664429c3e2b`
empty and unpaused with a 10 SUI maximum bet, and its JASON House
`0x077fb88be727cca2ea33b881278e062ed2de665a56fc9acf064bb440603d4bd8`
unpaused with 14,976.190893 JASON, a 10,000 JASON maximum bet, and a 300 bps
cap. Its maximum-bet reserve is 30,250 JASON, a shortfall of 15,273.809107
JASON. The full v4–v12 package IDs and capability inventory are in the
historical audit. Do not conflate either old lineage with the new `0xfd4…`
Houses.

No old House was paused, drained, funded, or otherwise changed during this
verification. Any legacy pause, withdrawal, or migration requires a separate
review of the exact transaction effects and a separate explicit approval.
Neither the fresh package nor a browser lock disables old package entrypoints.

## Browser release gates

The browser still blocks mainnet wagering. `BROWSER_WAGERING_ENABLED` is
`false`, and the mainnet wallet-wagering pause remains active. The current
configuration pins the fresh package, ABI, and House checks, but no controlled
wallet-preview pin has been set. This keeps both the ordinary Casino rail and
the additional House-game rail locked.

Before any release flag changes, the exact SUI and JASON commit/reveal/claim
transactions must pass a controlled wallet preview for the published package.
The preview must show the intended stake, no outcome-dependent payout, and
the correct claim behavior. Any real-money transaction used to obtain that
evidence needs separate explicit approval before signing.

Keep these release gates distinct:

1. **Package and ABI:** exact mainnet package and live entrypoints/results
   verified for the target.
2. **House state and reserve:** the exact fresh House types, limits, vaults,
   fees, and outstanding liabilities verified.
3. **Wallet preview:** controlled SUI and JASON previews pass for the exact
   transaction flows.
4. **Legacy exposure:** old unpaused Houses remain a separate risk. Any action
   to pause, withdraw, or migrate them requires exact effects and separate
   approval.
5. **Paid Bingo:** contract change and payout tests are separate from the
   published one-of-four Bingo resolver.

Do not enable wagering, set the wallet-preview pin, or alter legacy Houses
until the relevant checks and approvals are complete. See
[`MAINNET_GAME_RELEASE_AUDIT.md`](MAINNET_GAME_RELEASE_AUDIT.md) for the full
read-only package, ABI, game, House, and legacy-lineage inventory.
