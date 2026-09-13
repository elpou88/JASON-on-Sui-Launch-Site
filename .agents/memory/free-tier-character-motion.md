---
name: Free-tier character motion
description: Constraints and fallback approach for animating characters in generated scene artwork without paid media transforms.
---

When paid AI video or background-removal transforms are unavailable, preserve a high-quality scene render and create locally masked character cutouts. Animate body, head, and hands as separate layered elements while keeping the table, cards, and lighting plate fixed.

**Why:** Moving the whole background image reads as camera movement, not as living characters. Independent layers make breathing, head turns, and hand gestures visible without requiring a full rigged 3D pipeline.

**How to apply:** Prefer a generated or supplied scene render as the locked background. Create approximate alpha masks locally when needed, place each actor at the original composition coordinates, and give body/head/hands separate low-amplitude loops plus stronger action-triggered reactions. Keep the result explicitly preview/local when it is not a real-time multiplayer avatar system.