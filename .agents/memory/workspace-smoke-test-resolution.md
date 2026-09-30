---
name: Workspace smoke-test resolution
description: Module resolution for ad hoc Node smoke tests in a pnpm workspace with artifact-local dependencies
---

Standalone Node evals launched from the workspace root may not resolve packages that are linked only inside an artifact package, even when that artifact's scripts and managed workflow can use them.

**Why:** Node resolves eval imports from the eval module's location, which can differ from the package context used by pnpm scripts.

**How to apply:** For ad hoc component or SSR checks, resolve dependencies from the artifact package context instead of assuming root-level imports work.