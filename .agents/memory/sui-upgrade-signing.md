---
name: Sui upgrade signing
description: Durable checks for deploying a Sui Move package upgrade from this workspace.
---

Use the Sui CLI release matching the package's recorded toolchain/network release rather than assuming the newest CLI is compatible. Before broadcasting, derive the configured signer address and compare it to the on-chain owner of the UpgradeCap; then run the exact upgrade as a mainnet dry run and only broadcast after it succeeds.

Only sign upgrade bytes compiled from the exact source intended for deployment. Confirm persistent object layouts remain compatible with the published package; never use cached bytecode when its embedded source differs from the current source. `--verify-deps` does not prove that the package build matches the workspace source.

**Why:** A successful dry-run validates the supplied bytecode, not that it contains current safety changes or preserves the deployed objects' layouts.

**How to apply:** Compare the built package and persistent layouts against the current source and published package before serializing or signing an upgrade.

On this Replit Nix image, the Rust toolchain can be older than the compiler required by the matching Sui CLI source release. Use the checksum-verified official Linux release binary instead of compiling it; the release archive is large, so extract only the `sui` executable. Keep the CLI config in an explicitly chosen temporary directory and remove it after use. Even a fresh temporary config can auto-generate a keypair and mnemonic; never display that output.

**Why:** A valid-looking wallet secret may control a different address than the UpgradeCap, and a successful local build does not prove that the signer can authorize the on-chain upgrade. Even offline `sui move build` commands may initialize a client wallet; shell-call temporary storage may also disappear between calls.

**How to apply:** Keep private keys in Replit Secrets, never print them, verify the active CLI address against the live cap owner, and use an isolated temporary config with output redirected. Keep sanitized artifacts needed across calls in an ignored workspace cache, not `/tmp`. Preserve the exact serialized transaction bytes through dry-run, signing, and execution; record only public deployment metadata after finalization.