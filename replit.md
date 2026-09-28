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
- The browser supports current Sui dApp Kit wallet discovery and transaction signing. Mainnet casino and Poker traffic is locked to the verified v11 package `0x96c40614b4aac3f26691859dde24ccc33d309ac5130f3f66f92c8a0a85ff8b64`; a mismatching `VITE_JASON_CASINO_PACKAGE_ID` fails closed rather than selecting another package. Testnet/devnet still require their explicitly configured package and House objects.
- Every casino and Poker Move call is assembled by the checked `buildCasinoTarget` helper, which rejects invalid package IDs, invalid function names, and any non-v11 mainnet package before wallet signing.
- The staged casino settlement path is commit/reveal/claim: the browser calls `commit_sui_round`/`commit_jason_round`, reveals with protocol `Random`, validates the confirmed `PlayEvent` and owned `RoundPayout<T>`, then calls `claim_sui_payout`/`claim_jason_payout` in a separate approval. Mainnet v11 exposes both claim entrypoints; the payout claim flag is enabled only for that verified package.
- The `/betting` desk reads upcoming fixtures from ESPN's public scoreboard feeds and publishes creator offers through Jason's own `jason_sports::sports::create_offer<T>` ABI. The PTB uses the same safe generic-coin construction pattern as the verified SuiBets reference transaction, without targeting SuiBets.
- The browser's JASON coin type is `0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP`. Railway must use the explicit `VITE_JASON_COIN_TYPE` name; an old variable containing only the sports package ID caused wallet `InvalidObjectType` failures. The verified mainnet package enables the fair-odds browser rail by default; set `VITE_JASON_CASINO_FAIR_ODDS_ENABLED=false` for an emergency browser pause.
- Casino play now also requires `VITE_JASON_CASINO_NETWORK`, `VITE_JASON_CASINO_REVENUE_CONFIG_ID`, and (for upgraded packages whose object type keeps the original package ID) `VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID`. Intermediate published package IDs can be supplied through the comma-separated `VITE_JASON_CASINO_PACKAGE_LINEAGE`. The browser reads and validates the published package, House, and RevenueConfig on the same configured network before enabling play; missing or mismatched values fail closed.
- Mainnet v11 carries `play_sui_round_claimable` and `play_jason_round_claimable` plus the bounded-return math corrections: one wager approval resolves Move/Random and creates an owned payout object, then only winners approve a separate claim. The v11 ABI and package lineage are verified, so the browser defaults this rail on only for the recorded v11 package; other networks remain opt-in through `VITE_JASON_CASINO_CLAIMABLE_PLAY_ENABLED=true`. Fair-odds wagering remains separately opt-in until the independent Move review is complete.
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
- The current mainnet package is recorded in `contracts/jason-casino/Published.toml` and was upgraded with Sui CLI `1.80.1`. For any future upgrade, check the signer address against the recorded UpgradeCap owner and complete an exact dry run before broadcasting.
- Open `/casino?game=poker` to land directly on the poker table. The uploaded OBJ/GLB models render when WebGL is available; the preview uses local reference renders when the browser sandbox has no WebGL context.
- Jason's Labs uses Sui's current mainnet GraphQL API at `https://graphql.mainnet.sui.io/graphql` for curve state, transaction forensics, object history, Move package inspection, and public wallet evidence. Do not reintroduce the deprecated fullnode JSON-RPC endpoint.
- Railway uses the root `railway-server.mjs` for the site and `/api/news`; configure an X bearer token under `X_BEARER_TOKEN`, `TWITTER_BEARER_TOKEN`, `X_API_BEARER_TOKEN`, `TWITTER_ACCESS_TOKEN`, or `X_ACCESS_TOKEN`, or provide `TWITTER_API_KEY` plus `TWITTER_API_SECRET` so the server can exchange them for an app-only token (then redeploy so the server receives the variables).
- Railway `VITE_*` casino variables are compiled into the static frontend during the Docker build. After changing `VITE_JASON_CASINO_NEW_GAMES_ENABLED` or any package/object ID, trigger a new deployment; restarting only the running container cannot change the already-built browser bundle.
- Image generation requires `HUGGINGFACE_API_TOKEN`/`HF_TOKEN` and uses Hugging Face FLUX; provider failures are returned instead of silently falling back to a generic image route.
- Admin manual dispatches accept a direct public image URL or a copied-and-pasted image; pasted images are resized, saved with the post, and override media resolved from the X post link.
- Manual dispatch history is not auto-trimmed; publishing never removes older posts, and only the authenticated Admin Delete action removes a stored dispatch.
- The on-chain casino package lives in `contracts/jason-casino`; mainnet v11 is deployed with Sui protocol randomness, capability-gated treasury controls, bounded payouts, public round events, bounded-return math corrections, and both payout-neutral commit/reveal/claim and one-approval claimable settlement paths. The additive JASON path uses the funded `JasonHouse` and the published SUIPUMP type. The recorded SUI House is empty and remains blocked by the live liquidity check; JASON play remains available only while its on-chain House is funded and unpaused.
- Sports settlement is server-only and fail-closed. To enable the hourly worker, set `JASON_SPORTS_SETTLEMENT_ENABLED=true`, the published package/config IDs if overriding the mainnet defaults, `JASON_SPORTS_ORACLE_PRIVATE_KEY`, `JASON_SPORTS_SETTLEMENT_PRIVATE_KEY`, and a funded SUI gas wallet for the latter. It requires two matching final ESPN observations before signing, simulates `settle_offer`, and persists every accepted offer/attempt in PostgreSQL. Never use `VITE_` variables for either private key.
- `pnpm --filter @workspace/scripts run test:casino` runs deterministic casino safety tests. The testnet transaction suite is opt-in only: set `SUI_CASINO_RUN_LIVE_TESTS=1` plus the documented `SUI_CASINO_TEST_*` variables for a fresh funded testnet deployment; it never uses the browser or a mainnet object automatically.
- Never ask participants for seed phrases or private keys.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
