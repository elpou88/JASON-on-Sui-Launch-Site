---
name: Published Move ABI verification
description: How to handle mismatches between local Move sources and the package users actually sign against.
---

Before selecting a Move entrypoint in a wallet transaction, verify that the configured published package exposes that function as an entrypoint on the target network. Local source and Published.toml can describe newer session flows than the live package.

**Why:** A wallet simulator fails before signing when a target function is absent from the deployed package, producing an “unable to find function” error that can look like a wager or wallet problem.

**How to apply:** Query the live package ABI through the current Sui GraphQL API, then choose a compatible published entrypoint or keep the UI flow disabled until the contract upgrade is published. Keep single-transaction fallbacks visibly distinct from multi-step session UX.

Exact entrypoint names matter even when local Move source and frontend intent match; verify every wallet target, including suffixes used for host/admin actions.