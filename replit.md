# $JASON Mission Control

An unofficial Sui community mission hub where contributors can start public crew runs and follow game-connected $JASON reward missions.

## Run & Operate

- `pnpm install --frozen-lockfile` — install the workspace dependencies
- `pnpm --filter @workspace/jason-sui-launch run dev` — run the mission control web app (requires `PORT` and `BASE_PATH`)
- `PORT=23705 BASE_PATH=/ pnpm --filter @workspace/jason-sui-launch run build` — build the managed casino/mission-control artifact locally
- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/jason-sui-launch/src/App.tsx` — home page, mission control route, mission data, wallet detection, and participation UI
- `artifacts/jason-sui-launch/src/index.css` — visual system and responsive layout styles
- `artifacts/jason-sui-launch/.replit-artifact/artifact.toml` — web artifact metadata and production settings
- `artifacts/jason-sui-launch/public/jason-investor-brief.html` — downloadable investor brief
- `artifacts/jason-sui-launch/src/components/Poker3DScene.tsx` — local OBJ/GLB poker scene and WebGL-safe preview fallback
- `artifacts/jason-sui-launch/public/poker-assets/` — uploaded poker table and character model assets

## Architecture decisions

- Keep the imported React/Vite structure and use the existing `/missions` route rather than introducing a second app.
- Community missions are open without wallet gating; a Sui wallet is only needed when a participant is ready to receive an eligible reward.
- The browser supports current Sui dApp Kit wallet discovery and transaction signing. Mainnet casino and Poker traffic requires `VITE_JASON_CASINO_STANDALONE_MAINNET=true` plus an explicitly configured fresh package, House, JasonHouse, and RevenueConfig. Every retired v10-v12 package ID and lineage is rejected before wallet signing.
- Every casino and Poker Move call is assembled by the checked `buildCasinoTarget` helper, which rejects invalid package IDs, invalid function names, and the retired mainnet upgrade lineage before wallet signing.
- The staged casino settlement path is commit/reveal/claim: the browser calls `commit_sui_round`/`commit_jason_round`, reveals with protocol `Random`, validates the confirmed `PlayEvent` and owned `RoundPayout<T>`, then calls `claim_sui_payout`/`claim_jason_payout` in a separate approval. Mainnet v12 exposes both claim entrypoints; the payout claim flag is enabled only for that verified package.
- The `/betting` desk reads upcoming fixtures from ESPN's public scoreboard feeds and publishes creator offers through Jason's own `jason_sports::sports::create_offer<T>` ABI. The PTB uses the same safe generic-coin construction pattern as the verified SuiBets reference transaction, without targeting SuiBets.
- The browser's JASON coin type is `0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP`. Railway must use the explicit `VITE_JASON_COIN_TYPE` name; an old variable containing only the sports package ID caused wallet `InvalidObjectType` failures. The verified mainnet package enables the fair-odds browser rail by default; set `VITE_JASON_CASINO_FAIR_ODDS_ENABLED=false` for an emergency browser pause.
- Casino play defaults to the verified standalone mainnet package, SUI House, JasonHouse, and RevenueConfig when Railway omits the public `VITE_*` build args. Explicit values still override those defaults, and missing, retired, or mismatched values fail closed before wallet signing.
- Browser-initiated casino wagers and reveals, slot spins and reveals, Poker actions, and sports offer creation/acceptance are disabled until fresh-package deployment and wallet-preview review. Existing payout claims and deterministic expired-round recovery remain available where implemented. This browser lock does not disable the published contracts; legacy Houses must be paused or migrated on-chain to close their direct-call paths.
- Mainnet v12 carries `play_sui_round_claimable` and `play_jason_round_claimable` plus the corrected payout schedules, but the browser hard-disables that one-transaction rail to prevent any stale claimable flow from submitting on mainnet. Mainnet wagering uses commit/reveal and a separate payout claim; other networks remain opt-in through `VITE_JASON_CASINO_CLAIMABLE_PLAY_ENABLED=true`. Fair-odds wagering remains separately opt-in until the independent Move review is complete.
- Mission progress remains local to the current browser because there is no server-side mission registry or payout contract yet.
- Manual dispatch posts, crew leaderboard records, and saved scam-case proof now persist in PostgreSQL through the shared `DATABASE_URL`.

## Product

- Public Mission Control page with an activated community lane and startable open runs
- Separate GTA-style game mission lane with explicit $JASON reward amounts
- Mission briefs with objectives, requirements, difficulty, timing, proof instructions, and reward routing
- Optional injected Sui wallet connection for reward destination verification
- Investor-facing launch, token, NFT utility, and risk information on the home route

## User preferences

- Keep the experience easy to understand for new community participants.

## Gotchas

- The Vite config requires `PORT` and `BASE_PATH`; the managed Replit workflow supplies them.
- The active mainnet casino package is standalone version 2, `0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde`; its original package ID is `0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0`. The active UpgradeCap is `0x85b08c4200d10de9a54d2e25b7a362c9a68855fb6dc4d9f7aaede4e1b939abbe` and is owned by `0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`. Recheck the live cap owner before future upgrades; never use the retired v10-v12 package lineage.
- Open `/casino?game=poker` to land directly on the poker table. The uploaded OBJ/GLB models render when WebGL is available; the preview uses local reference renders when the browser sandbox has no WebGL context.
- Jason's Labs uses Sui's current mainnet GraphQL API at `https://graphql.mainnet.sui.io/graphql` for curve state, transaction forensics, object history, Move package inspection, and public wallet evidence. Do not reintroduce the deprecated fullnode JSON-RPC endpoint.
- Railway uses the root `railway-server.mjs` for the site and `/api/news`; configure an X bearer token under `X_BEARER_TOKEN`, `TWITTER_BEARER_TOKEN`, `X_API_BEARER_TOKEN`, `TWITTER_ACCESS_TOKEN`, or `X_ACCESS_TOKEN`, or provide `TWITTER_API_KEY` plus `TWITTER_API_SECRET` so the server can exchange them for an app-only token (then redeploy so the server receives the variables).
- Railway `VITE_*` casino variables are compiled into the static frontend during the Docker build. The verified mainnet values are also safe bundle defaults, but after changing any override such as `VITE_JASON_CASINO_NEW_GAMES_ENABLED` or a package/object ID, trigger a new deployment; restarting only the running container cannot change the already-built browser bundle.
- Image generation requires `HUGGINGFACE_API_TOKEN`/`HF_TOKEN` and uses Hugging Face FLUX; provider failures are returned instead of silently falling back to a generic image route.
- Admin manual dispatches accept a direct public image URL or a copied-and-pasted image; pasted images are resized, saved with the post, and override media resolved from the X post link.
- Manual dispatch history is not auto-trimmed; publishing never removes older posts, and only the authenticated Admin Delete action removes a stored dispatch.
- The on-chain casino source lives in `contracts/jason-casino`. The fresh standalone package is ABI-verified for the SUI and JASON Houses, RevenueConfig, all payout-claim and commit/reveal entrypoints, Blackjack V2, Poker, and the published SUIPUMP type. The new shared House, JasonHouse, and RevenueConfig IDs must still be read back from the confirmed creation transactions before funding or unpausing.
- Sports settlement is server-only and fail-closed. To enable the hourly worker, set `JASON_SPORTS_SETTLEMENT_ENABLED=true`, the published package/config IDs if overriding the mainnet defaults, `JASON_SPORTS_ORACLE_PRIVATE_KEY`, `JASON_SPORTS_SETTLEMENT_PRIVATE_KEY`, and a funded SUI gas wallet for the latter. It requires two matching final ESPN observations before signing, simulates `settle_offer`, and persists every accepted offer/attempt in PostgreSQL. Never use `VITE_` variables for either private key.
- `pnpm --filter @workspace/scripts run test:casino` runs deterministic casino safety tests. The testnet transaction suite is opt-in only: set `SUI_CASINO_RUN_LIVE_TESTS=1` plus the documented `SUI_CASINO_TEST_*` variables for a fresh funded testnet deployment; it never uses the browser or a mainnet object automatically.
- Never ask participants for seed phrases or private keys.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
