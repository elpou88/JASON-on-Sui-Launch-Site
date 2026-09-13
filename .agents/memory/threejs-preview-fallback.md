---
name: Three.js preview fallback
description: Replit browser previews may not expose WebGL even when the app's Three.js scene is valid.
---

Gate optional Three.js canvases with a browser WebGL capability check and keep a local visual fallback for the preview surface.

**Why:** The Replit screenshot browser can lack a WebGL context, which otherwise produces renderer errors and an empty scene even though the same uploaded models work in a capable browser.

**How to apply:** Use the real GLB/OBJ scene whenever WebGL is available, but do not instantiate Canvas first and rely only on a runtime fallback; that still logs renderer failures in no-WebGL previews.