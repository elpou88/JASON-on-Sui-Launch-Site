---
name: Einstein local agent
description: Why the Sui-facing Einstein layer is deterministic first and how future model work must stay bounded.
---

Einstein Mode is deliberately a local agent system: intent routing, session context, public wallet awareness, evidence labels, and fail-closed casino checks run in the app without an external AI provider.

**Why:** The product needs a trustworthy Sui entry point now, and a model must never override published contract facts, wallet ownership boundaries, or casino safety gates.

**How to apply:** Treat a future self-hosted or trained language model as an optional interpretation layer behind the same rules. Never let model output choose wagers, sign transactions, request secrets, or relabel unproven on-chain claims as facts.