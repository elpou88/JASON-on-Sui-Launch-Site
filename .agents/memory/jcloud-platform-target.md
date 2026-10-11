---
name: JCloud platform target
description: JCloud's full product ambition and initial Kubernetes provider decision.
---

JCloud's goal is a Railway-scale managed app platform with Sui-specific infrastructure, not a local project dashboard. DigitalOcean Kubernetes (DOKS) is the initial runtime target after the user asked for a lower-cost Railway-like provider; no cluster or cloud account has been connected.

**Why:** The user explicitly required Railway-scale capability and asked to search for the provider best suited to that goal. DOKS was recommended for its managed Kubernetes control plane and simpler starting cost; worker nodes, high availability, networking, and other services still incur charges.

**How to apply:** Keep the runtime model Kubernetes-compatible and avoid treating browser drafts as live resources. Real GitHub builds, workload isolation, DNS/TLS, secrets, persistent data, billing, and Sui network/package operations still need operational backends and infrastructure.
