---
name: dApp Kit wallet selection
description: Prevent stale wallet accounts from silently being reused in high-risk transaction flows.
---

For a financial or wagering flow where the user must explicitly choose the funding account, disable dApp Kit auto-connect and persisted selected-wallet storage. Provide an explicit Change wallet action that clears the current dApp connection before opening wallet selection.

**Why:** dApp Kit can reconnect the most recently stored wallet/account on page load. A wallet extension may also refuse the optional standard disconnect request while the dApp still needs to clear its local selected account, making the visible extension account and the signing account appear inconsistent.

**How to apply:** Prefer explicit connection at session start, show the connected address prominently, and treat wallet switching as a first-class action rather than relying on the extension popup’s currently focused account.