# Threat Model

## Project Overview

Jason Labs is a public React/Vite Sui experience with an optional on-chain casino surface. The casino frontend discovers a Sui wallet through the current dApp Kit, reads the connected account's native SUI balance through Sui gRPC, and asks the wallet to sign a Move transaction. The Move package owns a shared SUI vault and uses Sui protocol randomness to settle jackpot, wheel, and high/low rounds.

## Assets

- **Player SUI** — wagered coins and winning payouts. Loss or unauthorized transfer is the primary financial impact.
- **House vault** — shared native SUI liquidity used to fund payouts. Its solvency and withdrawal authority must be protected.
- **AdminCap and UpgradeCap** — control treasury funding, withdrawals, pause state, limits, and package evolution. These must never enter browser or server storage.
- **Round events and package identity** — public evidence used to reconcile a player's wager, outcome, and payout with the published code.
- **Wallet connection state** — public addresses and transaction requests. No seed phrase, private key, or wallet credential belongs in this app.

## Trust Boundaries

- **Browser to wallet** — the browser may construct an intent, but the wallet must show and authorize the exact transaction.
- **Browser to Sui network** — RPC/gRPC responses are untrusted display data; settlement is accepted only from transaction effects and on-chain events.
- **Player to shared House object** — any player may attempt a round, but the Move package alone enforces game, stake, target, payout, pause, and vault rules.
- **Admin to House and package** — only the capability holder can change treasury controls; the upgrade capability is separate from normal gameplay.
- **Published package to upgrade authority** — future code must preserve storage and public-call compatibility under a controlled upgrade policy.

## Scan Anchors

- `contracts/jason-casino/sources/jason_casino.move` — highest-risk settlement, randomness, treasury, and capability surface.
- `artifacts/jason-sui-launch/src/components/JasonCasino.tsx` — wallet connection, transaction construction, and user-facing transaction status.
- `artifacts/jason-sui-launch/src/lib/dapp-kit.ts` — wallet/client network configuration.
- Public `/casino` route — user-facing financial interaction; it must remain disabled until package and house IDs are configured.

## Threat Categories

### Spoofing

The application must use the wallet account selected by dApp Kit and must never accept a typed address as the player identity. Admin capabilities must remain object-controlled by Sui and never be represented by an address check in the frontend.

### Tampering

The client is untrusted. It must not choose outcomes, payouts, balances, or settlement results. Move must validate all game parameters, stake bounds, target bounds, pause state, payout caps, and vault liquidity. The frontend must treat transaction effects and emitted events as the source of truth.

### Repudiation

Every round must emit a `PlayEvent` containing player, game, outcome, stake, payout, win state, and monotonic round number. The UI should retain the digest and link to a public explorer, but the chain event remains authoritative.

### Information Disclosure

Wallet addresses and public round events are expected public data. Private keys, seed phrases, AdminCap IDs, UpgradeCap IDs, and server secrets must never be requested, logged, or embedded in client bundles.

### Denial of Service

Shared-object contention and insufficient vault liquidity can make play transactions fail. The contract should keep game execution bounded, use no unbounded storage loops, enforce finite limits, and expose pause controls. The UI must show a failed transaction instead of retrying automatically.

### Elevation of Privilege

Treasury operations, limit changes, pause state, and upgrades require object capabilities. The AdminCap and UpgradeCap should be held by separate multisig/timelock policies before any mainnet launch. Mainnet wagering additionally requires independent Move audit and legal/compliance review.