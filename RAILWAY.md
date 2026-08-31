# Railway deployment

The Railway deployment uses the root `railway.json`, `Dockerfile`, and `railway-server.mjs` as one service. It serves the built Jason site and its `/api/news` endpoint from the same process.

## Required variable for the live X feed

## Persistent app data

The site stores manual dispatch posts, crew leaderboard records, and saved scam-case proof in PostgreSQL. Add the database connection string to the same Railway service and environment as `DATABASE_URL` before deploying. The runtime uses that variable server-side only; it is never sent to the browser.

The database schema is defined in `lib/db/src/schema/index.ts`. Apply it to the target database before the first deploy with the workspace's Drizzle push command, or use the already-provisioned schema when deploying alongside the Replit database. Do not commit the connection string.

Add either a bearer token, or the API key and secret pair, to the same Railway service and environment that serves the public site before deploying:

```text
X_BEARER_TOKEN=<X app-only bearer token>
# Or:
TWITTER_API_KEY=<X API key>
TWITTER_API_SECRET=<X API secret>
```

The credentials are read only on the server and are never sent to the browser. When the key and secret pair is present, the server exchanges them for a short-lived app-only bearer token before calling X API v2. Railway variables must be attached to the deployed web service/environment, then the service must be redeployed.

To enable the private manual publishing desk at `/admin`, also add:

```text
ADMIN_PASSWORD=<a password you choose>
```

Open `/admin`, sign in with that password, and publish posts. Manual posts are saved by the server and are returned through `/api/news` even when X is unavailable. Keep `ADMIN_PASSWORD` in Railway variables only; do not put it in the frontend or commit it.

The Replit preview uses the connected X integration through the API artifact instead, so the same source works in both environments without changing frontend code.

## Refresh behavior

- The server caches the feed for six hours.
- The browser loads the feed on entry and checks again every six hours.
- The refresh button can request the current cached/server result immediately.
- Results are limited to the official Jason account and public posts matching Jason plus GTA, Grand Theft Auto, open-world, or Sui signals.