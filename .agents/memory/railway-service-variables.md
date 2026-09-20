---
name: Railway service variables
description: Environment variables in a Railway monorepo are scoped to the service and environment that actually serves the public route.
---

Attach runtime variables to the single Railway service serving the public website and API, not to a neighboring workspace package service.

**Why:** Railway can create several package-level services from a pnpm workspace, and a variable shown on one service is not available to another. Missing provider variables can otherwise look like a broken UI even when the frontend deployed correctly.

**How to apply:** Verify the public domain’s service and environment first, add provider variables there, redeploy that service, and keep a provider fallback so optional integrations cannot block core generation. Frontend `VITE_*` variables also need to be declared as Docker build arguments and rebuilt because Vite embeds them into the static bundle.