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
import type { CSSProperties, ReactNode } from "react";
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
  payout: string;
  won: boolean;
  grid: number[];
  winningLines: number[];
  bonusTriggered: boolean;
  bonusSteps: SlotBonusStep[];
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
  busyLabel: string | null;
  statusMessage: string | null;
  errorMessage: string | null;
  lastResult: SlotLastResult | null;
  claim: { id: string; amount: string } | null;
  claimBusy: boolean;
  onSelectGame: (gameId: SlotGameId) => void;
  onSelectToken: (token: SlotToken) => void;
  onStakeChange: (value: string) => void;
  onSpin: () => void;
  onClaim: () => void;
  onClearResult: () => void;
};

const GAMES: Array<{
  id: SlotGameId;
  title: string;
  subtitle: string;
  feature: string;
  icon: typeof Flame;
  accent: string;
}> = [
  {
    id: "afterburn",
    title: "Neon Afterburn",
    subtitle: "01 / IGNITION",
    feature: "Expanding-wild free spins",
    icon: Flame,
    accent: "#ff5b8d",
  },
  {
    id: "tidal-vault",
    title: "Tidal Vault",
    subtitle: "02 / DEEP CURRENT",
    feature: "Three treasure-vault picks",
    icon: Waves,
    accent: "#63d9dc",
  },
  {
    id: "sunforge",
    title: "Sunforge Reels",
    subtitle: "03 / SOLAR FLARE",
    feature: "Expanded-reel bonus spins",
    icon: Sun,
    accent: "#ffc66b",
  },
  {
    id: "chronodrift",
    title: "Chronodrift",
    subtitle: "04 / TIME SLIP",
    feature: "Three multiplier-step free spins",
    icon: Orbit,
    accent: "#a99aff",
  },
  {
    id: "jadefire-fortune",
    title: "Jadefire Fortune",
    subtitle: "05 / GREEN EMBER",
    feature: "Free-spin chain with retriggers",
    icon: Sparkles,
    accent: "#b5db79",
  },
];

function formatAddress(address: string | null) {
  if (!address) return null;
  if (address.length <= 14) return address;
  return `${address.slice(0, 7)}…${address.slice(-5)}`;
}

function SymbolGrid({
  values,
  gameId,
  label,
}: {
  values: number[];
  gameId: SlotGameId;
  label: string;
}) {
  const safeValues = Array.from({ length: 15 }, (_, i) => values[i]);
  return (
    <div
      className={`slot-reel-grid slot-reel-grid--${gameId}`}
      role="img"
      aria-label={`${label}, 5 reels by 3 rows`}
    >
      {safeValues.map((value, index) => (
        <div
          className={`slot-symbol ${value === undefined ? "slot-symbol--empty" : ""}`}
          key={`${index}-${value ?? "blank"}`}
        >
          <span className="slot-symbol-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="slot-symbol-code">
            {value === undefined ? "—" : String(value)}
          </span>
        </div>
      ))}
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
    <article className="slot-bonus-step">
      <div className="slot-bonus-step-head">
        <span className="slot-step-number">{String(index + 1).padStart(2, "0")}</span>
        <div>
          <span className="slot-eyebrow">{isVault ? "VAULT PICK" : "FREE SPIN"}</span>
          <strong>{isVault ? "Treasure reveal" : "Bonus reel result"}</strong>
        </div>
        <span className="slot-step-multiplier">×{step.multiplier}</span>
      </div>
      <SymbolGrid
        values={step.grid}
        gameId={gameId}
        label={`${isVault ? "Vault pick" : "Free spin"} ${index + 1}`}
      />
      <div className="slot-step-data">
        <span>
          Step payout <b>{step.payout} {token}</b>
        </span>
        {step.expandedReel !== null && (
          <span>
            Expanded reel <b>{step.expandedReel}</b>
          </span>
        )}
        {step.prizeCode !== null && (
          <span>
            Prize code <b>{step.prizeCode}</b>
          </span>
        )}
      </div>
    </article>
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
  busyLabel,
  statusMessage,
  errorMessage,
  lastResult,
  claim,
  claimBusy,
  onSelectGame,
  onSelectToken,
  onStakeChange,
  onSpin,
  onClaim,
  onClearResult,
}: SlotArcadeViewProps) {
  const selectedGame = GAMES.find((game) => game.id === gameId) ?? GAMES[0];
  const GameIcon = selectedGame.icon;
  const locked = !enabled || housePaused || !walletAddress || isBusy;
  const lockReason = !enabled
    ? "Slots are not configured"
    : housePaused
      ? "House is paused"
      : !walletAddress
        ? "Connect a wallet in the casino shell"
        : null;
  const resultMatchesGame = lastResult?.gameId === gameId;
  const canClaim = Boolean(claim && enabled && !housePaused && walletAddress && !claimBusy);
  const style = { "--slot-accent": selectedGame.accent } as CSSProperties;

  return (
    <main className="slot-arcade" style={style}>
      <header className="slot-topbar">
        <div className="slot-brand">
          <span className="slot-brand-mark" aria-hidden="true">J</span>
          <div>
            <strong>JASON</strong>
            <span>SUI ARCADE / SLOTS</span>
          </div>
        </div>
        <div className="slot-topbar-right">
          <span className={`slot-network ${network ? "" : "is-unset"}`}>
            <i />
            {network || "NETWORK UNSET"}
          </span>
          <div className="slot-wallet-state">
            <span className="slot-wallet-icon"><ShieldCheck size={15} /></span>
            <div>
              <span>{walletAddress ? "WALLET READY" : "WALLET REQUIRED"}</span>
              <strong>{formatAddress(walletAddress) ?? "Connect in casino shell"}</strong>
            </div>
          </div>
        </div>
      </header>

      <div className="slot-content">
        <section className="slot-intro">
          <div>
            <span className="slot-kicker"><span /> FIVE NEW WORLDS · ONE VERIFIED SPIN</span>
            <h1>Spin into<br /><em>the unknown.</em></h1>
            <p>Five original reels. Every outcome confirmed on Sui.</p>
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
                  disabled={isBusy}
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
              <div className="slot-scene-orbit slot-scene-orbit-a" />
              <div className="slot-scene-orbit slot-scene-orbit-b" />
              <div className="slot-scene-topline">
                <span>JASON ORIGINAL / 5 × 3</span>
                <span><i /> {enabled ? "DEPLOYMENT READY" : "CONFIGURATION REQUIRED"}</span>
              </div>
              <div className="slot-machine-bezel">
                <div className="slot-machine-brandline">
                  <span>JASON</span>
                  <span className="slot-bezel-center">SUI • VERIFIED PLAY</span>
                  <span>VOL. 01</span>
                </div>
                {resultMatchesGame ? (
                  <SymbolGrid
                    values={lastResult.grid}
                    gameId={gameId}
                    label="Confirmed base-game result"
                  />
                ) : (
                  <div className="slot-idle-grid">
                    <span className="slot-idle-label">REEL ARRAY / AWAITING CONFIRMED RESULT</span>
                    <div className="slot-idle-cells" aria-hidden="true">
                      {Array.from({ length: 15 }, (_, i) => (
                        <span key={i}><i /><i /><i /></span>
                      ))}
                    </div>
                    <span className="slot-idle-bottom">SYMBOLS APPEAR AFTER ON-CHAIN CONFIRMATION</span>
                  </div>
                )}
                <div className="slot-machine-foot">
                  <span>REEL 01—05</span>
                  <span>SYMBOL CODES ARE EVENT DATA</span>
                  <span>ROW 01—03</span>
                </div>
              </div>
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
                <Clock3 size={16} /> The house is paused. Spins and claims are temporarily locked.
              </div>
            )}
            {statusMessage && <div className="slot-feedback slot-feedback--status" role="status">{statusMessage}</div>}
            {errorMessage && <div className="slot-feedback slot-feedback--error" role="alert">{errorMessage}</div>}

            {resultMatchesGame && lastResult && (
              <section className="slot-result" aria-labelledby="slot-result-title">
                <div className="slot-result-heading">
                  <span className={`slot-result-check ${lastResult.won ? "is-win" : ""}`}>
                    {lastResult.won ? <Sparkles size={16} /> : <Check size={16} />}
                  </span>
                  <div>
                    <span className="slot-eyebrow">CONFIRMED ON SUI · BASE GAME</span>
                    <h3 id="slot-result-title">{lastResult.won ? "Payout confirmed" : "Round settled"}</h3>
                  </div>
                  <button className="slot-text-button" type="button" onClick={onClearResult}>
                    Clear result
                  </button>
                </div>
                <div className="slot-result-digest">
                  <span>TRANSACTION DIGEST</span>
                  <code>{lastResult.digest}</code>
                </div>
                <div className="slot-result-values">
                  <Meta label="Round">{lastResult.round}</Meta>
                  <Meta label="Base stake">{lastResult.stake} {token}</Meta>
                  <Meta label="Base payout">{lastResult.payout} {token}</Meta>
                  <Meta label="Winning lines">
                    {lastResult.winningLines.length ? lastResult.winningLines.join(", ") : "None"}
                  </Meta>
                </div>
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
                          <BonusStepCard key={`${index}-${step.kind}`} step={step} index={index} gameId={gameId} token={token} />
                        ))}
                      </div>
                    ) : (
                      <p className="slot-no-bonus-data">Bonus was triggered; no bonus-step events were included in this result.</p>
                    )}
                  </div>
                )}
              </section>
            )}
            {lastResult && !resultMatchesGame && (
              <div className="slot-other-result" role="status">
                A confirmed result is available for {GAMES.find((game) => game.id === lastResult.gameId)?.title ?? "another game"}.
                Select that game to view its event details.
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
              <fieldset className="slot-token-picker" disabled={isBusy}>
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
                    disabled={!enabled || housePaused || isBusy}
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
              {isBusy && busyLabel && <p className="slot-busy-label"><span />{busyLabel}</p>}
            </section>

            {claim && (
              <section className="slot-claim-panel" aria-labelledby="slot-claim-title">
                <div className="slot-claim-icon"><Sparkles size={17} /></div>
                <div className="slot-claim-copy">
                  <span className="slot-eyebrow">READY TO COLLECT</span>
                  <h3 id="slot-claim-title">Confirmed payout</h3>
                  <strong>{claim.amount} {token}</strong>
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