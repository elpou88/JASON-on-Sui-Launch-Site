import { useEffect, useState } from 'react';
import { AudioLines, Camera, Eye, LockKeyhole, Maximize2, ShieldCheck, Sparkles, Volume2 } from 'lucide-react';
import { UnrealPixelStreamingStage } from './UnrealPixelStreamingStage';
import './poker-table.css';

const communityCards = [
  { rank: 'A', suit: '♠', color: 'black' },
  { rank: 'K', suit: '♦', color: 'red' },
  { rank: '9', suit: '♣', color: 'black' },
  { rank: '7', suit: '♥', color: 'red' },
  { rank: '2', suit: '♠', color: 'black' },
];

const modelPlayerSeats = [
  { name: 'JASON', seat: 'SEAT 01', stack: '18.6K', position: 'top-left', character: 'jason' },
  { name: 'LUCIA', seat: 'SEAT 06', stack: '21.4K', position: 'top-right', character: 'lucia' },
  { name: 'SKIRT', seat: 'SEAT 02', stack: '16.8K', position: 'left', character: 'skirt' },
] as const;

function PokerCard({ rank, suit, color, small = false }: { rank: string; suit: string; color: string; small?: boolean }) {
  return (
    <div className={`poker-card poker-card-${color} ${small ? 'is-small' : ''}`} aria-hidden="true">
      <span>{rank}</span>
      <strong>{suit}</strong>
    </div>
  );
}

function ChipStack({ tone, amount }: { tone: 'pink' | 'gold' | 'blue'; amount: string }) {
  return (
    <div className={`poker-chip-stack poker-chip-stack-${tone}`} aria-hidden="true">
      <i /><i /><i />
      <strong>{amount}</strong>
    </div>
  );
}

export function PokerTablePreview() {
  const [heroAction, setHeroAction] = useState<'ready' | 'called' | 'checked' | 'folded'>('ready');
  const [isReady, setIsReady] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [chipMove, setChipMove] = useState<'call' | 'fold' | null>(null);
  const [pot, setPot] = useState(18600);
  const [heroStack, setHeroStack] = useState(12000);
  const [actionSequence, setActionSequence] = useState(19);
  const sceneIsActive = isReady || heroAction !== 'ready';
  const characterAction = heroAction === 'called'
    ? 'celebrate'
    : heroAction === 'checked'
      ? 'deal'
      : heroAction === 'folded'
        ? 'look'
        : 'idle';

  const actionLabel = heroAction === 'folded' ? 'FOLDED / WATCHING' : heroAction === 'ready' ? 'YOUR ACTION' : `${heroAction.toUpperCase()} / SIMULATION`;

  useEffect(() => {
    if (!chipMove) return;
    const timer = window.setTimeout(() => setChipMove(null), 950);
    return () => window.clearTimeout(timer);
  }, [chipMove]);

  function handleHeroAction(nextAction: 'called' | 'checked' | 'folded') {
    setHeroAction(nextAction);
    setActionSequence((value) => value + 1);
    if (nextAction === 'called') {
      setPot((value) => value + 1200);
      setHeroStack((value) => Math.max(0, value - 1200));
      setChipMove('call');
    }
    if (nextAction === 'folded') setChipMove('fold');
  }

  function resetHand() {
    setHeroAction('ready');
    setChipMove(null);
    setPot(18600);
    setHeroStack(12000);
    setActionSequence((value) => value + 1);
  }

  return (
    <section id="poker-table-preview" className={`poker-arena ${sceneIsActive ? 'poker-arena-action-live' : ''}`} aria-label="Poker arena preview">
      <div className="poker-arena-topline">
        <div className="poker-camera-badge"><i /> LIVE TABLE / 3D SCENE <span className="poker-camera-telemetry">LOCAL ASSETS · HDR</span></div>
        <span className="poker-camera-title">JASON NO-LIMIT HOLD'EM <b>•</b> ARENA ROOM</span>
        <div className="poker-camera-signal">
          <button type="button" className={`poker-control-button ${soundOn ? 'is-active' : ''}`} onClick={() => setSoundOn((value) => !value)} aria-label={soundOn ? 'Mute table audio' : 'Enable table audio'} title={soundOn ? 'Mute table audio' : 'Enable table audio'}>{soundOn ? <Volume2 size={13} /> : <AudioLines size={13} />}</button>
          <span>WALLET RAIL <strong>OFFLINE</strong></span>
        </div>
      </div>
      <div className="poker-table-layout">
        <div className="poker-immersive-backdrop" aria-hidden="true">
          <div className="poker-room-ceiling">
            <span className="poker-room-ceiling-light poker-room-ceiling-light-left" />
            <span className="poker-room-ceiling-light poker-room-ceiling-light-center" />
            <span className="poker-room-ceiling-light poker-room-ceiling-light-right" />
          </div>
          <div className="poker-room-header">
            <span className="poker-room-live-dot" /> <strong>DEPOSIT ARENA</strong><b>LIVE</b>
            <div className="poker-room-header-actions"><span>◉ AFFECTED</span><span>↻ HISTORY</span><span>◈ HANDS</span><span>⌁ PREDICT</span></div>
          </div>
          <div className="poker-room-monitor poker-room-monitor-left">
            <span className="poker-room-monitor-kicker">JASON PRO MODE / HOUSE EDITION</span>
            <strong>BET <b>1,100</b></strong>
            <small>SUI / PAUSED · JASON / 6 DECIMALS</small>
          </div>
          <div className="poker-room-monitor poker-room-monitor-right">
            <span>ACTIVE TABLE / 06</span><span>SEAT 01 · JASON</span><span>SEAT 02 · LUCIA</span><span>SEAT 03 · THE VAULT</span><b>POT <strong>2,400</strong></b>
          </div>
          <div className="poker-room-back-wall">
            <div className="poker-room-banner-row">
              <span className="poker-sponsor-logo poker-sponsor-logo-muted">dopamint.fun</span>
              <span className="poker-sponsor-logo poker-sponsor-logo-sui"><i className="poker-sui-symbol" />Sui</span>
              <span className="poker-sponsor-logo poker-sponsor-logo-walrus">walrus</span>
              <span className="poker-sponsor-logo poker-sponsor-logo-jason">JASON</span>
              <span className="poker-sponsor-logo poker-sponsor-logo-sui"><i className="poker-sui-symbol" />Sui</span>
              <span className="poker-sponsor-logo poker-sponsor-logo-muted">dopamint.fun</span>
            </div>
            <div className="poker-room-banner-glow" />
          </div>
          <div className="poker-room-floor" />
          <div className="poker-room-spotlight poker-room-spotlight-left" />
          <div className="poker-room-spotlight poker-room-spotlight-right" />
        </div>
        <div className="poker-table">
          <div className="poker-sui-table-surface" aria-hidden="true">
            <div className="poker-sui-table-top">
              <span className="poker-sui-table-wordmark"><i className="poker-sui-symbol poker-sui-symbol-large" /><strong>Sui</strong></span>
              <span className="poker-sui-table-kicker">JASON POKER CLUB / MAINNET ROOM</span>
              <span className="poker-sui-table-limit">NO LIMIT HOLD'EM</span>
            </div>
            <div className="poker-sui-table-line poker-sui-table-line-left" />
            <div className="poker-sui-table-line poker-sui-table-line-right" />
          </div>
           {modelPlayerSeats.map((seat) => (
            <div key={seat.name} className={`poker-table-player poker-table-player-${seat.position} poker-table-player-character-${seat.character}`} aria-label={`${seat.name} seated at the poker table`}>
              <div className="poker-table-player-stage">
                <UnrealPixelStreamingStage
                  action={characterAction}
                  character={seat.character}
                  facing={seat.character === 'jason' ? 'right' : seat.character === 'lucia' ? 'left' : 'right'}
                />
             </div>
           </div>
         ))}
        <div className="poker-table-vignette" aria-hidden="true" />
        <div className="poker-felt-print poker-felt-print-left">NO LIMIT HOLD'EM</div>
        <div className="poker-felt-print poker-felt-print-right">READ THE BLUFF · VERIFY THE HAND</div>
        <div className="poker-community" aria-label="Preview community cards">
          <div className="poker-community-label mono">COMMUNITY / PREVIEW BOARD</div>
          <div className="poker-community-cards">
            {communityCards.map((card) => <PokerCard key={`${card.rank}-${card.suit}`} {...card} />)}
          </div>
        <div className="poker-pot-readout">
            <span className="mono">POT / PREVIEW</span>
            <strong>{(pot / 1000).toFixed(1)}K <small>POT</small></strong>
          </div>
        </div>
        <div className={`poker-chip-tray ${chipMove ? `is-${chipMove}` : ''}`} aria-hidden="true">
          <ChipStack tone="pink" amount="100" />
          <ChipStack tone="gold" amount="500" />
          <ChipStack tone="blue" amount="1K" />
        </div>
        {chipMove && <div className={`poker-moving-chips poker-moving-chips-${chipMove}`} aria-hidden="true"><i /><i /><i /></div>}
        <div className="poker-hero-action">
          <div className="poker-hero-action-top">
            <span className="mono"><Eye size={12} /> SEAT 03 / THE VAULT</span>
            <strong>{actionLabel}</strong>
          </div>
          <div className="poker-hero-action-buttons">
            <button type="button" className="poker-action-fold" onClick={(event) => { event.stopPropagation(); handleHeroAction('folded'); }}>FOLD</button>
            <button type="button" className="poker-action-quiet" onClick={(event) => { event.stopPropagation(); handleHeroAction('checked'); }}>CHECK</button>
            <button type="button" className="poker-action-call" onClick={(event) => { event.stopPropagation(); handleHeroAction('called'); }} disabled={heroStack < 1200}>CALL 1.2K</button>
          </div>
          <div className="poker-hero-stack-readout"><span>YOUR STACK</span><strong>{(heroStack / 1000).toFixed(1)}K</strong></div>
        </div>
        <div className="poker-table-footer mono">
            <span><i /> LIVE TABLE / 3D SCENE</span>
           <strong>READ THE BLUFF. VERIFY THE HAND.</strong>
           <span><LockKeyhole size={11} /> PREVIEW ROOM / NO WALLET ACTIONS</span>
        </div>
        </div>
      </div>
       <div className="poker-arena-console">
          <div className="poker-console-status"><span className="poker-status-dot" /> {isReady ? 'YOU ARE READY / WAITING FOR HAND' : 'WAITING ROOM / TABLE IS OPEN'} <small>ROUND 1482 · ACTION SEQ {String(actionSequence).padStart(3, '0')}</small></div>
          <div className="poker-console-actions">
            {heroAction === 'folded' && <button type="button" className="poker-reset-button" onClick={resetHand}>NEW HAND</button>}
            <button type="button" className={`poker-ready-button ${isReady ? 'is-ready' : ''}`} onClick={() => setIsReady((value) => !value)}>
              {isReady ? <ShieldCheck size={14} /> : <Sparkles size={14} />} {isReady ? 'READY UP' : 'TAKE A SEAT'}
            </button>
          </div>
       </div>
      <div className="poker-preview-notice">
         <span className="poker-preview-lock">PREVIEW ONLY</span>
        <div>
           <strong>Physical room is ready. Wallet rail is not.</strong>
           <small>This is a local table simulation. No funds move and no wallet transaction is requested until a published poker contract and verified hand settlement flow are connected.</small>
        </div>
      </div>
    </section>
  );
}

export default PokerTablePreview;