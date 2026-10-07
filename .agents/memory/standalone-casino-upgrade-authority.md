---
name: Standalone casino upgrade authority
description: Live UpgradeCap identity and custody checks for the standalone JASON casino package.
---

As verified on 2026-10-07, the standalone mainnet package `0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0` has UpgradeCap `0x85b08c4200d10de9a54d2e25b7a362c9a68855fb6dc4d9f7aaede4e1b939abbe`, owned by `0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`. The active AdminCap is owned by that same account. The UpgradeCap recorded in `contracts/jason-casino/Published.toml` belongs to the retired package lineage.

**Why:** The standalone package was a fresh publish and has its own UpgradeCap; using the historical cap would target a different package. The release guide calls for separate multisig/timelock custody, while the verified live state has both capabilities on one account.

**How to apply:** Before any mainnet upgrade, re-query the live package, UpgradeCap owner/version, and spendable gas coins. Do not use the historical `Published.toml` capability or put signing keys in the server environment.
