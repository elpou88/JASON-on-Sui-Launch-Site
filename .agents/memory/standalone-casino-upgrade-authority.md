---
name: Standalone casino upgrade authority
description: Live UpgradeCap identity and custody checks for the standalone JASON casino package.
---

As verified on 2026-10-08, standalone package v2 `0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde` upgrades original package `0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0`. UpgradeCap `0x85b08c4200d10de9a54d2e25b7a362c9a68855fb6dc4d9f7aaede4e1b939abbe` is at version 2, points to the v2 package, and is owned by `0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`. The active AdminCap is held by the same account and retains the original v1 type identity.

**Why:** Sui upgrades create a new latest package ID while existing shared objects and capability types retain the original package identity. The historical v10-v12 capabilities target a different package lineage.

**How to apply:** Before every mainnet upgrade, re-query the live UpgradeCap, owner, version, and spendable gas coins. Use the latest package ID for calls and preserve the original ID in object-type lineage. Never put signing keys in the server environment.
