---
name: Reference-led poker visuals
description: Guidance for matching the poker room to a supplied visual reference while keeping character layers reliable in browser previews.
---

Use the supplied reference image as the room's primary visual source instead of layering synthetic HUD, sponsor, and lighting effects over it. Keep only the requested character layers above the image, and provide transparent-image fallbacks for browser previews where WebGL may not render.

**Why:** The generated CSS scene drifted away from the reference and the browser preview hid the WebGL characters, making the composition look unlike the supplied Sui arena.

**How to apply:** For future visual refinements, start from the reference asset, remove competing decorative layers, preserve only explicitly requested actors, and verify the preview at desktop and mobile sizes.