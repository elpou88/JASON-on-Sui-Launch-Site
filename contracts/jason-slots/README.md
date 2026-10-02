# JASON Slot Arcade — standalone Sui Move package

This is a new package for five slots only. It does not upgrade or call into the
existing `jason-casino` package. Its SUI and JASON houses are new, independent
reserves and begin paused.

## Games and verified bonus rules

The package exposes one `commit_slot_spin` / `reveal_slot_spin` rail with five
game IDs:

| ID | Game | On-chain bonus |
| --- | --- | --- |
| `0` | Neon Afterburn | Four free spins; each expands a randomly chosen reel to wilds. |
| `1` | Tidal Vault | Three protocol-random treasure reveals. |
| `2` | Sunforge Reels | Four free spins; each expands a randomly chosen reel to wilds. |
| `3` | Chronodrift | Three free spins at increasing 1x, 2x, and 3x feature multipliers. |
| `4` | Jadefire Fortune | Four free spins, with up to six scatter retriggers (ten spins maximum). |

Every reveal resolves the base 5x3 grid and any bonus sequence inside Move using
Sui protocol randomness. `SlotRoundEvent` contains the base grid, winning
paylines, bonus grids or treasure codes, per-step payouts, and final payout.
The browser must display only this confirmed event. A win produces an owned
`SlotPayout<T>` object; `claim_slot_payout` transfers it in a separate approval.
The UI must validate the event and payout object before showing a win.

The initial line schedule is 0.18x / 0.60x / 3.00x for 3 / 4 / 5 matching
symbols on a fixed set of ten paylines. The immutable round payout ceiling is
25x the stake; bonus prizes are trimmed to that cap so the displayed steps add
up exactly to the confirmed payout. A 2.5% fee is sent to the same fixed
revenue address used by the main casino. The initial expected-return estimate
must be independently reviewed before production funding.

## Reserve and timeout protections

- Each house starts paused and is a separate typed SUI or JASON object.
- A commit locks the wager and reserves the full 25x payout ceiling plus the
  fee from pre-existing vault liquidity.
- `locked_reserve` tracks every outstanding commitment. Even while paused,
  admin withdrawals cannot consume liquidity committed to pending rounds.
- Sui protocol randomness is read only during reveal, after the wager was
  irrevocably locked.
- An unrevealed round expires after five minutes; anyone can expire it. The
  stake is settled as a loss, its fee is paid, and the reserve is released.
- Admin operations require `AdminCap`; withdrawals require a paused house and
  preserve the remaining commitments' reserve.

## Build and publish

Use the same Sui CLI release as the main casino package:

```sh
cd contracts/jason-slots
sui --version
sui move build
sui move test
sui client publish --gas-budget 100000000 .
```

The package has a local dependency on `contracts/suipump` for the JASON coin
type. Publishing returns a new `AdminCap`; protect it like a treasury
administrator capability. Do not copy it into the frontend or server secrets.

Create each house with `create_sui_house` / `create_jason_house`, fund them using
`deposit<SUI>` / `deposit<SUIPUMP>`, set final limits if needed, then unpause
only after checking reserves and test transactions. To configure the web app,
set these public build-time variables to the deployed package ID and the two
new shared house IDs:

```text
VITE_JASON_SLOTS_ENABLED=true
VITE_JASON_SLOTS_PACKAGE_ID=0x...
VITE_JASON_SLOTS_SUI_HOUSE_ID=0x...
VITE_JASON_SLOTS_JASON_HOUSE_ID=0x...
```

The app stays locked when these values are absent or malformed. Never copy the
existing casino package or House IDs into these new settings. Publish, ABI
verification, house creation/funding, and a production go-live review are
separate required steps; source code alone does not enable real wagers.