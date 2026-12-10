# JASON Slot Arcade — legacy Sui Move package

This is the source for the standalone slots package. It remains separate from
the main casino package. It is not the current browser target.

The v2 source preserves the published `reveal_slot_spin` name as a public stub
that aborts, and moves random settlement to `reveal_slot_spin_safe`.

## Mainnet status and legacy-call containment

This package's v2 at
`0x0e4a2851a38645532b96790f359e99662a8b184b1680932e20a0bbeaa002e778`,
published by upgrade transaction
`2BLE3NcLz6Wk5QqHBzmAdWTQzQTxYDhSLjTpNRWBGbHG`. The original v1 package ID
`0x44771c8023d37bbe389ca6e706d3790ca02ddfc35d113486e7638bdfcd8e71dd` remains
callable and its type origin is retained by existing houses. The JASON House at
`0x942adc6ec7de99043f3c42ab25458a7042fd50fa3ecaec4f286a6f127fd79716` is
shared between versions. A 2026-12-10 read-only check found it paused at round
349, with 16,557.495 JASON in its vault and 250.25 JASON locked. Its pause
transaction was `AWoEeEbz7F8AVEV5vmpBmPVUcxSjCMUT7AZmXmBpdczK`. A prior read found
one expired commitment; recheck the owner and deadline before any action.
Expiring it settles the stake as a loss and requires separate explicit approval.

The web service can stay online, but prior package IDs remain callable at the
protocol level. The frontend must target the secure package; this does not
revoke either legacy package or make old entrypoints impossible to call directly.

The current app targets the separate secure package
`0x1dd0fa764455d889a97b962020c089fa47344ae3405824091bebc4a113abfd41`, not this
legacy package or the isolated v2 package
`0x738b4e99fcbf465da573705967488f67ff4b390527222ef11488cc58f721e7bb`. The
isolated v2 package exposes `reveal_slot_spin_safe` as a public entrypoint and
cannot be made transaction-only by a compatible upgrade. Do not target or
publish either legacy package for mainnet wagering.

The standalone v2 ABI has a public `reveal_slot_spin` entrypoint and a private
`reveal_slot_spin_safe` entrypoint. The former is a fail-closed stub. Both v1
and v2 remain callable, so a paused shared House is not a package revocation.
Keep the browser wagering lock enabled and do not unpause or settle the legacy
House without a separate review and approval.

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

## Legacy source maintenance

Use the same Sui CLI release as the main casino package:

```sh
cd contracts/jason-slots
sui --version
sui move build
sui move test
```

These commands only build and test local source; they do not verify the published
package. Do not add a publish command here. The current secure package and its
empty, paused Houses are documented in `../jason-slots-secure/README.md` and
`../jason-slots-secure/Published.mainnet.json`. Any new mainnet publish or House
change needs exact effects, separate approval, and an independent release review.