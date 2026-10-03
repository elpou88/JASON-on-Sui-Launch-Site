---
name: JASON slots mainnet deployment
description: Public mainnet package and capability IDs, and the rule for verifying live slots state.
---

The standalone JASON slots package is deployed on mainnet at `0x44771c8023d37bbe389ca6e706d3790ca02ddfc35d113486e7638bdfcd8e71dd` (version 1). Its `AdminCap` is `0x2d8af6b99aeab6bac581bef7f216162d3fe1a069cf4e1a329c8ec210347f5c1e` and `UpgradeCap` is `0x2f6b812bb7d86fcb20117a54020172c62c1f1957a25c76daa3fe190b8a721e17`. The SUI house is `0xc3df0ca2239da0c1e7c853d60e79ecf8e9d8c13daaeaa5b02185753c4d7bbe0e`; the JASON house is `0x942adc6ec7de99043f3c42ab25458a7042fd50fa3ecaec4f286a6f127fd79716`.

The local checkout may lack `Published.toml` even when these objects exist on mainnet.

**Why:** The user supplied the deployment record after the assistant incorrectly inferred no deployment from missing local metadata; mainnet GraphQL then confirmed the package, capabilities, and houses.

**How to apply:** Query mainnet GraphQL immediately before any transaction to verify current package, capability ownership, and each house's pause, vault, and reserve state. Never infer deployment absence from local metadata alone; house state is mutable.