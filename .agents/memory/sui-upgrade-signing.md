---
name: Sui upgrade signing
description: Durable checks for deploying a Sui Move package upgrade from this workspace.
---

Use the Sui CLI release matching the package's recorded toolchain/network release rather than assuming the newest CLI is compatible. Before broadcasting, derive the configured signer address and compare it to the on-chain owner of the UpgradeCap; then run the exact upgrade as a mainnet dry run and only broadcast after it succeeds.

On this Replit Nix image, the Rust toolchain can be older than the compiler required by the matching Sui CLI source release. Use the checksum-verified official Linux release binary instead of compiling it; the release archive is large, so extract only the `sui` executable. Keep the CLI config in an explicitly chosen temporary directory and remove it after use. Even a fresh temporary config can auto-generate a keypair and mnemonic; never display that output.

**Why:** A valid-looking wallet secret may control a different address than the UpgradeCap, and a successful local build does not prove that the signer can authorize the on-chain upgrade. On this image, compiling the CLI also fails when Rust is below the release's minimum version; unpacking the whole release archive can exceed temporary disk space.

**How to apply:** Keep private keys in Replit Secrets, never print them, verify the active CLI address against the live cap owner, and use an isolated temporary config. For build/test-only runs, keep any auto-created test identity confined to that disposable directory. Preserve the exact serialized transaction bytes through dry-run, signing, and execution; record only public deployment metadata after finalization.