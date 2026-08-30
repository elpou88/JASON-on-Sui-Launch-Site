# Railway deployment

The Railway deployment uses the root `railway.json`, `Dockerfile`, and `railway-server.mjs` as one service. It serves the built Jason site and its `/api/news` endpoint from the same process.

## Required variable for the live X feed

Add this variable to the Railway service before deploying:

```text
X_BEARER_TOKEN=<X app-only bearer token>
```

The token is read only on the server and is never sent to the browser. The site calls `/api/news`, and the Railway server calls X API v2 on the server side.

The Replit preview uses the connected X integration through the API artifact instead, so the same source works in both environments without changing frontend code.

## Refresh behavior

- The server caches the feed for six hours.
- The browser loads the feed on entry and checks again every six hours.
- The refresh button can request the current cached/server result immediately.
- Results are limited to the official Jason account and public posts matching Jason plus GTA, Grand Theft Auto, open-world, or Sui signals.