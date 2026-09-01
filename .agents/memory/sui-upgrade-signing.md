---
name: Sui upgrade signing
description: Durable checks for deploying a Sui Move package upgrade from this workspace.
---

Use the Sui CLI release matching the package's recorded toolchain/network release rather than assuming the newest CLI is compatible. Before broadcasting, derive the configured signer address and compare it to the on-chain owner of the UpgradeCap; then run the exact upgrade as a mainnet dry run and only broadcast after it succeeds.

**Why:** A valid-looking wallet secret may control a different address than the UpgradeCap, and a successful local build does not prove that the signer can authorize the on-chain upgrade.

**How to apply:** Keep private keys in Replit Secrets, never print or persist them, and record only public deployment metadata in the package documentation after the finalized transaction is verified.