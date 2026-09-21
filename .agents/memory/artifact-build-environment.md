---
name: Artifact build environment
description: Environment values required when building registered Replit artifact services outside their managed workflow
---

Registered artifact services may require the same PORT and BASE_PATH values that their managed workflow injects. A direct Vite build can fail before compilation if PORT is absent.

**Why:** The artifact's dev workflow supplies service configuration automatically, but one-off shell builds do not receive that injection.

**How to apply:** When running a direct build for an artifact service, provide its configured service values explicitly or use the managed workflow for preview verification.