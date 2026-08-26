---
name: Live site verification
description: How to verify section-level changes on the public JASON site.
---

Use the public domain as the source of truth for visual checks after a page edit. Hash-anchor screenshots may still open at the hero because the SPA resets scroll position, so confirm section presence or removal by inspecting the deployed bundle as well.

**Why:** The live site and local preview can differ, and anchor screenshots did not reliably land on the requested section.

**How to apply:** Check the public page visually, then fetch its current JavaScript bundle and search for distinctive section copy when validating targeted removals or preserved sections.