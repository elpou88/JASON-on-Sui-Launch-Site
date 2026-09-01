---
name: Imported artifact registration
description: Imported projects can run normally while remaining unavailable to artifact presentation helpers.
---

An imported project may contain a valid `.replit-artifact/artifact.toml` and a healthy managed workflow without appearing in `listArtifacts()` or accepting its artifact ID in `presentArtifact()`.

**Why:** The app can still be verified through its managed workflow and local/proxied HTTP route, but screenshot and artifact-pane presentation will fail until the platform creates a registry entry.

**How to apply:** Check `listArtifacts()` before relying on `presentArtifact()` or app screenshots. If the imported artifact is absent, do not create a duplicate artifact for the same directory; verify the running workflow and route directly and report the presentation limitation.