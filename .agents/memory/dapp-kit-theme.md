---
name: dApp Kit theme values
description: The CSS variable format required when embedding Mysten dApp Kit web components in this app.
---

The Mysten dApp Kit web components consume complete CSS color values through variables such as `--background` and `--foreground`. This app's Tailwind theme stores those names as space-separated HSL components, so passing them directly to dApp Kit makes shadow-DOM surfaces transparent or unreadable.

**Why:** The connect modal inherits the app's raw HSL token strings, which are invalid when used as standalone colors by the component.

**How to apply:** Scope explicit hex/rgb/hsl colors to `mysten-dapp-kit-*` elements whenever they are used in the dark casino interface; keep the app's Tailwind token format unchanged.