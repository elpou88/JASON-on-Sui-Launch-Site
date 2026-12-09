---
name: Sui mainnet publish bundles
description: Build and validate fresh Sui package bytecode for a mainnet publish.
---

For a fresh package with local dependencies, build a mainnet bytecode bundle with the pinned Sui CLI using `--build-env mainnet --dump-bytecode-as-base64 --no-tree-shaking`. Validate `test_mode: false`, `root_as_zero: true`, the mainnet environment, exact dependencies, and each bundle module against the compiled files before preparing a publish transaction.

**Why:** Default dependency tree-shaking can attempt RPC package fetches and fail even when the dependency source is local. A default-environment build can also use the old published root address, which is not a fresh package candidate.

**How to apply:** Use the offline dump for bundle creation, then simulate the exact serialized transaction with a single spendable gas coin. Never sign or submit a build that lacks the fresh-root and dependency checks.
