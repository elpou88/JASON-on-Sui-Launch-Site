---
name: Casino package-call safety
description: Mainnet casino releases must account for callable old package IDs and shared House type origins, not just the current frontend target.
---

An in-place package upgrade does not retire older package IDs or change shared objects' original type origins. A frontend package pin and a disabled button do not prevent direct calls to older public entrypoints.

**Why:** The casino's live package and Houses can be newer while older packages remain callable against the same House types; local source and UI state do not prove on-chain settlement behavior.

**How to apply:** Before enabling any mainnet game, verify the live package lineage, House type origins and state, published ABI and result semantics, and a controlled wallet preview. Keep the UI locked until old-package exposure and House cutover are addressed.
