---
name: Casino fresh-lineage decision
description: The current package-scope decision for the Casino mainnet lineage cutover.
---

The user previously chose to stay with the existing Casino and Slots packages. They have now authorized a fresh Casino package lineage to complete the mainnet cutover because existing House objects retain the old type origin. Do not create any additional package beyond that cutover without a new direction.

**Why:** In-place upgrades leave older package IDs callable against the same House type origin, so a new package lineage is necessary to isolate the replacement Casino Houses.

**How to apply:** Use one fresh Casino package for the approved lineage cutover and keep Slots on its separately approved secure package. This decision does not authorize publishing, creating or funding Houses, moving legacy funds, pausing objects, or enabling wagers; review exact effects and obtain separate transaction approval.
