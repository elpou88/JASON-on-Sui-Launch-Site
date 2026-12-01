# Threat Model

## Project Overview

Jason Labs is a public React/Vite Sui experience with an on-chain casino surface. The casino frontend discovers a Sui wallet through the current dApp Kit, reads the connected account's native SUI balance through Sui gRPC, and asks the wallet to sign a Move transaction. The Move package owns a shared SUI vault, uses Sui protocol randomness to settle jackpot, wheel, and high/low rounds, and routes a fixed 2.5% stake fee to a package-fixed revenue address.

## Current Mainnet Exposure

Read-only Sui GraphQL checks on 2026-12-01 confirmed that the browser's wager
lock is not an on-chain pause:

- Casino package v2
  `0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde`
  still has public one-transaction random-play entrypoints
  `play_sui_round_claimable` and `play_jason_round_claimable`.
- Its JASON House
  `0x3f095614fc0c903138921da24ced99a7342025a19113be3383f2b9749b9eee86`
  was unpaused and funded at the time of the check. Its SUI House was also
  unpaused, though its vault was empty.
- Standalone slots package v1
  `0x44771c8023d37bbe389ca6e706d3790ca02ddfc35d113486e7638bdfcd8e71dd`
  had a public-entry ABI. Its JASON House
  `0x942adc6ec7de99043f3c42ab25458a7042fd50fa3ecaec4f286a6f127fd79716`
  was unpaused, funded, and carrying a nonzero locked reserve.

Direct transactions can bypass the web app's `BROWSER_WAGERING_ENABLED=false`
guard. Before wagering resumes, pause the existing Houses using their
authorized AdminCap and re-read the live package ABI, House state, and
capability custody. These observations are time-sensitive; verify them again
before acting. Local source changes and regression tests do not change the
published contracts.

The workspace source now makes the casino's one-transaction round methods and
legacy public reveal names abort, and adds private transaction-only reveal
targets. It applies the same public-stub/private-target pattern to standalone
slots. These are source-only changes: the live ABIs still expose the old public
methods. The current local casino source also narrows other live-public
entrypoints, so an in-place upgrade must not be attempted until a Move
compatibility check confirms it is accepted by the current package policy.

## Assets

- **Player SUI** — wagered coins and winning payouts. Loss or unauthorized transfer is the primary financial impact.
- **House vault** — shared native SUI liquidity used to fund payouts. Its solvency and withdrawal authority must be protected.
- **Revenue fees** — 250 basis points of every accepted stake, transferred atomically to the package-fixed revenue recipient and recorded by `RevenueEvent`.
- **AdminCap and UpgradeCap** — control treasury funding, withdrawals, pause state, limits, and package evolution. These must never enter browser or server storage.
- **Round events and package identity** — public evidence used to reconcile a player's wager, outcome, and payout with the published code.
- **Wallet connection state** — public addresses and transaction requests. No seed phrase, private key, or wallet credential belongs in this app.

## Trust Boundaries

- **Browser to wallet** — the browser may construct an intent, but the wallet must show and authorize the exact transaction.
- **Browser to Sui network** — RPC/gRPC responses are untrusted display data; settlement is accepted only from transaction effects and on-chain events.
- **Player to shared House and RevenueConfig objects** — any player may attempt a round, but the Move package alone enforces game, stake, target, payout, pause, vault, fee, and recipient rules.
- **Admin to House and package** — only the capability holder can change treasury controls; the upgrade capability is separate from normal gameplay.
- **Published package to upgrade authority** — future code must preserve storage and public-call compatibility under a controlled upgrade policy.

## Scan Anchors

- `contracts/jason-casino/sources/jason_casino.move` — highest-risk settlement, randomness, fee routing, treasury, and capability surface.
- `artifacts/jason-sui-launch/src/components/JasonCasino.tsx` — wallet connection, transaction construction, and user-facing transaction status.
- `artifacts/jason-sui-launch/src/lib/dapp-kit.ts` — wallet/client network configuration.
- Public `/casino` route — user-facing financial interaction; it must remain disabled until package, House, and RevenueConfig IDs are configured and the House has verified liquidity.

## Threat Categories

### Spoofing

The application must use the wallet account selected by dApp Kit and must never accept a typed address as the player identity. Admin capabilities must remain object-controlled by Sui and never be represented by an address check in the frontend.

### Tampering

The client is untrusted. It must not choose outcomes, payouts, balances, settlement results, fee percentages, or revenue recipients. Move must validate all game parameters, stake bounds, target bounds, pause state, payout caps, fee arithmetic, fixed recipient, and vault liquidity. Player payout and revenue transfer must remain atomic; if either is underfunded, the whole transaction must abort. The frontend must treat transaction effects and emitted events as the source of truth.

### Repudiation

Every accepted round must emit a `PlayEvent` containing player, game, outcome, stake, payout, win state, and monotonic round number, plus a matching `RevenueEvent` for the 2.5% fee. House withdrawals must emit `HouseWithdrawalEvent`. The UI should retain the digest and link to a public explorer, but chain events remain authoritative.

### Information Disclosure

Wallet addresses and public round events are expected public data. Private keys, seed phrases, AdminCap IDs, UpgradeCap IDs, and server secrets must never be requested, logged, or embedded in client bundles.

### Denial of Service

Shared-object contention and insufficient vault liquidity can make play transactions fail. The contract should keep game execution bounded, use no unbounded storage loops, enforce finite limits, and expose pause controls. The UI must show a failed transaction instead of retrying automatically. Operators must keep enough liquidity for the maximum payout plus the fee outflow.

### Elevation of Privilege

Treasury operations, limit changes, pause state, RevenueConfig creation, and upgrades require object capabilities. The RevenueConfig recipient and fee are fixed in package bytecode, but the UpgradeCap can change future rules and therefore must be held by a separate multisig/timelock policy from the AdminCap before funding. Mainnet wagering additionally requires independent Move audit and legal/compliance review.