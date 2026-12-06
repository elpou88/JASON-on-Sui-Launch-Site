---
name: Standalone casino upgrade authority
description: Live UpgradeCap identity and custody checks for the standalone JASON casino package.
---

The active standalone casino package is v3 `0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f`, upgraded from v2 `0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde` and original package `0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0`. UpgradeCap `0x85b08c4200d10de9a54d2e25b7a362c9a68855fb6dc4d9f7aaede4e1b939abbe` is at version 3 and is owned by `0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`. The active AdminCap retains the original type identity.

**Why:** Sui upgrades add a new package ID without revoking older versions. Compatible old and new package versions can still target shared objects whose type origin is preserved. The historical v10-v12 capabilities target a different package lineage.

**How to apply:** Before every mainnet call or upgrade, re-query the live UpgradeCap and owner. Target only v3 for current casino calls, retain verified older IDs only for object-type validation, and do not assume an in-place upgrade disables old entrypoints. Never put signing keys in the server environment.
