---
name: Casino release scope
description: The requested casino scope is all 17 entries shown on the release board.
---

The requested scope is 17 total games: the 10 existing source-only game implementations plus the 7 backlog games. It does not mean 17 additional games beyond those groups. The owner selected trustless proof-based privacy for Dominoes and Hangman, and a 95% gross RTP target proposal for the two poker backlog games; Battlefield's hidden fleet placements also require private-state proofs.

**Why:** The owner explicitly clarified the count by referring to the release board.

**How to apply:** Treat both groups as in-scope, but do not equate local source with a live release. Keep mainnet play gated until the fresh package, ABI, settlement, wallet previews, and deployment review are complete. Treat poker paytables as drafts until the owner approves them and an independent RTP calculation passes. Do not expose hidden game state on-chain; use reviewed circuit-specific verifying keys and fail-closed proof verification.
