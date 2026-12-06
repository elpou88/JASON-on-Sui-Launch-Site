# Railway deployment

The public site is served by the Railway web service for `www.suibets.com`. The
root `railway.json` and `Dockerfile` build the Vite frontend and run
`railway-server.mjs`, which also serves `/api/news`. The runtime image must copy
every root module imported by the server, including `sports-accumulator.mjs`.

## Mainnet Slots

- The app targets isolated package v2
  `0x738b4e99fcbf465da573705967488f67ff4b390527222ef11488cc58f721e7bb`.
- Its `SlotHouse`, `AdminCap`, commitment, and payout types originate from
  `0x6aab91065da794ec6f9bd2c3fa1a0103b5eb27a39c6976172309501a07c20c8e`.
- The SUI and JASON/SUIPUMP Houses are
  `0x7a421452ecfd25eb48fcb0b789beaf994aaa860f07ae32428a3f1f2045b5dc7e` and
  `0x157ec730e2f2c4705b1d0247ae669b6c5a4961233065b2b9c4e239e961ea9515`.
  Both are currently empty and paused.
- Set `VITE_JASON_SLOTS_ENABLED=true` and the current package and House IDs on
  the public web service. This marks the deployment as configured; the source
  safety gate `BROWSER_WAGERING_ENABLED=false` still blocks browser spins and
  reveals until wallet-preview review.
- Do not configure the older slots packages as app targets. Published Sui
  package IDs are immutable and remain callable against their legacy types;
  the fresh type origin prevents them from accepting the new Houses.

The `VITE_JASON_SLOTS_*` values are compiled into the browser bundle. Redeploy
the website service after changing them; a runtime-only restart cannot update
an already-built bundle. Never fund or unpause the new Houses as part of a
website deploy.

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