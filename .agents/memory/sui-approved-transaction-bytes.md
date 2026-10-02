---
name: Sui approved transaction bytes
description: Keep an approval-gated Sui transaction identical between simulation, user approval, signing, and submission.
---

For mainnet transactions that require explicit user approval, preserve the exact unsigned BCS transaction bytes from the final successful dry run. Re-simulate those same bytes before signing, compare the digest, sender, gas settings, and predicted objects, then sign and execute those bytes without rebuilding the transaction. If any detail changes, stop and obtain renewed approval.

**Why:** Rebuilding an otherwise identical package-publish PTB changed its digest and predicted package/capability IDs while the simulated gas remained the same. A module list and gas limit are not enough to identify the exact transaction the user approved.

**How to apply:** Use this for approval-gated Sui publishes, upgrades, and other high-impact transactions. Keep prepared bytes unsigned and temporary; never persist signing keys, and never broadcast after a digest mismatch.