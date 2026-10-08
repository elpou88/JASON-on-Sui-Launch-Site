---
name: Sui upgrade signing
description: Durable checks for deploying a Sui Move package upgrade from this workspace.
---

Use the Sui CLI release matching the package's recorded toolchain/network release rather than assuming the newest CLI is compatible. Before broadcasting, derive the configured signer address and compare it to the on-chain owner of the UpgradeCap; then run the exact upgrade as a mainnet dry run and only broadcast after it succeeds.

On this Replit Nix image, the Rust toolchain can be older than the compiler required by the matching Sui CLI source release. Use the checksum-verified official Linux release binary instead of compiling it; the release archive is large and includes debug binaries, so extract only the `sui` executable. Keep the CLI config in an explicitly chosen temporary `HOME` and remove it after signing.

**Why:** A valid-looking wallet secret may control a different address than the UpgradeCap, and a successful local build does not prove that the signer can authorize the on-chain upgrade. On this image, compiling the CLI also fails when Rust is below the release's minimum version, while extracting the entire archive wastes substantial disk space.

**How to apply:** Keep private keys in Replit Secrets, never print them, verify the active CLI address against the live cap owner, and use a temporary config directory. Preserve the exact serialized transaction bytes through dry-run, signing, and execution; record only public deployment metadata after finalization.