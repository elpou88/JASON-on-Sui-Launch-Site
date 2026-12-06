# JASON Slot Arcade — standalone Sui Move package

This is the source for the standalone slots package. It remains separate from
the main casino package and uses its existing SUI and JASON houses.

The v2 source preserves the published `reveal_slot_spin` name as a public stub
that aborts, and moves random settlement to `reveal_slot_spin_safe`.

## Production status and legacy-call containment

The active mainnet package is v2 at
`0x0e4a2851a38645532b96790f359e99662a8b184b1680932e20a0bbeaa002e778`,
published by upgrade transaction
`2BLE3NcLz6Wk5QqHBzmAdWTQzQTxYDhSLjTpNRWBGbHG`. The original v1 package ID
`0x44771c8023d37bbe389ca6e706d3790ca02ddfc35d113486e7638bdfcd8e71dd` remains
callable and its type origin is retained by existing houses. The JASON House at
`0x942adc6ec7de99043f3c42ab25458a7042fd50fa3ecaec4f286a6f127fd79716` is
shared between versions and is currently paused. Pause transaction:
`AWoEeEbz7F8AVEV5vmpBmPVUcxSjCMUT7AZmXmBpdczK`. The latest read found one
expired commitment with a `250250000` reserve still locked. Expiring it settles
the stake as a loss, so do not send that transaction without explicit approval.
The live vault, commitment, and pause state can change; recheck them before any
transaction.

The web service can stay online, but prior package IDs remain callable at the
protocol level. The frontend must target v2 only; this does not revoke v1 or
make old entrypoints impossible to call directly.

Keep the browser wagering lock enabled. The live v2 ABI has a fail-closed public
`reveal_slot_spin` stub and a separate safe reveal entrypoint; v1 remains
callable. Pausing the shared House blocks new commits through both versions, but
does not revoke old package IDs or settle pending commitments. Do not fund or
unpause this House until the expired commitment and legacy call paths have been
reviewed.

The security regression checks in `contracts/test-vault-drain-protections.mjs`
verify the local source only; they are not proof that a published package was
upgraded.

## Games and verified bonus rules

The source exposes one `commit_slot_spin` / `reveal_slot_spin_safe` rail with five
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