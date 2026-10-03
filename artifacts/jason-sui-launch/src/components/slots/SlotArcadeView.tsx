import {
  ArrowUpRight,
  Check,
  Clock3,
  Flame,
  LockKeyhole,
  Orbit,
  ShieldCheck,
  Sparkles,
  Sun,
  Waves,
} from "lucide-react";
import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Link } from "wouter";
import afterburnWorld from "@assets/generated_images/jason-slots-afterburn-world.webp";
import tidalVaultWorld from "@assets/generated_images/jason-slots-tidal-vault-world.webp";
import sunforgeWorld from "@assets/generated_images/jason-slots-sunforge-world.webp";
import chronodriftWorld from "@assets/generated_images/jason-slots-chronodrift-world.webp";
import jadefireWorld from "@assets/generated_images/jason-slots-jadefire-world.webp";
import afterburnSymbols from "@assets/generated_images/jason-slots-afterburn-symbol-atlas.webp";
import tidalVaultSymbols from "@assets/generated_images/jason-slots-tidal-vault-symbol-atlas.webp";
import sunforgeSymbols from "@assets/generated_images/jason-slots-sunforge-symbol-atlas.webp";
import chronodriftSymbols from "@assets/generated_images/jason-slots-chronodrift-symbol-atlas.webp";
import jadefireSymbols from "@assets/generated_images/jason-slots-jadefire-symbol-atlas.webp";
import afterburnBonus from "../../../attached_assets/generated_images/jason-slots-bonus-afterburn.jpg";
import tidalVaultBonus from "../../../attached_assets/generated_images/jason-slots-bonus-tidal-vault.jpg";
import sunforgeBonus from "../../../attached_assets/generated_images/jason-slots-bonus-sunforge.jpg";
import chronodriftBonus from "../../../attached_assets/generated_images/jason-slots-bonus-chronodrift.jpg";
import jadefireBonus from "../../../attached_assets/generated_images/jason-slots-bonus-jadefire.jpg";
import "./slot-arcade.css";

export type SlotGameId =
  | "afterburn"
  | "tidal-vault"
  | "sunforge"
  | "chronodrift"
  | "jadefire-fortune";

export type SlotToken = "SUI" | "JASON";

export type SlotBonusStep = {
  kind: "free-spin" | "vault-pick";
  grid: number[];
  winningLines: number[];
  payout: string;
  multiplier: number;
  expandedReel: number | null;
  prizeCode: number | null;
};

export type SlotLastResult = {
  digest: string;
  round: string;
  gameId: SlotGameId;
  stake: string;
  fee: string;
  payout: string;
  netChange: string;
  netOutcome: "Net win" | "Break even" | "Partial return" | "No payout";
  won: boolean;
  grid: number[];
  winningLines: number[];
  bonusTriggered: boolean;
  bonusSteps: SlotBonusStep[];
  token?: SlotToken;
  basePayout?: string;
  bonusPayout?: string;
  totalPayout?: string;
};

export type SlotPendingRound = {
  id: string;
  objectRef?: { objectId: string; version: string; digest: string };
  round: string;
  gameId: SlotGameId;
  stake: string;
  token: SlotToken;
  committedAt?: string | null;
  expiresAt?: string | null;
  expireAtEpochMs?: number;
  revealAvailable: boolean;
  expireAvailable: boolean;
};

export type SlotArcadeViewProps = {
  gameId: SlotGameId;
  token: SlotToken;
  stake: string;
  balance: string | null;
  walletAddress: string | null;
  network: string | null;
  enabled: boolean;
  housePaused: boolean;
  isBusy: boolean;
  isReelSpinning: boolean;
  busyLabel: string | null;
  statusMessage: string | null;
  errorMessage: string | null;
  lastResult: SlotLastResult | null;
  claim: { id: string; amount: string; token?: SlotToken } | null;
  claimBusy: boolean;
  pendingRound?: SlotPendingRound | null;
  networkReady?: boolean;
  requiredNetwork?: string | null;
  walletActionBusy?: boolean;
  actionLockReason?: string | null;
  walletStateError?: boolean;
  onSelectGame: (gameId: SlotGameId) => void;
  onSelectToken: (token: SlotToken) => void;
  onStakeChange: (value: string) => void;
  onSpin: () => void;
  onClaim: () => void;
  onClearResult: () => void;
  onRevealRound?: () => void;
  onExpireRound?: () => void;
  onConnectWallet?: () => void;
  onSwitchNetwork?: () => void;
  onRefreshWalletState?: () => void;
};

const GAMES: Array<{
  id: SlotGameId;
  title: string;
  subtitle: string;
  feature: string;
  tagline: string;
  icon: typeof Flame;
  accent: string;
}> = [
  {
    id: "afterburn",
    title: "Neon Afterburn",
    subtitle: "01 / IGNITION",
    feature: "Expanding-wild free spins",
    tagline: "BURN BRIGHT",
    icon: Flame,
    accent: "#ff5b8d",
  },
  {
    id: "tidal-vault",
    title: "Tidal Vault",
    subtitle: "02 / DEEP CURRENT",
    feature: "Three protocol-random treasure reveals",
    tagline: "DIVE DEEP",
    icon: Waves,
    accent: "#63d9dc",
  },
  {
    id: "sunforge",
    title: "Sunforge Reels",
    subtitle: "03 / SOLAR FLARE",
    feature: "Expanded-reel bonus spins",
    tagline: "FORGE YOUR FATE",
    icon: Sun,
    accent: "#ffc66b",
  },
  {
    id: "chronodrift",
    title: "Chronodrift",
    subtitle: "04 / TIME SLIP",
    feature: "Three multiplier-step free spins",
    tagline: "BEND THE MOMENT",
    icon: Orbit,
    accent: "#a99aff",
  },
  {
    id: "jadefire-fortune",
    title: "Jadefire Fortune",
    subtitle: "05 / GREEN EMBER",
    feature: "Free-spin chain with retriggers",
    tagline: "FOLLOW THE EMBER",
    icon: Sparkles,
    accent: "#b5db79",
  },
];

const WORLD_ART: Record<SlotGameId, string> = {
  afterburn: afterburnWorld,
  "tidal-vault": tidalVaultWorld,
  sunforge: sunforgeWorld,
  chronodrift: chronodriftWorld,
  "jadefire-fortune": jadefireWorld,
};
const SYMBOL_ART: Record<SlotGameId, string> = {
  afterburn: afterburnSymbols,
  "tidal-vault": tidalVaultSymbols,
  sunforge: sunforgeSymbols,
  chronodrift: chronodriftSymbols,
  "jadefire-fortune": jadefireSymbols,
};
const BONUS_ART: Record<SlotGameId, string> = {
  afterburn: afterburnBonus,
  "tidal-vault": tidalVaultBonus,
  sunforge: sunforgeBonus,
  chronodrift: chronodriftBonus,
  "jadefire-fortune": jadefireBonus,
};
const BONUS_SCENE_COPY: Record<SlotGameId, { title: string; description: string; artLabel: string }> = {
  afterburn: {
    title: "The phoenix ascends",
    description: "A new flame breaks across the Neon Afterburn skyline.",
    artLabel: "An ember phoenix rising above a crimson neon city",
  },
  "tidal-vault": {
    title: "The vault opens",
    description: "Turquoise light spills from the deep-sea treasure chamber.",
    artLabel: "An open golden treasure chest glowing inside an underwater vault",
  },
  sunforge: {
    title: "The forge ignites",
    description: "Molten rings turn around the heart of the Sunforge.",
    artLabel: "A blazing sun at the center of a radiant molten-ring forge",
  },
  chronodrift: {
    title: "Time fractures",
    description: "An hourglass hangs inside a violet rift of warped stars.",
    artLabel: "A luminous hourglass in a violet clockwork time-rift",
  },
  "jadefire-fortune": {
    title: "The garden stirs",
    description: "A jade dragon circles the lantern above a lotus-lit garden.",
    artLabel: "A vivid jade dragon circling a glowing lantern in a palace garden",
  },
};

const PAYLINE_ROWS = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 0, 1, 0, 0],
  [2, 2, 1, 2, 2],
  [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [0, 1, 0, 1, 0],
] as const;

function formatPaylineLabels(lines: number[]) {
  return lines.map((line) => String(line + 1).padStart(2, "0")).join(", ");
}

const TIDAL_VAULT_PRIZE_LABELS = [
  "Empty chest",
  "Empty chest",
  "0.10× stake",
  "0.10× stake",
  "0.20× stake",
  "0.20× stake",
  "0.30× stake",
  "0.50× stake",
] as const;

function tidalVaultPrizeLabel(prizeCode: number | null) {
  if (prizeCode === null) return "Unknown prize";
  if (prizeCode < 2) {
    return TIDAL_VAULT_PRIZE_LABELS[prizeCode] ?? "Unknown prize";
  }
  const revisedRewardLabels = [
    "0.20× stake",
    "0.20× stake",
    "0.30× stake",
    "0.30× stake",
    "0.50× stake",
    "0.80× stake",
  ] as const;
  return revisedRewardLabels[prizeCode - 2] ?? "Unknown prize";
}

function formatAddress(address: string | null) {
  if (!address) return null;
  if (address.length <= 14) return address;
  return `${address.slice(0, 7)}…${address.slice(-5)}`;
}

function SymbolGrid({
  values,
  gameId,
  label,
  expandedReel = null,
  winningLines = [],
  revealing = false,
}: {
  values: number[];
  gameId: SlotGameId;
  label: string;
  expandedReel?: number | null;
  winningLines?: number[];
  revealing?: boolean;
}) {
  const safeValues = Array.from({ length: 15 }, (_, displayIndex) => {
    const reel = displayIndex % 5;
    const row = Math.floor(displayIndex / 5);
    return values[reel * 3 + row];
  });
  const winningCells = new Set<number>();
  winningLines.forEach((line) => {
    const rows = PAYLINE_ROWS[line];
    if (!rows) return;
    rows.forEach((row, reel) => winningCells.add(row * 5 + reel));
  });
  return (
    <div
      className={`slot-reel-grid slot-reel-grid--${gameId} ${revealing ? "slot-reel-grid--revealing" : ""}`}
      role="img"
      aria-label={`${label}, 5 reels by 3 rows${winningLines.length ? `, winning paylines ${formatPaylineLabels(winningLines)}` : ""}${expandedReel === null ? "" : `, reel ${expandedReel + 1} expanded to wilds`}`}
    >
      {safeValues.map((value, index) => {
        const reel = index % 5;
        const sourceIndex = reel * 3 + Math.floor(index / 5);
        const isExpandedWild = expandedReel === reel;
        const displayValue = isExpandedWild ? 6 : value;
        return (
          <div
            className={`slot-symbol ${value === undefined ? "slot-symbol--empty" : ""} ${isExpandedWild ? "slot-symbol--expanded-wild" : ""} ${winningCells.has(index) ? "slot-symbol--winning" : ""}`}
            key={`${sourceIndex}-${displayValue ?? "blank"}`}
            style={{ "--reel-index": reel } as CSSProperties}
          >
            {displayValue !== undefined && displayValue >= 0 && displayValue <= 7 && (
              <span
                className="slot-symbol-art"
                aria-hidden="true"
                style={{
                  backgroundImage: `url("${SYMBOL_ART[gameId]}")`,
                  backgroundPosition: `${(displayValue % 4) * (100 / 3)}% ${displayValue >= 4 ? "100%" : "0%"}`,
                }}
              />
            )}
            <span className="slot-symbol-code">
              {value === undefined ? "—" : isExpandedWild ? "WILD" : String(value)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function SpinningReels({ gameId, status }: { gameId: SlotGameId; status: string }) {
  return (
    <div
      className={`slot-reel-grid slot-reel-grid--${gameId} slot-reel-grid--awaiting`}
      role="status"
      aria-label={`${status}. No result is shown.`}
    >
      {Array.from({ length: 5 }, (_, reel) => (
        <div className="slot-spinning-reel" key={reel} aria-hidden="true">
          <div
            className="slot-spinning-strip"
            style={{
              "--reel-delay": `${-reel * 0.13}s`,
              "--reel-duration": `${0.66 + (reel % 3) * 0.09}s`,
            } as CSSProperties}
          >
            {Array.from({ length: 12 }, (_, index) => {
              const symbol = (index % 6 + reel * 2) % 8;
              return (
                <div className="slot-spinning-symbol" key={index}>
                  <span
                    className="slot-symbol-art"
                    style={{
                      backgroundImage: `url("${SYMBOL_ART[gameId]}")`,
                      backgroundPosition: `${(symbol % 4) * (100 / 3)}% ${symbol >= 4 ? "100%" : "0%"}`,
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="slot-spinning-glass" />
        </div>
      ))}
      <span className="slot-spinning-caption">{status}</span>
    </div>
  );
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="slot-meta">
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  );
}

function BonusStepCard({
  step,
  index,
  gameId,
  token,
}: {
  step: SlotBonusStep;
  index: number;
  gameId: SlotGameId;
  token: SlotToken;
}) {
  const isVault = step.kind === "vault-pick";
  return (
    <article className={`slot-bonus-step ${isVault ? "slot-bonus-step--vault" : ""}`}>
      <div className="slot-bonus-step-head">
        <span className="slot-step-number">{String(index + 1).padStart(2, "0")}</span>
        <div>
          <span className="slot-eyebrow">{isVault ? "VAULT REVEAL" : "FREE SPIN"}</span>
          <strong>{isVault ? "Treasure reward" : "Bonus reel result"}</strong>
        </div>
        {!isVault && <span className="slot-step-multiplier">×{step.multiplier}</span>}
      </div>
      {isVault ? (
        <div className="slot-vault-pick" role="img" aria-label={`Vault reward: ${tidalVaultPrizeLabel(step.prizeCode)}`}>
          <span className="slot-vault-pick-mark"><Waves size={18} aria-hidden="true" /></span>
          <span className="slot-vault-pick-copy">
            <span>PROTOCOL-RANDOM PRIZE</span>
            <strong>{tidalVaultPrizeLabel(step.prizeCode)}</strong>
          </span>
        </div>
      ) : (
        <SymbolGrid
          values={step.grid}
          gameId={gameId}
          label={`Free spin ${index + 1}`}
          expandedReel={step.expandedReel}
          winningLines={step.winningLines}
        />
      )}
      <div className="slot-step-data">
        <span>
          Step payout <b>{step.payout} {token}</b>
        </span>
        {step.expandedReel !== null && (
          <span>
            Wild reel <b>{step.expandedReel + 1}</b>
          </span>
        )}
      </div>
    </article>
  );
}

function BonusReveal({
  gameId,
  digest,
  token,
  bonusPayout,
  bonusSteps,
  onContinue,
}: {
  gameId: SlotGameId;
  digest: string;
  token: SlotToken;
  bonusPayout: string | undefined;
  bonusSteps: SlotBonusStep[];
  onContinue: () => void;
}) {
  const scene = BONUS_SCENE_COPY[gameId];
  const gameTitle = GAMES.find((game) => game.id === gameId)?.title ?? gameId;
  const bonusStepLabel = gameId === "tidal-vault" ? "REVEALS" : "FREE SPINS";
  return (
    <section
      className={`slot-bonus-reveal slot-bonus-reveal--${gameId}`}
      aria-labelledby="slot-bonus-reveal-title"
      aria-describedby="slot-bonus-reveal-description"
    >
      <div className="slot-bonus-reveal-art">
        <img src={BONUS_ART[gameId]} alt={scene.artLabel} />
        <span className="slot-bonus-reveal-vignette" aria-hidden="true" />
        <div className="slot-bonus-reveal-copy">
          <span className="slot-bonus-reveal-kicker"><i /> SUI EVENT CONFIRMED · BONUS TRIGGERED</span>
          <h3 id="slot-bonus-reveal-title">{scene.title}</h3>
          <p id="slot-bonus-reveal-description">{scene.description}</p>
        </div>
        <div className="slot-bonus-reveal-proof" aria-label="Confirmed bonus event details">
          <span>GAME <b>{gameTitle}</b></span>
          <span>BONUS <b>{bonusPayout === undefined ? "Not provided" : `${bonusPayout} ${token}`}</b></span>
          <span>{bonusStepLabel} <b>{bonusSteps.length}</b></span>
        </div>
        <div className="slot-bonus-reveal-digest">
          <span>VALIDATED TRANSACTION DIGEST</span>
          <code>{digest}</code>
        </div>
      </div>
      <section className="slot-bonus-reveal-rounds" aria-labelledby="slot-bonus-reveal-rounds-title">
        <div className="slot-bonus-reveal-rounds-head">
          <span>CONFIRMED EVENT DATA</span>
          <h4 id="slot-bonus-reveal-rounds-title">{gameId === "tidal-vault" ? "Vault prize reveals" : "Bonus spin results"}</h4>
        </div>
        {bonusSteps.length > 0 ? (
          <div className="slot-bonus-reveal-rounds-grid">
            {bonusSteps.map((step, index) => (
              <BonusStepCard
                key={`${step.kind}-${index}`}
                step={step}
                index={index}
                gameId={gameId}
                token={token}
              />
            ))}
          </div>
        ) : (
          <p className="slot-no-bonus-data">No individual bonus-round results were included in this confirmed event.</p>
        )}
      </section>
      <div className="slot-bonus-reveal-footer">
        <span>Spin grids and payouts above come from the confirmed event.</span>
        <button type="button" onClick={onContinue}>
          Continue to full result details <ArrowUpRight size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

export function SlotArcadeView({
  gameId,
  token,
  stake,
  balance,
  walletAddress,
  network,
  enabled,
  housePaused,
  isBusy,
  isReelSpinning,
  busyLabel,
  statusMessage,
  errorMessage,
  lastResult,
  claim,
  claimBusy,
  pendingRound = null,
  networkReady = true,
  requiredNetwork = null,
  walletActionBusy = false,
  actionLockReason = null,
  walletStateError = false,
  onSelectGame,
  onSelectToken,
  onStakeChange,
  onSpin,
  onClaim,
  onClearResult,
  onRevealRound,
  onExpireRound,
  onConnectWallet,
  onSwitchNetwork,
  onRefreshWalletState,
}: SlotArcadeViewProps) {
  const [dismissedBonusKey, setDismissedBonusKey] = useState<string | null>(null);
  const selectedGame = GAMES.find((game) => game.id === gameId) ?? GAMES[0];
  const GameIcon = selectedGame.icon;
  const wrongNetwork = networkReady === false;
  const locked = !enabled || housePaused || !walletAddress || wrongNetwork || isBusy || Boolean(actionLockReason);
  const lockReason = !enabled
    ? "Slots are not configured"
    : housePaused
      ? "House is paused"
      : !walletAddress
        ? "Connect a wallet in the casino shell"
        : wrongNetwork
          ? `Switch to ${requiredNetwork || "the required network"}`
        : actionLockReason;
  const pendingMatchesGame = pendingRound?.gameId === gameId;
  const resultMatchesGame = lastResult?.gameId === gameId && !pendingMatchesGame;
  const bonusResultKey = lastResult ? `${lastResult.digest}:${lastResult.gameId}` : "";
  const showBonusReveal = Boolean(
    resultMatchesGame &&
    lastResult?.bonusTriggered &&
    dismissedBonusKey !== bonusResultKey,
  );
  const resultToken = lastResult?.token ?? token;
  const claimToken = claim?.token ?? token;
  const reelsMoving = isReelSpinning || pendingMatchesGame;
  const reelStatus = pendingMatchesGame
    ? isReelSpinning
      ? "REVEAL IN PROGRESS · NO RESULT SHOWN"
      : pendingRound?.revealAvailable ? "RESULT LOCKED · RETRY REVEAL" : "RESULT LOCKED · EXPIRED"
    : "CONFIRMING ON SUI · NO RESULT SHOWN";
  const actionBusy = walletActionBusy || isBusy;
  const canClaim = Boolean(claim && enabled && walletAddress && !wrongNetwork && !claimBusy && !actionBusy);
  const style = { "--slot-accent": selectedGame.accent } as CSSProperties;

  return (
    <main className={`slot-arcade slot-world-${gameId}`} style={style} data-game={gameId}>
      <header className="slot-topbar">
        <div className="slot-brand">
          <Link href="/casino" className="slot-casino-link" aria-label="Back to casino">← CASINO</Link>
          <span className="slot-brand-mark" aria-hidden="true">J</span>
          <div>
            <strong>JASON</strong>
            <span>SUI ARCADE / SLOTS</span>
          </div>
        </div>
        <div className="slot-topbar-right">
          <span className={`slot-network ${network ? "" : "is-unset"} ${wrongNetwork ? "is-warning" : ""}`}>
            <i />
            {networkReady === false
              ? `SWITCH NETWORK${requiredNetwork ? ` · ${requiredNetwork}` : ""}`
              : network || "NETWORK UNSET"}
          </span>
          <div className="slot-wallet-state">
            <span className="slot-wallet-icon"><ShieldCheck size={15} /></span>
            <div>
              <span>{walletAddress ? "WALLET READY" : "WALLET REQUIRED"}</span>
              <strong>{formatAddress(walletAddress) ?? "Connect in casino shell"}</strong>
            </div>
          </div>
          {!walletAddress && onConnectWallet && (
            <button className="slot-header-action" type="button" onClick={onConnectWallet} disabled={actionBusy}>
              Connect wallet <ArrowUpRight size={14} />
            </button>
          )}
          {wrongNetwork && onSwitchNetwork && (
            <button className="slot-header-action slot-header-action--network" type="button" onClick={onSwitchNetwork} disabled={actionBusy}>
              Switch network <ArrowUpRight size={14} />
            </button>
          )}
        </div>
      </header>

      <div className="slot-content">
        <section className="slot-intro">
          <div>
            <span className="slot-kicker"><span /> JASON ORIGINALS · SUI-SETTLED PLAY</span>
            <h1>{selectedGame.title}<br /><em>{selectedGame.tagline}</em></h1>
            <p>Five original reel worlds. Every displayed result comes from a confirmed chain event.</p>
          </div>
          <div className="slot-intro-stamp" aria-label="Every result is on-chain verified">
            <span>JASON / SUI</span>
            <ShieldCheck size={21} />
            <b>ON-CHAIN<br />CONFIRMED</b>
          </div>
        </section>

        <nav className="slot-game-nav" aria-label="Choose a slot game">
          <div className="slot-nav-label">
            <span className="slot-eyebrow">CHOOSE YOUR REEL</span>
            <span>05 WORLDS</span>
          </div>
          <div className="slot-game-list">
            {GAMES.map((game, index) => {
              const Icon = game.icon;
              return (
                <button
                  className={`slot-game-tab ${gameId === game.id ? "is-active" : ""}`}
                  key={game.id}
                  style={{ "--tab-accent": game.accent } as CSSProperties}
                  type="button"
                  aria-pressed={gameId === game.id}
                  onClick={() => onSelectGame(game.id)}
                  disabled={actionBusy}
                >
                  <span className="slot-game-index">0{index + 1}</span>
                  <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
                  <strong>{game.title}</strong>
                  <span className="slot-tab-feature">{game.feature}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="slot-main-layout">
          <section className="slot-machine-panel" aria-labelledby="slot-game-title">
            <div className="slot-machine-top">
              <div className="slot-machine-name">
                <span className="slot-eyebrow">{selectedGame.subtitle}</span>
                <h2 id="slot-game-title">{selectedGame.title}</h2>
              </div>
              <div className="slot-feature-tag"><GameIcon size={15} /> {selectedGame.feature}</div>
            </div>

            <div className="slot-machine-scene">
              <img className="slot-scene-background" src={WORLD_ART[gameId]} alt="" aria-hidden="true" />
              <div className="slot-scene-orbit slot-scene-orbit-a" />
              <div className="slot-scene-orbit slot-scene-orbit-b" />
              <div className="slot-world-art" aria-hidden="true">
                <span className="slot-world-sigil"><GameIcon size={30} /></span>
                <span className="slot-world-spark slot-world-spark-a" />
                <span className="slot-world-spark slot-world-spark-b" />
                <span className="slot-world-spark slot-world-spark-c" />
                <span className="slot-world-wordmark">{selectedGame.title}</span>
                <span className="slot-world-submark">{selectedGame.subtitle}</span>
              </div>
              <div className="slot-scene-topline">
                <span>JASON ORIGINAL / 5 × 3</span>
                <span><i /> {reelsMoving ? reelStatus : enabled ? "DEPLOYMENT READY" : "CONFIGURATION REQUIRED"}</span>
              </div>
              <div className="slot-machine-bezel">
                <div className="slot-machine-brandline">
                  <span>JASON</span>
                  <span className="slot-bezel-center">SUI • VERIFIED PLAY</span>
                  <span>VOL. 01</span>
                </div>
                {reelsMoving ? (
                  <SpinningReels gameId={gameId} status={reelStatus} />
                ) : resultMatchesGame ? (
                  <SymbolGrid
                    values={lastResult.grid}
                    gameId={gameId}
                    label="Confirmed base-game result"
                    winningLines={lastResult.winningLines}
                    revealing
                  />
                ) : (
                  <div className="slot-idle-grid">
                    <span className="slot-idle-label">REEL ARRAY / AWAITING CONFIRMED RESULT</span>
                    <div className="slot-idle-cells" aria-hidden="true">
                      {Array.from({ length: 15 }, (_, i) => (
                        <span key={i}>
                          <i
                            className="slot-idle-symbol-art"
                            style={{
                              backgroundImage: `url("${SYMBOL_ART[gameId]}")`,
                              backgroundPosition: `${(i % 4) * (100 / 3)}% ${i % 8 >= 4 ? "100%" : "0%"}`,
                            }}
                          />
                        </span>
                      ))}
                    </div>
                    <span className="slot-idle-bottom">SYMBOLS APPEAR AFTER ON-CHAIN CONFIRMATION</span>
                  </div>
                )}
                <div className="slot-machine-foot">
                  <span>REEL 01—05</span>
                  <span>
                    {resultMatchesGame && lastResult?.winningLines.length
                      ? `WINNING LINES ${formatPaylineLabels(lastResult.winningLines)}`
                      : selectedGame.feature.toUpperCase()}
                  </span>
                  <span>ROW 01—03</span>
                </div>
              </div>
              <div className="slot-cabinet-plinth"><span>JASON</span><b>FORTUNE FAVOURS THE VERIFIED</b><span>№ 01</span></div>
              <div className="slot-scene-reflection" />
              {!enabled && (
                <div className="slot-config-overlay">
                  <span className="slot-lock-mark"><LockKeyhole size={18} /></span>
                  <strong>STANDBY</strong>
                  <span>Deployment not configured</span>
                </div>
              )}
            </div>

            {!enabled && (
              <div className="slot-config-note" role="status">
                <LockKeyhole size={17} />
                <p>
                  <strong>Standalone slots package required.</strong> Configure the new package
                  and its separately funded SUI and JASON houses before play is enabled.
                </p>
              </div>
            )}
            {housePaused && enabled && (
              <div className="slot-paused-note" role="status">
                <Clock3 size={16} /> The house is paused. New spins are locked; confirmed payouts and committed rounds remain available.
              </div>
            )}
            {statusMessage && <div className="slot-feedback slot-feedback--status" role="status">{statusMessage}</div>}
            {errorMessage && <div className="slot-feedback slot-feedback--error" role="alert">{errorMessage}</div>}

            {pendingMatchesGame && pendingRound && (
              <section className="slot-pending-round" aria-labelledby="slot-pending-title">
                <div className="slot-pending-seal"><Clock3 size={21} /></div>
                <div className="slot-pending-copy">
                  <span className="slot-eyebrow">COMMITTED · AWAITING REVEAL</span>
                  <h3 id="slot-pending-title">Your result is locked</h3>
                  <p>The stake is committed. Only a confirmed on-chain reveal can produce a result; these placeholders are not reel outcomes.</p>
                </div>
                <div className="slot-pending-data">
                  <Meta label="Round">{pendingRound.round}</Meta>
                  <Meta label="Commit reference">{pendingRound.id}</Meta>
                  <Meta label="Committed stake">{pendingRound.stake} {pendingRound.token}</Meta>
                  {pendingRound.committedAt && <Meta label="Committed at">{pendingRound.committedAt}</Meta>}
                  {pendingRound.expiresAt && <Meta label="Expires at">{pendingRound.expiresAt}</Meta>}
                </div>
                <div className="slot-pending-actions">
                  {onRevealRound && (
                    <button type="button" className="slot-reveal-button" onClick={onRevealRound} disabled={!enabled || !walletAddress || wrongNetwork || actionBusy || !pendingRound.revealAvailable}>
                      Reveal committed round <ArrowUpRight size={15} />
                    </button>
                  )}
                  {onExpireRound && (
                    <button type="button" className="slot-expire-button" onClick={onExpireRound} disabled={!enabled || !walletAddress || wrongNetwork || actionBusy || !pendingRound.expireAvailable}>
                      Expire committed round
                    </button>
                  )}
                </div>
              </section>
            )}
            {pendingRound && !pendingMatchesGame && (
              <div className="slot-other-result slot-other-pending" role="status">
                <Clock3 size={15} />
                <span>
                  A committed round is waiting in {GAMES.find((game) => game.id === pendingRound.gameId)?.title ?? "another game"}.
                </span>
                <button type="button" onClick={() => onSelectGame(pendingRound.gameId)} disabled={actionBusy}>
                  View round
                </button>
              </div>
            )}

            {resultMatchesGame && lastResult && (
              <>
              {showBonusReveal && (
                <BonusReveal
                  gameId={lastResult.gameId}
                  digest={lastResult.digest}
                  token={resultToken}
                  bonusPayout={lastResult.bonusPayout}
                  bonusSteps={lastResult.bonusSteps}
                  onContinue={() => setDismissedBonusKey(bonusResultKey)}
                />
              )}
              <section className="slot-result" aria-labelledby="slot-result-title">
                <div className="slot-result-heading">
                  <span className={`slot-result-check ${lastResult.netChange.startsWith("+") ? "is-win" : ""}`}>
                    {lastResult.netChange.startsWith("+") ? <Sparkles size={16} /> : <Check size={16} />}
                  </span>
                  <div>
                    <span className="slot-eyebrow">CONFIRMED ON SUI · ROUND {lastResult.round}</span>
                    <h3 id="slot-result-title">{lastResult.netOutcome}</h3>
                  </div>
                  <button className="slot-text-button" type="button" onClick={onClearResult}>
                    Clear result
                  </button>
                </div>
                <div className="slot-return-summary">
                  <div>
                    <span className="slot-eyebrow">NET GAME RESULT</span>
                    <strong className={lastResult.netChange.startsWith("+") ? "is-positive" : lastResult.netChange.startsWith("-") ? "is-negative" : ""}>
                      {lastResult.netChange} {resultToken}
                    </strong>
                  </div>
                  <span>After stake + 2.5% contract fee · excludes Sui gas</span>
                </div>
                <div className="slot-result-values">
                  <Meta label="Stake">{lastResult.stake} {resultToken}</Meta>
                  <Meta label="Gross payout">
                    {lastResult.totalPayout ?? lastResult.payout} {resultToken}
                  </Meta>
                  <Meta label="Contract fee">{lastResult.fee} {resultToken}</Meta>
                  {lastResult.bonusPayout !== undefined && <Meta label="Bonus payout">{lastResult.bonusPayout} {resultToken}</Meta>}
                  <Meta label="Winning lines">
                    {lastResult.winningLines.length ? formatPaylineLabels(lastResult.winningLines) : "None"}
                  </Meta>
                </div>
                {claim && resultMatchesGame && (
                  <div className="slot-inline-claim">
                    <div>
                      <span className="slot-eyebrow">GROSS PAYOUT · READY TO CLAIM</span>
                      <strong>{claim.amount} {claimToken}</strong>
                    </div>
                    <button type="button" onClick={onClaim} disabled={!canClaim}>
                      {claimBusy ? "Claiming…" : "Claim payout"}
                      {!claimBusy && <ArrowUpRight size={15} />}
                    </button>
                  </div>
                )}
                {lastResult.bonusTriggered && (
                  <div className="slot-bonus">
                    <div className="slot-bonus-heading">
                      <div>
                        <span className="slot-eyebrow">BONUS EVENT SEQUENCE</span>
                        <h4>Bonus rounds</h4>
                      </div>
                      <span>{String(lastResult.bonusSteps.length).padStart(2, "0")} EVENTS</span>
                    </div>
                    {lastResult.bonusSteps.length > 0 ? (
                      <div className="slot-bonus-list">
                        {lastResult.bonusSteps.map((step, index) => (
                          <BonusStepCard key={`${index}-${step.kind}`} step={step} index={index} gameId={gameId} token={resultToken} />
                        ))}
                      </div>
                    ) : (
                      <p className="slot-no-bonus-data">Bonus was triggered; no bonus-step events were included in this result.</p>
                    )}
                  </div>
                )}
              </section>
              <details className="slot-result-proof">
                <summary>ON-CHAIN PROOF · TRANSACTION DIGEST</summary>
                <code>{lastResult.digest}</code>
              </details>
              </>
            )}
            {lastResult && !resultMatchesGame && (
              <div className="slot-other-result slot-other-pending" role="status">
                <Check size={15} />
                <span>
                  Confirmed result available for {GAMES.find((game) => game.id === lastResult.gameId)?.title ?? "another game"}.
                </span>
                <button type="button" onClick={() => onSelectGame(lastResult.gameId)} disabled={actionBusy}>
                  View result
                </button>
              </div>
            )}
          </section>

          <aside className="slot-control-column">
            <section className="slot-control-panel" aria-labelledby="slot-wager-title">
              <div className="slot-control-heading">
                <div><span className="slot-eyebrow">PLAY CONTROL</span><h2 id="slot-wager-title">Your wager</h2></div>
                <span className="slot-control-mark"><GameIcon size={18} /></span>
              </div>
              <div className="slot-balance-line">
                <span>Available balance</span>
                <strong>{balance === null ? "—" : balance} <small>{token}</small></strong>
              </div>
              <fieldset className="slot-token-picker" disabled={actionBusy}>
                <legend>PLAY WITH</legend>
                {(["SUI", "JASON"] as const).map((asset) => (
                  <button
                    type="button"
                    key={asset}
                    className={token === asset ? "is-selected" : ""}
                    aria-pressed={token === asset}
                    onClick={() => onSelectToken(asset)}
                  >
                    <span className={`slot-token-emblem slot-token-emblem--${asset.toLowerCase()}`}>{asset === "SUI" ? "S" : "J"}</span>
                    {asset}
                    {token === asset && <Check size={14} />}
                  </button>
                ))}
              </fieldset>
              <label className="slot-stake-field">
                <span>STAKE PER SPIN</span>
                <div className="slot-stake-input-wrap">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={stake}
                    onChange={(event) => onStakeChange(event.currentTarget.value)}
                    aria-label={`Stake amount in ${token}`}
                    disabled={!enabled || housePaused || wrongNetwork || actionBusy}
                  />
                  <span>{token}</span>
                </div>
              </label>
              <div className="slot-wager-info">
                <span><ShieldCheck size={13} /> Outcome verified on-chain</span>
                <span>5 reels <i /> 3 rows</span>
              </div>
              <button className="slot-spin-button" type="button" onClick={onSpin} disabled={locked}>
                <span className="slot-spin-icon"><GameIcon size={18} /></span>
                <span>{isBusy ? busyLabel || "Confirming spin…" : lockReason ? "Spin unavailable" : "SPIN REELS"}</span>
                {!locked && <ArrowUpRight size={17} />}
              </button>
              {lockReason && <p className="slot-control-lock"><LockKeyhole size={13} /> {lockReason}</p>}
              {walletStateError && onRefreshWalletState && (
                <button
                  className="slot-wallet-refresh"
                  type="button"
                  onClick={onRefreshWalletState}
                  disabled={actionBusy}
                >
                  Recheck wallet rounds
                </button>
              )}
              {isBusy && busyLabel && <p className="slot-busy-label"><span />{busyLabel}</p>}
            </section>

            {claim && !resultMatchesGame && (
              <section className="slot-claim-panel" aria-labelledby="slot-claim-title">
                <div className="slot-claim-icon"><Sparkles size={17} /></div>
                <div className="slot-claim-copy">
                  <span className="slot-eyebrow">READY TO COLLECT</span>
                  <h3 id="slot-claim-title">Confirmed payout</h3>
                  <strong>{claim.amount} {claimToken}</strong>
                </div>
                <button type="button" onClick={onClaim} disabled={!canClaim}>
                  {claimBusy ? "Claiming…" : "Claim payout"}
                  {!claimBusy && <ArrowUpRight size={15} />}
                </button>
                <span className="slot-claim-id">CLAIM REF · {claim.id}</span>
              </section>
            )}

            <section className="slot-fair-play">
              <span className="slot-fair-icon"><ShieldCheck size={16} /></span>
              <div>
                <strong>Results, not promises.</strong>
                <p>This view only displays outcomes supplied after chain confirmation. No local spin simulation.</p>
              </div>
            </section>
          </aside>
        </div>

        <footer className="slot-footer">
          <span>JASON SUI ARCADE</span>
          <span><span className="slot-footer-dot" /> VERIFIED EVENT DATA ONLY</span>
          <span>PLAY RESPONSIBLY · 18+</span>
        </footer>
      </div>
    </main>
  );
}

export default SlotArcadeView;