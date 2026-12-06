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
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { displayTokenSymbol } from "@/lib/brand";
import afterburnWorld from "@assets/generated_images/jason-slots-afterburn-world.webp";
import tidalVaultWorld from "@assets/generated_images/jason-slots-tidal-vault-world.webp";
import sunforgeWorld from "@assets/generated_images/jason-slots-sunforge-world.webp";
import chronodriftWorld from "@assets/generated_images/jason-slots-chronodrift-world.webp";
import jadefireWorld from "@assets/generated_images/jason-slots-jadefire-world.webp";
import afterburnSymbols from "@assets/generated_images/jason-slots-afterburn-symbol-atlas.webp";
import tidalVaultSymbols from "@assets/generated_images/jason-slots-tidal-vault-symbol-atlas.webp";
import tidalVaultChestBase from "@assets/generated_images/tidal-vault-chest-base-cutout.webp";
import tidalVaultChestLid from "@assets/generated_images/tidal-vault-chest-lid-cutout.webp";
import sunforgeSymbols from "@assets/generated_images/jason-slots-sunforge-symbol-atlas.webp";
import chronodriftSymbols from "@assets/generated_images/jason-slots-chronodrift-symbol-atlas.webp";
import jadefireSymbols from "@assets/generated_images/jason-slots-jadefire-symbol-atlas.webp";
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
  packageId?: string;
  typeOriginPackageId?: string;
  houseId?: string;
  unifiedPackage?: boolean;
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
  wageringEnabled: boolean;
  wageringLockReason: string;
  housePaused: boolean;
  maximumStake: string | null;
  liveMaximumStake: string | null;
  jasonLiveCapExceeded: boolean;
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

const SYMBOL_COLUMN_POSITIONS = ["1.5%", "33.8%", "66.2%", "98.5%"] as const;
const SYMBOL_ROW_POSITIONS = ["4%", "96%"] as const;

function symbolBackgroundPosition(symbol: number) {
  return `${SYMBOL_COLUMN_POSITIONS[symbol % 4]} ${SYMBOL_ROW_POSITIONS[symbol >= 4 ? 1 : 0]}`;
}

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

const SLOT_GAME_BONUS_RULES: Record<SlotGameId, string> = {
  afterburn: "4 free spins · one random reel expands to WILDs each spin · 11% virtual stake per bonus spin.",
  "tidal-vault": "3 random picks · each pays 0×, 0.20×, 0.30×, 0.50×, or 0.80× the wager.",
  sunforge: "4 free spins · one random reel expands to WILDs each spin · 11% virtual stake per bonus spin.",
  chronodrift: "3 free spins at 1×, 2×, then 3× · 20% virtual stake per bonus spin.",
  "jadefire-fortune": "4 free spins · an expanding WILD reel · 3+ scatters on either of the first 6 bonus grids add a spin, up to 10 total · 9% virtual stake.",
};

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

function SlotReelColumn({
  gameId,
  reelIndex,
  resultSymbols,
  winningRows,
  expandedWild,
  fastStop,
  concealed = false,
}: {
  gameId: SlotGameId;
  reelIndex: number;
  resultSymbols: Array<number | undefined> | null;
  winningRows: Set<number>;
  expandedWild: boolean;
  fastStop: boolean;
  concealed?: boolean;
}) {
  if (concealed) {
    return (
      <div
        className="slot-spinning-reel slot-reel-concealed"
        aria-hidden="true"
        style={{ "--reel-column": reelIndex + 1 } as CSSProperties}
      >
        {Array.from({ length: 3 }, (_, row) => (
          <div className="slot-symbol slot-reel-concealed-cell" key={row}>
            <span className="slot-reel-concealed-mark">?</span>
          </div>
        ))}
      </div>
    );
  }
  const hasResult = resultSymbols !== null;
  return (
    <div
      className="slot-spinning-reel"
      aria-hidden={!hasResult}
      style={{ "--reel-column": reelIndex + 1 } as CSSProperties}
    >
      <div
        className={`slot-spinning-strip ${hasResult ? "slot-spinning-strip--landed" : "slot-spinning-strip--active"}`}
        style={{
          "--reel-delay": `${-reelIndex * 0.13}s`,
          "--reel-duration": `${0.66 + (reelIndex % 3) * 0.09}s`,
          "--reel-stop-delay": `${reelIndex * (fastStop ? 42 : 110)}ms`,
          transform: hasResult ? "translate3d(0, -75%, 0)" : undefined,
        } as CSSProperties}
      >
        {Array.from({ length: 24 }, (_, index) => {
          const isOutcomeCell = hasResult && index >= 18 && index < 21;
          const symbol = isOutcomeCell
            ? resultSymbols[index - 18]
            : (index % 6 + reelIndex * 2) % 8;
          const displaySymbol = expandedWild && hasResult ? 6 : symbol;
          const resultRow = index - 18;
          return (
            <div
              className={`slot-symbol slot-spinning-symbol${isOutcomeCell ? " slot-symbol--result" : ""}${isOutcomeCell && winningRows.has(resultRow) ? " slot-symbol--winning" : ""}${isOutcomeCell && expandedWild ? " slot-symbol--expanded-wild" : ""}`}
              key={index}
            >
              {displaySymbol !== undefined && displaySymbol >= 0 && displaySymbol <= 7 && (
                <span
                  className="slot-symbol-art"
                  aria-hidden="true"
                  style={{
                    backgroundImage: `url("${SYMBOL_ART[gameId]}")`,
                    backgroundPosition: symbolBackgroundPosition(displaySymbol),
                  }}
                />
              )}
              {isOutcomeCell && expandedWild && (
                <span className="slot-symbol-code">
                  WILD
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="slot-spinning-glass" />
    </div>
  );
}

function SymbolGrid({
  values,
  gameId,
  label,
  expandedReel = null,
  winningLines = [],
  spinning = false,
  status = null,
  fastStop = false,
  interactiveReveal = false,
  revealedReels = [],
}: {
  values: number[];
  gameId: SlotGameId;
  label: string;
  expandedReel?: number | null;
  winningLines?: number[];
  spinning?: boolean;
  status?: string | null;
  fastStop?: boolean;
  interactiveReveal?: boolean;
  revealedReels?: number[];
}) {
  const resultAvailable = !spinning && values.length >= 15;
  const hiddenReelCount = interactiveReveal
    ? Math.max(0, 5 - revealedReels.length)
    : 0;
  const winningRowsByReel = Array.from({ length: 5 }, (_, reel) => {
    const rows = new Set<number>();
    winningLines.forEach((line) => {
      const row = PAYLINE_ROWS[line]?.[reel];
      if (row !== undefined) rows.add(row);
    });
    return rows;
  });
  return (
    <div
      className={`slot-reel-grid${spinning ? " slot-reel-grid--spinning" : ""} slot-reel-grid--${gameId}`}
      role={spinning ? "status" : "img"}
      aria-label={spinning
        ? `${status ?? "Reels spinning"}. No result is shown.`
        : hiddenReelCount > 0
          ? `${label}, 5 reels by 3 rows. ${hiddenReelCount} confirmed reels are still covered.`
          : `${label}, 5 reels by 3 rows${winningLines.length ? `, winning paylines ${formatPaylineLabels(winningLines)}` : ""}${expandedReel === null ? "" : `, reel ${expandedReel + 1} expanded to wilds`}`}
    >
      {Array.from({ length: 5 }, (_, reel) => {
        const reelRevealed = !interactiveReveal || revealedReels.includes(reel);
        const hasConfirmedReel = resultAvailable && reelRevealed;
        return (
          <SlotReelColumn
            key={`reel-${reel}`}
            gameId={gameId}
            reelIndex={reel}
            resultSymbols={hasConfirmedReel
              ? Array.from({ length: 3 }, (_, row) => values[reel * 3 + row])
              : null}
            winningRows={winningRowsByReel[reel]}
            expandedWild={expandedReel === reel}
            fastStop={fastStop}
            concealed={resultAvailable && interactiveReveal && !reelRevealed}
          />
        );
      })}
      {status && <span className="slot-spinning-caption">{status}</span>}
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

const BONUS_SPIN_SEQUENCE_GAP_MS = 1_150;
const BONUS_REEL_SPIN_MS = 580;
const BONUS_RESULT_REVEAL_MS = 1_090;

type BonusStepPhase = "queued" | "spinning" | "landing" | "revealed";

const BONUS_REEL_SPIN_DURATION_MS = 1_450;
const BONUS_REEL_LANDING_DURATION_MS = 850;
const BONUS_REEL_RESULT_HOLD_MS = 700;

function BonusFreeSpinReel({
  steps,
  gameId,
  token,
}: {
  steps: SlotBonusStep[];
  gameId: SlotGameId;
  token: SlotToken;
}) {
  const reelRef = useRef<HTMLDivElement>(null);
  const [hasStarted, setHasStarted] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [phase, setPhase] = useState<BonusStepPhase>("queued");
  const [runId, setRunId] = useState(0);
  const step = steps[activeIndex];
  const isRevealed = phase === "revealed";
  const isComplete = activeIndex === steps.length - 1 && isRevealed;

  useEffect(() => {
    const node = reelRef.current;
    if (!node || hasStarted) return;
    if (!("IntersectionObserver" in window)) {
      setHasStarted(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasStarted]);

  useEffect(() => {
    if (!hasStarted || steps.length === 0) return;

    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setActiveIndex(steps.length - 1);
      setPhase("revealed");
      return;
    }

    const timers: number[] = [];
    const playStep = (index: number) => {
      setActiveIndex(index);
      setPhase("spinning");
      timers.push(window.setTimeout(
        () => setPhase("landing"),
        BONUS_REEL_SPIN_DURATION_MS,
      ));
      timers.push(window.setTimeout(
        () => setPhase("revealed"),
        BONUS_REEL_SPIN_DURATION_MS + BONUS_REEL_LANDING_DURATION_MS,
      ));

      if (index < steps.length - 1) {
        timers.push(window.setTimeout(
          () => playStep(index + 1),
          BONUS_REEL_SPIN_DURATION_MS + BONUS_REEL_LANDING_DURATION_MS + BONUS_REEL_RESULT_HOLD_MS,
        ));
      }
    };

    playStep(0);
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [hasStarted, runId, steps.length]);

  if (!step) return null;

  const confirmedGridVisible = phase === "landing" || isRevealed;
  const phaseLabel = phase === "queued"
    ? "BONUS REEL READY"
    : phase === "spinning"
      ? "BONUS REELS SPINNING"
      : phase === "landing"
        ? "LANDING CONFIRMED RESULT"
        : "BONUS SPIN CONFIRMED";

  function replayBonusReels() {
    setActiveIndex(0);
    setPhase("spinning");
    setRunId((current) => current + 1);
  }

  return (
    <div
      ref={reelRef}
      className="slot-bonus-reel"
      data-bonus-phase={phase}
      aria-label="Separate bonus reel"
    >
      <div className="slot-bonus-reel-heading">
        <div>
          <span className="slot-eyebrow">SEPARATE BONUS REEL</span>
          <strong>{phaseLabel}</strong>
        </div>
        <span>SPIN {String(activeIndex + 1).padStart(2, "0")} / {String(steps.length).padStart(2, "0")}</span>
      </div>

      <div className="slot-bonus-reel-machine">
        {hasStarted ? (
          <SymbolGrid
            values={confirmedGridVisible ? step.grid : []}
            gameId={gameId}
            label={`Confirmed free spin ${activeIndex + 1}${phase === "landing" ? ", reels landing" : ""}`}
            expandedReel={isRevealed ? step.expandedReel : null}
            winningLines={isRevealed ? step.winningLines : []}
            spinning={phase === "spinning"}
            status={phase === "spinning" ? "BONUS REELS SPINNING" : phase === "landing" ? "REELS LANDING" : null}
            fastStop
          />
        ) : (
          <div
            className="slot-bonus-reel-ready"
            role="img"
            aria-label="Bonus reel ready. Its confirmed result will appear after the reels spin."
          >
            {Array.from({ length: 15 }, (_, cell) => <i key={cell} aria-hidden="true" />)}
            <span>BONUS SPINS PLAY HERE · NO EXTRA WAGER</span>
          </div>
        )}
      </div>

      <div className="slot-bonus-reel-status" role="status" aria-live="polite">
        {isRevealed ? (
          <>
            <span>SPIN {String(activeIndex + 1).padStart(2, "0")} PAYOUT</span>
            <strong>{step.payout} {token}</strong>
            {step.expandedReel !== null && <span>WILD REEL {step.expandedReel + 1}</span>}
            {step.winningLines.length > 0 && <span>LINES {formatPaylineLabels(step.winningLines)}</span>}
          </>
        ) : (
          <span>{hasStarted ? "The confirmed bonus result stays hidden until this reel lands." : "The bonus reel starts when it comes into view."}</span>
        )}
        {!hasStarted && (
          <button type="button" onClick={() => setHasStarted(true)}>
            Spin bonus reel
          </button>
        )}
        {isComplete && (
          <button type="button" onClick={replayBonusReels}>
            Replay bonus reels
          </button>
        )}
      </div>

      <div className="slot-bonus-reel-history" aria-label="Bonus spin results">
        {steps.map((bonusStep, index) => {
          const resultShown = index < activeIndex || (index === activeIndex && isRevealed);
          const isCurrent = index === activeIndex;
          return (
            <div
              key={`bonus-spin-${index}`}
              className={`slot-bonus-reel-history-step${isCurrent ? " is-current" : ""}${resultShown ? " is-complete" : ""}`}
            >
              <span>SPIN {String(index + 1).padStart(2, "0")}</span>
              <strong>{resultShown ? `${bonusStep.payout} ${token}` : isCurrent && hasStarted ? phaseLabel : "UP NEXT"}</strong>
            </div>
          );
        })}
      </div>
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
  const [phase, setPhase] = useState<BonusStepPhase>(() => (
    isVault ? "revealed" : index === 0 ? "spinning" : "queued"
  ));

  useEffect(() => {
    if (isVault) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setPhase("revealed");
      return;
    }

    const startDelay = index * BONUS_SPIN_SEQUENCE_GAP_MS;
    const timers: number[] = [];
    if (index > 0) {
      timers.push(window.setTimeout(() => setPhase("spinning"), startDelay));
    }
    timers.push(window.setTimeout(
      () => setPhase("landing"),
      startDelay + BONUS_REEL_SPIN_MS,
    ));
    timers.push(window.setTimeout(
      () => setPhase("revealed"),
      startDelay + BONUS_RESULT_REVEAL_MS,
    ));

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [index, isVault]);

  const showConfirmedOutcome = phase === "revealed";
  const showConfirmedGrid = phase === "landing" || showConfirmedOutcome;
  const phaseTitle = phase === "queued"
    ? "Bonus reel queued"
    : phase === "spinning"
      ? "Bonus reels spinning"
      : phase === "landing"
        ? "Confirmed reels landing"
        : "Bonus reel result";

  return (
    <article
      className={`slot-bonus-step ${isVault ? "slot-bonus-step--vault" : ""}`}
      data-bonus-phase={isVault ? "revealed" : phase}
    >
      <div className="slot-bonus-step-head">
        <span className="slot-step-number">{String(index + 1).padStart(2, "0")}</span>
        <div>
          <span className="slot-eyebrow">{isVault ? "VAULT REVEAL" : "FREE SPIN"}</span>
          <strong>{isVault ? "Treasure reward" : phaseTitle}</strong>
        </div>
        {!isVault && showConfirmedOutcome && <span className="slot-step-multiplier">×{step.multiplier}</span>}
      </div>
      {isVault ? (
        <div className="slot-vault-pick" role="img" aria-label={`Vault reward: ${tidalVaultPrizeLabel(step.prizeCode)}`}>
          <span className="slot-vault-pick-mark"><Waves size={18} aria-hidden="true" /></span>
          <span className="slot-vault-pick-copy">
            <span>PROTOCOL-RANDOM PRIZE</span>
            <strong>{tidalVaultPrizeLabel(step.prizeCode)}</strong>
          </span>
        </div>
      ) : phase === "queued" ? (
        <div
          className="slot-bonus-reel-queued"
          role="img"
          aria-label={`Free spin ${index + 1} queued. Its confirmed result is hidden until the reels spin.`}
        >
          {Array.from({ length: 15 }, (_, cell) => <i key={cell} aria-hidden="true" />)}
          <span>FREE SPIN {String(index + 1).padStart(2, "0")} · QUEUED</span>
        </div>
      ) : (
        <SymbolGrid
          values={showConfirmedGrid ? step.grid : []}
          gameId={gameId}
          label={`Free spin ${index + 1}${phase === "landing" ? ", reels landing" : ""}`}
          expandedReel={showConfirmedOutcome ? step.expandedReel : null}
          winningLines={showConfirmedOutcome ? step.winningLines : []}
          spinning={phase === "spinning"}
          status={phase === "spinning" ? "BONUS REELS SPINNING" : phase === "landing" ? "REELS LANDING" : null}
          fastStop
        />
      )}
      {isVault || showConfirmedOutcome ? (
        <div className="slot-step-data">
          <span>
            Step payout <b>{step.payout} {token}</b>
          </span>
          {!isVault && step.expandedReel !== null && (
            <span>
              Wild reel <b>{step.expandedReel + 1}</b>
            </span>
          )}
        </div>
      ) : (
        <div className="slot-step-data slot-step-data--pending">
          <span>{phase === "queued" ? "Result hidden until this spin" : phase === "spinning" ? "Bonus reels in motion" : "Stopping on confirmed grid"}</span>
        </div>
      )}
    </article>
  );
}

function VaultBonusReveal({
  steps,
  round,
  token,
  onClose,
}: {
  steps: SlotBonusStep[];
  round: string;
  token: SlotToken;
  onClose: () => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [phase, setPhase] = useState<"sealed" | "opening" | "opened">("sealed");
  const dialogRef = useRef<HTMLDivElement>(null);
  const activeStep = steps[activeIndex];
  const remaining = Math.max(0, steps.length - activeIndex - (phase === "opened" ? 1 : 0));

  useEffect(() => {
    if (phase !== "opening") return;
    const timer = window.setTimeout(() => setPhase("opened"), 1150);
    return () => window.clearTimeout(timer);
  }, [phase, activeIndex]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLButtonElement>("[data-vault-close]")?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;

    const buttons = Array.from(dialogRef.current.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
    if (!buttons.length) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (!dialogRef.current.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function advance() {
    if (activeIndex >= steps.length - 1) {
      onClose();
      return;
    }
    setActiveIndex((index) => index + 1);
    setPhase("sealed");
  }

  if (!activeStep) return null;

  const prizeLabel = tidalVaultPrizeLabel(activeStep.prizeCode);
  const isEmpty = activeStep.prizeCode !== null && activeStep.prizeCode < 2;
  const hasAward = Number(activeStep.payout) > 0;
  const buttonLabel = phase === "opened"
    ? activeIndex === steps.length - 1 ? "Finish bonus" : "Open next chest"
    : phase === "opening" ? "Opening chest…" : "Open chest";

  return (
    <div className="slot-bonus-reveal-backdrop">
      <div
        ref={dialogRef}
        className="slot-bonus-reveal slot-bonus-reveal--tidal-vault"
        role="dialog"
        aria-modal="true"
        aria-labelledby="slot-vault-reveal-title"
        onKeyDown={handleDialogKeyDown}
      >
        <header className="slot-vault-dialog-header">
          <div className="slot-vault-dialog-brand">
            <span className="slot-vault-dialog-mark"><Waves size={16} aria-hidden="true" /></span>
            <div>
              <span className="slot-bonus-reveal-kicker"><i /> ROUND {round} · CONFIRMED BONUS</span>
              <strong id="slot-vault-reveal-title">Tidal Vault</strong>
            </div>
          </div>
          <div className="slot-vault-dialog-progress" aria-live="polite">
            <span>CHEST {String(activeIndex + 1).padStart(2, "0")} / {String(steps.length).padStart(2, "0")}</span>
            <strong>{remaining} {remaining === 1 ? "BONUS" : "BONUSES"} LEFT</strong>
          </div>
          <button
            className="slot-vault-close"
            data-vault-close
            type="button"
            onClick={onClose}
            aria-label={`Close bonus reveal; ${remaining} bonuses left`}
          >
            Close now <span>· {remaining} left</span><X size={15} aria-hidden="true" />
          </button>
        </header>

        <div className={`slot-bonus-reveal-art slot-vault-scene is-${phase}`}>
          <img className="slot-vault-scene-art" src={tidalVaultWorld} alt="" aria-hidden="true" />
          <div className="slot-bonus-reveal-vignette" />
          <div className={`slot-vault-treasure-halo is-${phase}`} aria-hidden="true">
            <span className="slot-vault-halo-core" />
          </div>
          <div className={`slot-vault-chest is-${phase}`} aria-hidden="true">
            <span className="slot-vault-chest-floor" />
            <span className="slot-vault-chest-glow" />
            <img className="slot-vault-chest-body" src={tidalVaultChestBase} alt="" draggable={false} />
            <span className="slot-vault-chest-cavity" />
            <span className="slot-vault-chest-lid">
              <img className="slot-vault-chest-lid-art" src={tidalVaultChestLid} alt="" draggable={false} />
            </span>
            <span className="slot-vault-chest-lock"><LockKeyhole size={18} /></span>
            {phase === "opened" && (
              <span className="slot-vault-chest-sparkle"><Sparkles size={22} /></span>
            )}
          </div>
          <div className="slot-vault-scene-copy" aria-live="polite">
            {phase === "opened" ? (
              <>
                <span className="slot-bonus-reveal-kicker"><i /> CONFIRMED ON-CHAIN · CHEST {activeIndex + 1}</span>
                <h2>{isEmpty ? "EMPTY CHEST" : prizeLabel}</h2>
                <p>{isEmpty ? "No treasure in this chest. The next confirmed pick is waiting." : "The sealed chest is open. This is the prize confirmed in your round."}</p>
                  <div
                    role="group"
                  className={`slot-vault-award ${hasAward ? "is-winning" : "is-empty"}`}
                  aria-label={`Confirmed payout: ${activeStep.payout} ${token}`}
                >
                  <span className="slot-vault-award-label">{hasAward ? "TREASURE WON" : "NO PAYOUT"}</span>
                  <span className="slot-vault-award-amount">
                    <strong>{activeStep.payout}</strong>
                    <span>{token}</span>
                  </span>
                </div>
              </>
            ) : (
              <>
                <span className="slot-bonus-reveal-kicker"><i /> TREASURE PICK · {activeIndex + 1} OF {steps.length}</span>
                <h2>{phase === "opening" ? "UNLOCKING THE VAULT" : "A CHEST IS WAITING"}</h2>
                <p>{phase === "opening" ? "Your confirmed prize is being revealed…" : "Open the next sealed chest to reveal its confirmed prize."}</p>
              </>
            )}
          </div>
        </div>

        <footer className="slot-vault-dialog-footer">
          <span>
            {phase === "opened"
              ? "Prize and payout match the confirmed Sui event."
              : `${remaining} ${remaining === 1 ? "bonus pick" : "bonus picks"} remain in this round.`}
          </span>
          <button
            className="slot-vault-action"
            type="button"
            onClick={() => phase === "opened" ? advance() : setPhase("opening")}
            disabled={phase === "opening"}
          >
            {buttonLabel}
            {phase === "opened" ? <ArrowUpRight size={15} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
          </button>
        </footer>
      </div>
    </div>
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
  wageringEnabled,
  wageringLockReason,
  housePaused,
  maximumStake,
  liveMaximumStake,
  jasonLiveCapExceeded,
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
  const selectedGame = GAMES.find((game) => game.id === gameId) ?? GAMES[0];
  const GameIcon = selectedGame.icon;
  const wrongNetwork = networkReady === false;
  const locked = !enabled || !wageringEnabled || housePaused || !walletAddress || wrongNetwork || isBusy || Boolean(actionLockReason);
  const lockReason = !enabled
    ? "Slots are not configured"
    : !wageringEnabled
      ? wageringLockReason
    : housePaused
      ? "House is paused"
      : !walletAddress
        ? "Connect a wallet in the casino shell"
        : wrongNetwork
          ? `Switch to ${requiredNetwork || "the required network"}`
        : actionLockReason;
  const pendingMatchesGame = pendingRound?.gameId === gameId;
  const resultMatchesGame = lastResult?.gameId === gameId && !pendingMatchesGame;
  const resultToken = lastResult?.token ?? token;
  const claimToken = claim?.token ?? token;
  const reelsMoving = isReelSpinning && !resultMatchesGame;
  const slotMachineSceneRef = useRef<HTMLDivElement>(null);
  const [revealState, setRevealState] = useState<{ digest: string; reels: number[] }>({
    digest: "",
    reels: [],
  });
  const revealedReels = revealState.digest === lastResult?.digest
    ? revealState.reels
    : [];
  const allConfirmedReelsRevealed = revealedReels.length === 5;
  const vaultBonusSteps = resultMatchesGame && gameId === "tidal-vault" && lastResult?.bonusTriggered
    ? lastResult.bonusSteps.filter((step) => step.kind === "vault-pick")
    : [];
  const [dismissedVaultDigest, setDismissedVaultDigest] = useState<string | null>(null);
  const revealConfirmedReel = (reel: number) => {
    const digest = lastResult?.digest;
    if (!digest || reel < 0 || reel > 4) return;
    setRevealState((current) => {
      const currentReels = current.digest === digest ? current.reels : [];
      if (currentReels.includes(reel)) return current;
      return { digest, reels: [...currentReels, reel] };
    });
  };
  const revealAllConfirmedReels = () => {
    if (!lastResult) return;
    setRevealState({ digest: lastResult.digest, reels: [0, 1, 2, 3, 4] });
  };
  useEffect(() => {
    if (!reelsMoving || !window.matchMedia("(max-width: 760px)").matches) return;

    const frame = window.requestAnimationFrame(() => {
      slotMachineSceneRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [reelsMoving]);
  const showVaultReveal = Boolean(
    vaultBonusSteps.length > 0
    && lastResult?.digest
    && dismissedVaultDigest !== lastResult.digest
    && allConfirmedReelsRevealed
  );
  const reelStatus = pendingMatchesGame
    ? isReelSpinning
      ? "REVEAL IN PROGRESS · NO RESULT SHOWN"
      : pendingRound?.revealAvailable
        ? wageringEnabled ? "RESULT LOCKED · RETRY REVEAL" : "RESULT LOCKED · REVEAL PAUSED"
        : "RESULT LOCKED · EXPIRED"
    : "CONFIRMING ON SUI · NO RESULT SHOWN";
  const actionBusy = walletActionBusy || isBusy;
  const canClaim = Boolean(claim && enabled && walletAddress && !wrongNetwork && !claimBusy && !actionBusy);
  const style = { "--slot-accent": selectedGame.accent } as CSSProperties;

  return (
    <main className={`slot-arcade slot-world-${gameId}`} style={style} data-game={gameId}>
      <header className="slot-topbar">
        <div className="slot-brand">
          <Link href="/casino" className="slot-casino-link" aria-label="Back to casino">← CASINO</Link>
          <span className="slot-brand-mark" aria-hidden="true">
            <img src={`${import.meta.env.BASE_URL}suibets-royale-logo.png`} alt="" draggable="false" />
          </span>
          <div>
            <strong>SUIBETS ROYALE</strong>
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
            <span className="slot-kicker"><span /> SUIBETS ROYALE · SUI-SETTLED PLAY</span>
            <h1>{selectedGame.title}<br /><em>{selectedGame.tagline}</em></h1>
            <p>Five original reel worlds. Every displayed result comes from a confirmed chain event.</p>
          </div>
          <div className="slot-intro-stamp" aria-label="Every result is on-chain verified">
            <span>SUIBETS ROYALE / SUI</span>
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
              <div className={`slot-feature-tag${reelsMoving ? " is-spinning" : ""}`}>
                <GameIcon size={15} />
                <span className="slot-feature-copy">{selectedGame.feature}</span>
                {reelsMoving && <span className="slot-spin-label">Reels spinning</span>}
              </div>
            </div>

            <div className="slot-machine-scene" ref={slotMachineSceneRef}>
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
                <span>SUIBETS ROYALE / 5 × 3</span>
                <span>
                  <i /> {reelsMoving || pendingMatchesGame
                    ? reelStatus
                    : resultMatchesGame
                      ? "RESULT CONFIRMED"
                      : !enabled ? "CONFIGURATION REQUIRED"
                        : wageringEnabled ? "DEPLOYMENT READY" : "BROWSER WAGERING PAUSED"}
                </span>
              </div>
              <div className="slot-machine-bezel">
                <div className="slot-machine-brandline">
                  <span>SBR</span>
                  <span className="slot-bezel-center">SUI • VERIFIED PLAY</span>
                  <span>VOL. 01</span>
                </div>
                {reelsMoving ? (
                  <SymbolGrid
                    values={[]}
                    gameId={gameId}
                    label="Slot reels spinning"
                    spinning
                    status={reelStatus}
                  />
                ) : resultMatchesGame ? (
                  <SymbolGrid
                    values={lastResult.grid}
                    gameId={gameId}
                    label="Confirmed base-game result"
                    winningLines={lastResult.winningLines}
                    interactiveReveal
                    revealedReels={revealedReels}
                  />
                ) : (
                  <div className="slot-idle-grid">
                    <span className="slot-idle-label">
                      {pendingMatchesGame ? "RESULT LOCKED / AWAITING REVEAL" : "REEL ARRAY / AWAITING CONFIRMED RESULT"}
                    </span>
                    <div className="slot-idle-cells" aria-hidden="true">
                      {Array.from({ length: 15 }, (_, i) => (
                        <span key={i}>
                          <i
                            className="slot-idle-symbol-art"
                            style={{
                              backgroundImage: `url("${SYMBOL_ART[gameId]}")`,
                              backgroundPosition: symbolBackgroundPosition((i % 4) + (i % 8 >= 4 ? 4 : 0)),
                            }}
                          />
                        </span>
                      ))}
                    </div>
                    <span className="slot-idle-bottom">
                      {pendingMatchesGame ? "NO OUTCOME SHOWN UNTIL REVEAL CONFIRMS" : "SYMBOLS APPEAR AFTER ON-CHAIN CONFIRMATION"}
                    </span>
                  </div>
                )}
                <div className="slot-machine-foot">
                  <span>REEL 01—05</span>
                  <span>
                    {resultMatchesGame && allConfirmedReelsRevealed && lastResult?.winningLines.length
                      ? `WINNING LINES ${formatPaylineLabels(lastResult.winningLines)}`
                      : selectedGame.feature.toUpperCase()}
                  </span>
                  <span>ROW 01—03</span>
                </div>
              </div>
              <div className="slot-cabinet-plinth"><span>SUIBETS ROYALE</span><b>FORTUNE FAVOURS THE VERIFIED</b><span>№ 01</span></div>
              <div className="slot-scene-reflection" />
              {!enabled && (
                <div className="slot-config-overlay">
                  <span className="slot-lock-mark"><LockKeyhole size={18} /></span>
                  <strong>STANDBY</strong>
                  <span>Deployment not configured</span>
                </div>
              )}
            </div>

            {resultMatchesGame && lastResult && !allConfirmedReelsRevealed && (
              <section className="slot-reel-reveal-control" aria-label="Choose the slot reel reveal order">
                <div className="slot-reel-reveal-copy">
                  <span className="slot-eyebrow">RESULT CONFIRMED / YOUR REVEAL</span>
                  <strong>Choose which reel to uncover next.</strong>
                  <p>The result and payout are already fixed on Sui. Your reveal order only changes the presentation.</p>
                </div>
                <div className="slot-reel-reveal-buttons">
                  {Array.from({ length: 5 }, (_, reel) => {
                    const revealed = revealedReels.includes(reel);
                    return (
                      <button
                        key={reel}
                        className={`slot-reel-reveal-choice${revealed ? " is-revealed" : ""}`}
                        type="button"
                        aria-pressed={revealed}
                        disabled={revealed}
                        onClick={() => revealConfirmedReel(reel)}
                      >
                        {revealed ? `Reel ${reel + 1} revealed` : `Reveal reel ${reel + 1}`}
                      </button>
                    );
                  })}
                  <button
                    className="slot-reel-reveal-all"
                    type="button"
                    onClick={revealAllConfirmedReels}
                  >
                    Reveal remaining reels
                  </button>
                </div>
                <span className="slot-reel-reveal-progress" role="status" aria-live="polite">
                  {revealedReels.length} of 5 reels revealed
                </span>
              </section>
            )}

            {!enabled && (
              <div className="slot-config-note" role="status">
                <LockKeyhole size={17} />
                <p>
                  <strong>Standalone slots package required.</strong> Configure the current package
                  and its SUI and JASON (SUIPUMP) houses before play is enabled.
                </p>
              </div>
            )}
            {enabled && !wageringEnabled && (
              <div className="slot-paused-note" role="status">
                <LockKeyhole size={16} /> Browser spins and random-result approvals are paused. Existing payout claims and expired-round recovery remain available.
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
                  <p>The stake is committed. Browser reveals are paused until the package and wallet-preview flow are verified; these placeholders are not reel outcomes.</p>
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
                    <button type="button" className="slot-reveal-button" onClick={onRevealRound} disabled={!enabled || !wageringEnabled || !walletAddress || wrongNetwork || actionBusy || !pendingRound.revealAvailable}>
                      {wageringEnabled ? "Reveal committed round" : "Reveal paused"} <ArrowUpRight size={15} />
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

            {resultMatchesGame && lastResult && allConfirmedReelsRevealed && (
              <>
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
                  {lastResult.basePayout !== undefined && <Meta label="Base payout">{lastResult.basePayout} {resultToken}</Meta>}
                  <Meta label="Gross payout">
                    {lastResult.totalPayout ?? lastResult.payout} {resultToken}
                  </Meta>
                  <Meta label="Contract fee">{lastResult.fee} {resultToken}</Meta>
                  {lastResult.bonusTriggered && lastResult.bonusPayout !== undefined && <Meta label="Bonus payout">{lastResult.bonusPayout} {resultToken}</Meta>}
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
                  <details className="slot-bonus" open key={lastResult.digest}>
                    <summary className="slot-bonus-heading">
                      <div>
                        <span className="slot-eyebrow">BONUS SEQUENCE · CONFIRMED ON-CHAIN</span>
                        <h4>{gameId === "tidal-vault" ? "Vault picks after the main reels" : "Free spins after the main reels"}</h4>
                      </div>
                      <span>{String(lastResult.bonusSteps.length).padStart(2, "0")} {gameId === "tidal-vault" ? "PICKS" : "FREE SPINS"}</span>
                    </summary>
                    <p className="slot-bonus-explanation">
                      The contract already confirmed these outcomes. The separate bonus reel replays each free spin in order; no extra wallet transaction is sent.
                    </p>
                    {lastResult.bonusSteps.length > 0 ? (
                      gameId === "tidal-vault" ? (
                        <div className="slot-bonus-list">
                          {lastResult.bonusSteps
                            .filter((step) => step.kind === "vault-pick")
                            .map((step, index) => (
                              <BonusStepCard key={`${index}-${step.kind}`} step={step} index={index} gameId={gameId} token={resultToken} />
                            ))}
                        </div>
                      ) : (
                        <BonusFreeSpinReel
                          steps={lastResult.bonusSteps.filter((step) => step.kind === "free-spin")}
                          gameId={gameId}
                          token={resultToken}
                        />
                      )
                    ) : (
                      <p className="slot-no-bonus-data">Bonus was triggered; no bonus-step events were included in this result.</p>
                    )}
                  </details>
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
                    <strong>{balance === null ? "—" : balance} <small>{displayTokenSymbol(token)}</small></strong>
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
                    {displayTokenSymbol(asset)}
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
                    aria-label={`Stake amount in ${displayTokenSymbol(token)}`}
                    disabled={!enabled || !wageringEnabled || housePaused || wrongNetwork || actionBusy}
                  />
                  <span>{displayTokenSymbol(token)}</span>
                </div>
              </label>
              <p className="slot-stake-limit" data-testid="slot-stake-limit">
                MAX BET / {maximumStake ?? "—"} {displayTokenSymbol(token)} PER SPIN
                {token === "JASON" && liveMaximumStake && (
                  <small>LIVE HOUSE LIMIT / {liveMaximumStake} SBR</small>
                )}
              </p>
              {token === "JASON" && jasonLiveCapExceeded && (
                <p className="slot-limit-warning" role="alert" data-testid="slot-live-cap-warning">
                  SBR spins are locked because the live house maximum exceeds the shared ceiling of 2,500 SBR. The live configured maximum may be lower; an admin must lower the on-chain limit before play.
                </p>
              )}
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

            <details className="slot-win-guide" open>
              <summary className="slot-win-guide-summary">
                <span><span className="slot-eyebrow">CONTRACT PAYTABLE</span><strong>How to win</strong></span>
                <span className="slot-win-guide-badge">10 PAYLINES</span>
              </summary>
              <div className="slot-win-guide-body">
                <p className="slot-win-guide-intro">
                  Match the same regular symbol (WILD can substitute) across 3 or more consecutive reels, starting from the left, along one payline.
                </p>
                <span className="slot-win-guide-rate-note">PER WINNING LINE · MULTIPLE OF WAGER</span>
                <div className="slot-win-guide-payments" aria-label="Payout per winning line">
                  <span><b>3 symbols</b><strong>0.18×</strong></span>
                  <span><b>4 symbols</b><strong>0.60×</strong></span>
                  <span><b>5 symbols</b><strong>3.00×</strong></span>
                </div>
                <div className="slot-win-guide-lines" aria-label="The ten contract paylines">
                  {PAYLINE_ROWS.map((rows, index) => {
                    const points = rows.map((row, reel) => `${6 + reel * 22},${6 + row * 16}`).join(" ");
                    const rowNames = rows.map((row) => ["top", "middle", "bottom"][row]).join(", ");
                    return (
                      <div className="slot-win-guide-line" key={index}>
                        <span>{String(index + 1).padStart(2, "0")}</span>
                        <svg viewBox="0 0 100 44" role="img" aria-label={`Payline ${index + 1}: ${rowNames} rows across the five reels`}>
                          {Array.from({ length: 3 }, (_, row) =>
                            Array.from({ length: 5 }, (_, reel) => (
                              <circle
                                key={`${row}-${reel}`}
                                className="slot-win-guide-dot"
                                cx={6 + reel * 22}
                                cy={6 + row * 16}
                                r="2"
                              />
                            )),
                          )}
                          <polyline points={points} />
                          {rows.map((row, reel) => (
                            <circle
                              key={`active-${reel}`}
                              className="slot-win-guide-active-dot"
                              cx={6 + reel * 22}
                              cy={6 + row * 16}
                              r="2.6"
                            />
                          ))}
                        </svg>
                      </div>
                    );
                  })}
                </div>
                <div className="slot-win-guide-bonus">
                  <strong>SCATTER BONUS</strong>
                  <p>3 or more SCATTER symbols anywhere in the 5×3 grid trigger this game’s bonus. SCATTER does not count as a line match.</p>
                </div>
                <div className="slot-win-guide-game-bonus">
                  <span>{selectedGame.title} bonus</span>
                  <p>{SLOT_GAME_BONUS_RULES[gameId]}</p>
                </div>
                <p className="slot-win-guide-footnote">
                  Line awards add together; gross payout is capped at 25× the wager. A separate 2.5% fee applies to the wager. Free-spin virtual stakes do not add a charge.
                </p>
              </div>
            </details>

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

        {showVaultReveal && lastResult && (
          <VaultBonusReveal
            key={lastResult.digest}
            steps={vaultBonusSteps}
            round={lastResult.round}
            token={resultToken}
            onClose={() => setDismissedVaultDigest(lastResult.digest)}
          />
        )}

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