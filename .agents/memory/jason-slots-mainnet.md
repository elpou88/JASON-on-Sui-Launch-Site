---
name: JASON slots mainnet deployment
description: Public mainnet package and capability IDs, and the rule for verifying live slots state.
---

The standalone JASON slots package is active on mainnet at v2 `0x0e4a2851a38645532b96790f359e99662a8b184b1680932e20a0bbeaa002e778`; v1 `0x44771c8023d37bbe389ca6e706d3790ca02ddfc35d113486e7638bdfcd8e71dd` remains callable and is the original type origin. Its `AdminCap` is `0x2d8af6b99aeab6bac581bef7f216162d3fe1a069cf4e1a329c8ec210347f5c1e` and `UpgradeCap` is `0x2f6b812bb7d86fcb20117a54020172c62c1f1957a25c76daa3fe190b8a721e17`, now at version 2. The SUI house is `0xc3df0ca2239da0c1e7c853d60e79ecf8e9d8c13daaeaa5b02185753c4d7bbe0e`; the JASON house is `0x942adc6ec7de99043f3c42ab25458a7042fd50fa3ecaec4f286a6f127fd79716`.

The local checkout may lack `Published.toml` even when these objects exist on mainnet.

The upgraded v2 source uses a fail-closed legacy reveal and a safe transaction target, but the old v1 package ID remains callable. The existing shared House retains the v1 type origin, so an in-place upgrade does not isolate old code from it. A frontend change alone cannot stop direct calls to the legacy House.

**Why:** Mainnet GraphQL confirmed that the older package and its active House remain deployed; local source changes do not alter published Move code.

**How to apply:** Query mainnet immediately before any transaction to verify package, capability ownership, and each House's pause, vault, and reserve state. Use v2 as the only app call target, but do not claim v1 is revoked. Isolating new calls from old code requires fresh type origins and House objects plus a verified asset/pending-round cutover; then pause legacy Houses. Never infer deployment absence from local metadata alone.