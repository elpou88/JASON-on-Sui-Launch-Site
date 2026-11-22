---
name: JASON sports settlement
description: Boundary between ESPN fixture discovery and real mainnet sports betting.
---

The JASON sports package is published on mainnet, but its deployed v1 ABI can differ from the newer local Move source. The configured package currently exposes single-offer entrypoints; accumulator entrypoints are not present in that live ABI. ESPN is only fixture discovery, not an oracle or dependable quota-backed service.

**Why:** A live Sui GraphQL query confirmed that the deployed package version does not include all entrypoints in local source, and ESPN's scoreboard endpoint rejected tested multi-day date ranges. Treating local source or assumed API behavior as the deployed contract would risk invalid transactions or lost fixture coverage.

**How to apply:** Query the configured package's live ABI before building wallet calls; keep accumulator actions disabled until those entrypoints are actually published. Keep ESPN requests bounded and cached, preserve prior fixtures when individual league/date requests fail, and verify the on-chain oracle/revenue configuration before enabling settlement.