---
name: Live site verification
description: How to verify section-level changes on the public JASON site.
---

Use the public domain as the source of truth for visual checks after a page edit. Hash-anchor screenshots may still open at the hero because the SPA resets scroll position. In a local app preview, increase the viewport height enough to bring below-the-fold content into the first frame; for public confirmation, inspect the deployed bundle as well.

**Why:** Anchor screenshots did not reliably land on the requested section; a taller local preview showed the target section without changing the app.

**How to apply:** For local responsive checks, use a taller `viewportSize.height` when a long page's target section is below the fold. For public checks, inspect the page visually, then fetch its current JavaScript bundle and search for distinctive section copy when validating targeted removals or preserved sections.