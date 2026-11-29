# JASON Slot Arcade — standalone Sui Move package

This is a new package for five slots only. It does not upgrade or call into the
existing `jason-casino` package. Its SUI and JASON houses are new, independent
reserves and begin paused.

All transaction entrypoints are private `entry fun` functions rather than
`public entry fun` functions. Wallets call them directly as transaction
targets; other Move packages cannot compose the random reveal into a wrapper
that inspects the house and aborts selectively. This source change does not
change any already-published slots package or protect its existing houses.

## Production status and no-service-pause cutover

The legacy mainnet package v1 at
`0x44771c8023d37bbe389ca6e706d3790ca02ddfc35d113486e7638bdfcd8e71dd` and its
JASON House at
`0x942adc6ec7de99043f3c42ab25458a7042fd50fa3ecaec4f286a6f127fd79716` remain
on the previously published code. A read-only GraphQL check on November 29,
2026 found that House unpaused at round 349. The live vault and pause state can
change; query them again before any transaction.

The web service can stay online during remediation, but the old House remains
directly callable until it is paused. For a no-service-pause cutover:

1. Publish this corrected source as a fresh package; do not assume the old
   package or its UpgradeCap changes its existing House's behavior.
2. Create fresh typed houses, verify their package lineage, pause state, reserve
   accounting, and payout events, then fund and test them.
3. Rebuild the website with only the new package and house IDs, and verify a
   confirmed test round uses those objects.
4. After traffic has moved, pause the legacy House and secure its remaining
   funds. A browser cutover alone does not stop direct calls to the old House.

Do not use the legacy IDs in a production wagering configuration. The security
regression checks in `contracts/test-vault-drain-protections.mjs` verify the
local source only; they are not proof that a published package was upgraded.

## Games and verified bonus rules

The package exposes one `commit_slot_spin` / `reveal_slot_spin` rail with five
game IDs:

| ID | Game | On-chain bonus |
| --- | --- | --- |
| `0` | Neon Afterburn | Four expanding-wild free spins, each paid from an 11% virtual stake. |
| `1` | Tidal Vault | Three protocol-random treasure reveals using the prize schedule below. |
| `2` | Sunforge Reels | Four expanding-wild free spins, each paid from an 11% virtual stake. |
| `3` | Chronodrift | Three free spins at increasing 1x, 2x, and 3x multipliers, paid from a 20% virtual stake. |
| `4` | Jadefire Fortune | Free spins paid from a 9% virtual stake, with up to six scatter retriggers (ten spins maximum). |

Every reveal resolves the base 5x3 grid and any bonus sequence inside Move using
Sui protocol randomness. `SlotRoundEvent` contains the base grid, winning
paylines, bonus grids or treasure codes, per-step payouts, and final payout.
The browser must display only this confirmed event. A win produces an owned
`SlotPayout<T>` object; `claim_slot_payout` transfers it in a separate approval.
The UI must validate the event and payout object before showing a win.

The line schedule is 0.18x / 0.60x / 3.00x for 3 / 4 / 5 matching symbols on
each of ten paylines. Tidal Vault's three equally likely prize codes pay
`0x, 0x, 0.20x, 0.20x, 0.30x, 0.30x, 0.50x, 0.80x` of the wager. Bonus
"virtual stakes" are payout bases only; they are not additional player charges.
The immutable round payout ceiling is 25x the wager, and bonus prizes are
trimmed to that cap. A 2.5% fee is sent to the same fixed revenue address used
by the main casino.

`scripts/rtp-analysis.mjs` independently enumerates the exact expected
uncapped payout from the symbol probabilities and bonus rules. The uncapped
RTP is a conservative upper bound because the on-chain 25x cap can only lower
player payouts. Its current estimates are 90.53% for Afterburn, 90.58% for
Tidal Vault, 90.53% for Sunforge, 90.53% for Chronodrift, and 91.27% for
Jadefire. After the 2.5% fee, those bounds imply at least a 6.23% house margin
for every game. This internal calculation is not a third-party audit; obtain
independent sign-off before production funding.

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