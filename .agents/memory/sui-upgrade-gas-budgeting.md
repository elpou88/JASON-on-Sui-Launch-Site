---
name: Sui upgrade gas budgeting
description: Gas preflight constraints for Sui package upgrades from this workspace.
---

Use the exact Sui CLI release recorded by the package and pass an explicit `--gas-budget` during an upgrade dry run. The CLI's implicit upgrade budget can be vastly larger than the actual package cost. Confirm the selected `Coin<SUI>` objects and their spendable balances with `sui client gas`; an aggregate address balance may include funds that are not available as gas objects.

**Why:** An upgrade dry run can fail with `InsufficientGas` even when the simulated gas-used fields are small if the explicit gas objects cannot cover the selected budget. Broadcasting under that condition is unsafe and should be deferred until the signer is funded.

**How to apply:** Treat a failed dry run as a hard stop. Reconcile the UpgradeCap and gas-object versions after the failure, then rerun the exact dry run only after additional spendable gas is available.