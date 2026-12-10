---
name: Sui GraphQL ABI pagination
description: How to fetch a complete Move ABI from the mainnet GraphQL endpoint.
---

In this workspace's Sui GraphQL schema, a `MoveFunctionConnection` rejects `first` values above 50 and does not expose `totalCount`. Query each module by name, request `functions(first: 50)`, and follow `pageInfo.endCursor` until `hasNextPage` is false.

**Why:** A one-page ABI query can silently omit transaction entrypoints, while oversized page requests fail validation.

**How to apply:** When verifying a published package ABI, page through every function connection before claiming all entrypoint visibility or module functions have been checked.
