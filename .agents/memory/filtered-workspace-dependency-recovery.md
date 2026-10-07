---
name: Filtered workspace dependency recovery
description: Recovering a specific web artifact when a monorepo install is blocked by an unrelated package.
---

On 2026-10-07, a root `pnpm install --frozen-lockfile` was blocked by the API server's transitive `proxy-addr@2.0.7` package (HTTP 403); offline installation failed on the same missing tarball. A frozen, offline install filtered to `@workspace/jason-sui-launch` succeeded and installed three workspace projects, allowing the web app typecheck and build to pass. The API server remained uninstalled.

**Why:** One blocked package in an unrelated workspace can prevent the entire monorepo from installing even when the target artifact's dependency closure is available.

**How to apply:** Try a frozen filtered install for the requested artifact before changing dependency manifests. If the API server is needed, verify the latest direct and transitive versions and resolve the firewall block without bypassing it.
