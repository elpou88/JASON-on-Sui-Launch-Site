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
- The browser supports current Sui dApp Kit wallet discovery and transaction signing. Mainnet casino remains on v3; standalone slots must use the fresh isolated package/type lineage before it is enabled. Never target slots v1/v2 from the app. Verify the current package, Houses, capabilities, and live ABI before any upgrade or wallet call.
- Every casino and Poker Move call is assembled by the checked `buildCasinoTarget` helper, which rejects invalid package IDs, invalid function names, and the retired mainnet upgrade lineage before wallet signing.
- The local staged casino settlement path is commit/reveal/claim: it uses `reveal_sui_round_safe`/`reveal_jason_round_safe`, validates the confirmed `PlayEvent` and owned `RoundPayout<T>`, then claims separately. Mainnet v3 is an in-place upgrade of the original `0x008b…` package lineage, not a fresh isolation boundary. Its safe reveal entrypoints are private, but v1/v2 package IDs remain callable and their House objects share the original type origin. Keep browser actions locked until a fresh lineage/cutover, live result verification, and real-wallet preview are reviewed.
- The `/betting` desk reads upcoming fixtures from ESPN's public scoreboard feeds and publishes creator offers through Jason's own `jason_sports::sports::create_offer<T>` ABI. The PTB uses the same safe generic-coin construction pattern as the verified SuiBets reference transaction, without targeting SuiBets.
- The browser's JASON coin type is `0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP`. Railway must use the explicit `VITE_JASON_COIN_TYPE` name; an old variable containing only the sports package ID caused wallet `InvalidObjectType` failures. The verified mainnet package enables the fair-odds browser rail by default; set `VITE_JASON_CASINO_FAIR_ODDS_ENABLED=false` for an emergency browser pause.
- Casino play defaults to the verified standalone mainnet package, SUI House, JasonHouse, and RevenueConfig when Railway omits the public `VITE_*` build args. Explicit values still override those defaults, and missing, retired, or mismatched values fail closed before wallet signing.
- Browser-initiated casino wagers and reveals, slot spins and reveals, Poker actions, and sports offer creation/acceptance remain disabled pending live-ABI and real-wallet preview review. The ten additional House games require exact, independent package, ABI, wallet-preview, and SUI/JASON House pins; current casino v3 stays excluded because its Sic Bo result semantics differ from local source. Slots v1/v2 remain published and callable; the old JASON House is paused, but that does not revoke those packages. Fresh isolated slots v1/v2 use type origin `0x6aab91065da794ec6f9bd2c3fa1a0103b5eb27a39c6976172309501a07c20c8e`; live v2 package `0x738b4e99fcbf465da573705967488f67ff4b390527222ef11488cc58f721e7bb` exposes `reveal_slot_spin_safe` as PUBLIC. The current `COMPATIBLE` upgrade simulation rejects changing that public entrypoint to transaction-only, and old package versions remain callable. Keep its Houses empty and paused. The fresh secure package `0x1dd0fa764455d889a97b962020c089fa47344ae3405824091bebc4a113abfd41` is published as a new type lineage, and its live ABI confirms `reveal_slot_spin_safe` is private. Its AdminCap is `0xdd03f31eefb7e6ddbb92645bd494ba8b9303250298ffc6c72512ebe3b3cf5c2d`; its UpgradeCap is `0xc09ca5cf41435886372e7eb6ed45af91bdc3bf0bee38d494f68450bb2073597a`. Secure SUI/JASON Houses `0x38645a914e4c48ad8646af9c2c337950de60feea2cd893d2233547ba11972081` and `0xe15f2d49492178305ab981ede632939e3c8da5170c9fc7d10acedf756c620224` were created empty and paused at round 0 with zero reserve. Keep app gates closed until reserve/limit policy and a real-wallet preview pass. Do not fund or unpause without explicit approval.
- Casino v1/v2 and v3 all expose `play_sui_round_claimable` and `play_jason_round_claimable` in their live ABIs; v1/v2 remain callable against the original House types. The v3 source intends fail-closed stubs, but an ABI alone does not prove that behavior. Keep the one-transaction rail and all browser wagering disabled; do not treat a frontend lock as protection from direct on-chain calls.
- The unpublished fresh Casino source keeps transaction targets as private `entry` functions and blocks House unpauses or active limit increases unless free vault covers locked liabilities and the maximum payout reserve. These protections are not in v3; do not treat the local build as live mainnet behavior.
- Mission progress remains local to the current browser because there is no server-side mission registry or payout contract yet.
- Manual dispatch posts, crew leaderboard records, and saved scam-case proof now persist in PostgreSQL through the shared `DATABASE_URL`.
- The Casino leaderboard, Passport, and wallet round history are read-only projections of recent Sui settlement events. The server pins active package targets, derives player/asset/results from chain events and rejects browser-written round records; legacy `casino_rounds` rows are not used by these views and are left untouched.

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
- The active mainnet casino package is version 3, `0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f`, upgraded from original ID `0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0`; it is not a fresh type lineage. The active UpgradeCap is `0x85b08c4200d10de9a54d2e25b7a362c9a68855fb6dc4d9f7aaede4e1b939abbe`, version 3, owned by `0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4`. A live mainnet read found the SUI House unpaused with zero vault and the JASON House unpaused with 29,406.73546 SBR (6 decimals) at round 261; its max bet is 100,000 SBR. Both House types still originate from `0x008b…`. Previous package IDs remain callable. Do not call Casino mainnet release-ready until the House exposure is cut over and result/wallet checks pass; recheck the live cap owner before upgrades and never use the retired v10-v12 lineage.
- Open `/casino?game=poker` to land directly on the poker table. The uploaded OBJ/GLB models render when WebGL is available; the preview uses local reference renders when the browser sandbox has no WebGL context.
- Jason's Labs uses Sui's current mainnet GraphQL API at `https://graphql.mainnet.sui.io/graphql` for curve state, transaction forensics, object history, Move package inspection, and public wallet evidence. Do not reintroduce the deprecated fullnode JSON-RPC endpoint.
- Railway uses the root `railway-server.mjs` for the site and `/api/news`; configure an X bearer token under `X_BEARER_TOKEN`, `TWITTER_BEARER_TOKEN`, `X_API_BEARER_TOKEN`, `TWITTER_ACCESS_TOKEN`, or `X_ACCESS_TOKEN`, or provide `TWITTER_API_KEY` plus `TWITTER_API_SECRET` so the server can exchange them for an app-only token (then redeploy so the server receives the variables).
- Railway `VITE_*` casino variables are compiled into the static frontend during the Docker build. The verified mainnet values are also safe bundle defaults, but after changing any override such as `VITE_JASON_CASINO_NEW_GAMES_ENABLED` or a package/object ID, trigger a new deployment; restarting only the running container cannot change the already-built browser bundle.
- Image generation requires `HUGGINGFACE_API_TOKEN`/`HF_TOKEN` and uses Hugging Face FLUX; provider failures are returned instead of silently falling back to a generic image route.
- Admin manual dispatches accept a direct public image URL or a copied-and-pasted image; pasted images are resized, saved with the post, and override media resolved from the X post link.
- Manual dispatch history is not auto-trimmed; publishing never removes older posts, and only the authenticated Admin Delete action removes a stored dispatch.
- The on-chain casino and standalone slots sources live in `contracts/jason-casino`, `contracts/jason-slots`, `contracts/jason-slots-isolated`, and `contracts/jason-slots-secure`. Casino v3 and legacy slots v2 are published. The JASON SUIPUMP SlotHouse `0x942adc6ec7de99043f3c42ab25458a7042fd50fa3ecaec4f286a6f127fd79716` is paused by transaction `AWoEeEbz7F8AVEV5vmpBmPVUcxSjCMUT7AZmXmBpdczK`; one unrevealed, past-deadline commitment remains address-owned and accounts for the `250250000` units in locked reserve. `expire_slot_spin` is permissionless but settles the stake as a loss, pays the 2.5% fee, increments the round, and deletes the commitment; do not submit that transaction without explicit approval. Isolated slots type origin is `0x6aab91065da794ec6f9bd2c3fa1a0103b5eb27a39c6976172309501a07c20c8e`, current package v2 is `0x738b4e99fcbf465da573705967488f67ff4b390527222ef11488cc58f721e7bb`, AdminCap is `0xa10de64a2182f52a4e5164b51495e4e110084f7261a3bc87d1ef8d0ef8fd764c`, and UpgradeCap is `0x73e709cd4c13f2573dd40aa5fde4d7aee3e0be914d82ec96c50d7628e38d0086` (policy `COMPATIBLE`). The live `reveal_slot_spin_safe` visibility downgrade fails upgrade simulation; the new secure lineage above was published because compatible upgrades cannot remove the public entrypoint. The existing isolated v2 SUI/JASON Houses `0x7a421452ecfd25eb48fcb0b789beaf994aaa860f07ae32428a3f1f2045b5dc7e` and `0x157ec730e2f2c4705b1d0247ae669b6c5a4961233065b2b9c4e239e961ea9515` were verified at round 0, paused, and empty with no locked reserve. The new secure Houses `0x38645a914e4c48ad8646af9c2c337950de60feea2cd893d2233547ba11972081` and `0xe15f2d49492178305ab981ede632939e3c8da5170c9fc7d10acedf756c620224` are also empty and paused at round 0, but belong to the secure package's new types. Keep browser wagering disabled; do not fund or unpause any House without explicit approval.
- Sports settlement is server-only and fail-closed. To enable the hourly worker, set `JASON_SPORTS_SETTLEMENT_ENABLED=true`, the published package/config IDs if overriding the mainnet defaults, `JASON_SPORTS_ORACLE_PRIVATE_KEY`, `JASON_SPORTS_SETTLEMENT_PRIVATE_KEY`, and a funded SUI gas wallet for the latter. It requires two matching final ESPN observations before signing, simulates `settle_offer`, and persists every accepted offer/attempt in PostgreSQL. Never use `VITE_` variables for either private key.
- `pnpm --filter @workspace/scripts run test:casino` runs deterministic casino safety tests. The testnet transaction suite is opt-in only: set `SUI_CASINO_RUN_LIVE_TESTS=1` plus the documented `SUI_CASINO_TEST_*` variables for a fresh funded testnet deployment; it never uses the browser or a mainnet object automatically.
- Never ask participants for seed phrases or private keys.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
