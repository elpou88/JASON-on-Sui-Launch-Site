import { useId, type CSSProperties } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  LockKeyhole,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import './JasonCrewMintPage.css';

export type JasonCrewMintPageProps = {
  status: 'unconfigured' | 'wrong-network' | 'ready' | 'connecting' | 'minting' | 'success' | 'error';
  walletAddress: string | null;
  quantity: number;
  onQuantityChange(quantity: number): void;
  onConnectWallet(): void;
  onMint(): void;
  mintPrice: string;
  supplyRemaining: number;
  preview: {
    name: string;
    serial: number;
    image: string;
    rarity: string;
    archetype: string;
    power: number;
    speed: number;
    stamina: number;
  };
  roster: Array<{ name: string; archetype: string; image: string; accent: string }>;
  networkName: string;
  message?: string;
  transactionDigest?: string;
};

const statusCopy = {
  unconfigured: 'Awaiting launch configuration',
  'wrong-network': 'Switch wallet network',
  ready: 'Mint station ready',
  connecting: 'Connecting wallet',
  minting: 'Mint in progress',
  success: 'Crew member secured',
  error: 'Action needs attention',
} as const;

function shortAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function JasonCrewMintPage({
  status,
  walletAddress,
  quantity,
  onQuantityChange,
  onConnectWallet,
  onMint,
  mintPrice,
  supplyRemaining,
  preview,
  roster,
  networkName,
  message,
  transactionDigest,
}: JasonCrewMintPageProps) {
  const titleId = useId();
  const locked = status === 'unconfigured';
  const busy = status === 'connecting' || status === 'minting';
  const canMint = status === 'ready' && Boolean(walletAddress);
  const quantityValue = Number.isFinite(quantity) ? Math.max(1, Math.floor(quantity)) : 1;
  const supplyKnown = !locked && Number.isFinite(supplyRemaining) && supplyRemaining >= 0;
  const priceKnown = !locked && mintPrice.trim().length > 0;
  const actionLabel = locked
    ? 'Mint unavailable'
    : status === 'wrong-network'
      ? `Switch to ${networkName}`
    : status === 'connecting'
      ? 'Connecting wallet'
      : status === 'minting'
        ? 'Confirming on Sui'
        : status === 'success'
          ? 'Crew member secured'
          : walletAddress
            ? 'Mint crew'
            : 'Connect wallet';

  const adjustQuantity = (next: number) => {
    const limit = supplyKnown ? Math.max(1, supplyRemaining) : Number.MAX_SAFE_INTEGER;
    onQuantityChange(Math.max(1, Math.min(limit, Math.floor(next))));
  };

  const performAction = () => {
    if (locked || busy || status === 'success') return;
    if (status === 'wrong-network') {
      onConnectWallet();
      return;
    }
    if (walletAddress) onMint();
    else onConnectWallet();
  };

  return (
    <main className="jason-crew-mint" aria-labelledby={titleId}>
      <div className="jason-crew-mint__gridwash" aria-hidden="true" />
      <header className="jason-crew-mint__topbar">
          <a className="jason-crew-mint__brand" href={import.meta.env.BASE_URL} aria-label="JASON on Sui home">
          <span className="jason-crew-mint__brand-mark">J</span>
          <span className="jason-crew-mint__brand-word">JASON <i>ON SUI</i></span>
        </a>
        <div className="jason-crew-mint__topbar-right">
          <span className="jason-crew-mint__network"><span /> SUI NETWORK</span>
          {walletAddress && (
            <span className="jason-crew-mint__wallet" title={walletAddress}>
              <span className="jason-crew-mint__wallet-dot" />
              {shortAddress(walletAddress)}
            </span>
          )}
        </div>
      </header>

      <section className="jason-crew-mint__hero">
        <div className="jason-crew-mint__intro">
          <p className="jason-crew-mint__eyebrow"><span>COLLECTION / 001</span><span>VICE CITY AFTER DARK</span></p>
          <h1 id={titleId}>JASON’S<br /><em>CREW</em></h1>
          <div className="jason-crew-mint__intro-rule"><span /> THE NIGHT IS YOURS TO BUILD</div>
          <p className="jason-crew-mint__lede">
            Ten street-racer identities. One 1,000-piece crew built for the JASON universe.
            Meet your first rider before the starting lights come on.
          </p>
          <div className="jason-crew-mint__facts" aria-label="Collection overview">
            <div><span>COLLECTION</span><strong>JASON’S CREW</strong></div>
            <div><span>EDITION</span><strong>1,000 ITEMS</strong></div>
            <div><span>BUILT FOR</span><strong>RPG / P2E</strong></div>
          </div>
          <a className="jason-crew-mint__scroll" href="#jason-crew-mint-station">
            EXPLORE THE DROP <ArrowDownRight size={15} aria-hidden="true" />
          </a>
        </div>

        <div className="jason-crew-mint__stage">
          <div className="jason-crew-mint__stage-meta">
            <span><i /> CHARACTER PREVIEW</span>
              <span>JC / {String(preview.serial).padStart(4, '0')}</span>
          </div>
          <div className="jason-crew-mint__art-frame">
            <div className="jason-crew-mint__art-lines" aria-hidden="true" />
            <div className="jason-crew-mint__art-glow" aria-hidden="true" />
            {preview.image ? (
              <img className="jason-crew-mint__art" src={preview.image} alt={`${preview.name} character preview`} />
            ) : (
              <div className="jason-crew-mint__art-empty" aria-label="Character artwork unavailable">
                <span>ARTWORK<br />PENDING</span>
              </div>
            )}
            <span className="jason-crew-mint__art-index">FIG. {String(preview.serial).padStart(4, '0')}</span>
            <span className="jason-crew-mint__art-tag">{preview.rarity}</span>
          </div>
          <div className="jason-crew-mint__character">
            <div>
              <span className="jason-crew-mint__micro-label">CREW FILE / {preview.archetype}</span>
              <h2>{preview.name}</h2>
            </div>
              <span className="jason-crew-mint__character-serial">#{String(preview.serial).padStart(4, '0')}</span>
          </div>
          <div className="jason-crew-mint__stats" aria-label="Character attributes">
            {[
              ['POWER', preview.power],
              ['SPEED', preview.speed],
              ['STAMINA', preview.stamina],
            ].map(([label, value]) => (
              <div className="jason-crew-mint__stat" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
                <div className="jason-crew-mint__stat-track"><i style={{ transform: `scaleX(${Math.max(0, Math.min(100, Number(value))) / 100})` }} /></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="jason-crew-mint__launch" id="jason-crew-mint-station" aria-labelledby="jason-crew-mint-launch-title">
        <div className="jason-crew-mint__launch-heading">
          <div>
            <p className="jason-crew-mint__eyebrow"><span>THE MINT STATION</span><span>01—03</span></p>
            <h2 id="jason-crew-mint-launch-title">MAKE YOUR<br /><em>ENTRANCE.</em></h2>
          </div>
          <p>When the launch is configured, this is where your crew begins. Until then, the station stays locked.</p>
        </div>

        <div className={`jason-crew-mint__station ${locked ? 'is-locked' : ''}`}>
          <div className="jason-crew-mint__station-top">
            <span className="jason-crew-mint__station-mark"><LockKeyhole size={16} aria-hidden="true" /> MINT ACCESS</span>
            <span className={`jason-crew-mint__state jason-crew-mint__state--${status}`} aria-live="polite">
              <i /> {statusCopy[status]}
            </span>
          </div>
          {locked && (
            <div className="jason-crew-mint__lock-note" role="status">
              <ShieldCheck size={18} aria-hidden="true" />
              <p><strong>Mint not live.</strong><span>{message || 'The Sui package and collection have not been configured. No mint or wallet approval is available.'}</span></p>
            </div>
          )}
          <div className="jason-crew-mint__station-content">
            <div className="jason-crew-mint__price">
              <span>PRICE / EACH</span>
              <strong>{priceKnown ? mintPrice : '—'}</strong>
              {!priceKnown && <small>{locked ? 'ANNOUNCED BEFORE LAUNCH' : 'PRICE NOT SET'}</small>}
            </div>
            <div className="jason-crew-mint__supply">
              <span>REMAINING</span>
              <strong>{supplyKnown ? supplyRemaining.toLocaleString() : '—'}</strong>
              <small>{supplyKnown ? 'CREW FILES' : locked ? 'AWAITING CONFIGURATION' : 'NOT AVAILABLE'}</small>
            </div>
            <div className="jason-crew-mint__quantity">
              <label htmlFor="jason-crew-quantity">QUANTITY</label>
              <div className="jason-crew-mint__stepper">
                <button type="button" aria-label="Decrease quantity" onClick={() => adjustQuantity(quantityValue - 1)} disabled={locked || busy || quantityValue <= 1}>
                  <Minus size={14} />
                </button>
                <output id="jason-crew-quantity" aria-live="polite">{quantityValue}</output>
                <button type="button" aria-label="Increase quantity" onClick={() => adjustQuantity(quantityValue + 1)} disabled={locked || busy || (supplyKnown && quantityValue >= supplyRemaining)}>
                  <Plus size={14} />
                </button>
              </div>
            </div>
          </div>
          <button className="jason-crew-mint__action" type="button" onClick={performAction} disabled={locked || busy || status === 'success' || (status === 'ready' && supplyKnown && supplyRemaining < 1)}>
            <span>{actionLabel}</span>
            {status === 'success' ? <Check size={17} /> : locked ? <LockKeyhole size={16} /> : <ArrowUpRight size={17} />}
          </button>
          {!locked && (message || status === 'error') && (
            <div className={`jason-crew-mint__message ${status === 'error' ? 'is-error' : ''}`} role={status === 'error' ? 'alert' : 'status'}>
              <CircleAlert size={16} aria-hidden="true" /><span>{message || 'The action could not be completed. Please try again.'}</span>
            </div>
          )}
          {status === 'success' && !message && (
            <div className="jason-crew-mint__message is-success" role="status"><Check size={16} aria-hidden="true" /><span>Your crew action completed successfully.</span></div>
          )}
          {transactionDigest && (
            <div className="jason-crew-mint__digest">
              <span>TRANSACTION DIGEST</span>
              <code>{transactionDigest}</code>
              <button type="button" aria-label="Copy transaction digest" onClick={() => void navigator.clipboard?.writeText(transactionDigest)}><Copy size={14} /></button>
            </div>
          )}
          <p className="jason-crew-mint__fineprint"><ShieldCheck size={14} aria-hidden="true" /> You stay in control. Wallet connection and minting are handled by the app.</p>
        </div>
      </section>

      <section className="jason-crew-mint__roster" aria-labelledby="jason-crew-mint-roster-title">
        <div className="jason-crew-mint__roster-head">
          <div className="jason-crew-mint__roster-title">
            <span className="jason-crew-mint__eyebrow">A CREW TAKES ALL KINDS</span>
            <h2 id="jason-crew-mint-roster-title">TEN IDENTITIES.<br /><em>ONE NIGHT.</em></h2>
          </div>
          <div className="jason-crew-mint__roster-copy">
            <Sparkles size={19} aria-hidden="true" />
            <p>Ten prepared characters anchor the full 1,000-piece collection. Each minted item receives a canonical character, rarity, and balanced RPG stats.</p>
            <span>JASON’S CREW / SUI</span>
          </div>
        </div>
        <div className="jason-crew-mint__roster-grid" aria-label="All ten collection characters">
          {roster.map((character, index) => (
            <article className="jason-crew-mint__roster-card" key={character.name} style={{ '--jcm-character-accent': character.accent } as CSSProperties}>
              <img src={character.image} alt={`${character.name} character artwork`} loading="lazy" />
              <div><span>{String(index + 1).padStart(2, '0')} / {character.archetype}</span><strong>{character.name}</strong></div>
            </article>
          ))}
        </div>
        <div className="jason-crew-mint__roster-mark" aria-hidden="true">JC<span>10</span></div>
      </section>

      <footer className="jason-crew-mint__footer">
        <span>JASON’S CREW <i>—</i> OFFICIAL COLLECTION STATION</span>
        <span>NO SALE IS OPEN UNTIL CONFIGURED</span>
        <a href="#jason-crew-mint-station">BACK TO STATION <ChevronDown size={13} aria-hidden="true" /></a>
      </footer>
    </main>
  );
}

export default JasonCrewMintPage;
