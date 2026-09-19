---
name: Bundled preview artwork
description: Reliable handling of newly generated image assets in Replit Vite previews
---

Newly generated public image files may be served successfully but still appear as broken images in an immediate Replit preview capture. For important above-the-fold or gallery artwork, optimize the files and import them through Vite from the source tree so the build emits them and the browser gets deterministic asset URLs.

**Why:** The preview can capture before newly added public assets finish loading, even when direct HTTP requests return 200.

**How to apply:** Prefer small optimized JPG/PNG assets under the app source tree with explicit imports for static galleries; use public assets for files that do not need immediate preview rendering.