---
name: Railway monorepo deployment
description: Railway service discovery behavior for this pnpm workspace and the single-service deployment convention.
---

Railway can treat each workspace package containing a package.json as a separate deployable service when importing a pnpm monorepo. For a single website deployment, the repository needs an explicit root deployment definition and the extra auto-created package services should not be deployed.

**Why:** The launch site is one frontend product; the API, database, generated clients, and mockup package are workspace dependencies or separate development artifacts, not independent Railway services for this deployment.

**How to apply:** Deploy from the repository root using the root Dockerfile and railway.json. If Railway has already generated package-level services, remove or cancel those pending services and keep one root service.