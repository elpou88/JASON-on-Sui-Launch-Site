---
name: JASON slots mainnet deployment
description: Public mainnet package and capability IDs, and the rule for verifying live slots state.
---

The standalone JASON slots package is deployed on mainnet at `0x44771c8023d37bbe389ca6e706d3790ca02ddfc35d113486e7638bdfcd8e71dd` (version 1). Its `AdminCap` is `0x2d8af6b99aeab6bac581bef7f216162d3fe1a069cf4e1a329c8ec210347f5c1e` and `UpgradeCap` is `0x2f6b812bb7d86fcb20117a54020172c62c1f1957a25c76daa3fe190b8a721e17`. The SUI house is `0xc3df0ca2239da0c1e7c853d60e79ecf8e9d8c13daaeaa5b02185753c4d7bbe0e`; the JASON house is `0x942adc6ec7de99043f3c42ab25458a7042fd50fa3ecaec4f286a6f127fd79716`.

The local checkout may lack `Published.toml` even when these objects exist on mainnet.

The v1 live slots package is vulnerable to selective reveal abort-and-retry. The transaction-only reveal and reserve/House-binding protections in the current source are not deployed to that package. A frontend change alone cannot stop direct calls to the legacy House.

**Why:** Mainnet GraphQL confirmed that the older package and its active House remain deployed; local source changes do not alter published Move code.

**How to apply:** Query mainnet GraphQL immediately before any transaction to verify current package, capability ownership, and each house's pause, vault, and reserve state. For a no-service-pause remediation, bring up fresh package and house objects in parallel, cut over only after verification, then pause and secure the legacy House. Never infer deployment absence from local metadata alone; house state is mutable.