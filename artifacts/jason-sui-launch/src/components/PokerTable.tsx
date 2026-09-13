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

const pokerTableModelEmbed = 'https://sketchfab.com/models/82ccae234dc64199a36aa40bca12ce4c/embed?autostart=1&preload=1&ui_infos=0&ui_watermark=0&ui_stop=0&ui_theatre=1&ui_controls=0&ui_settings=0&ui_help=0&ui_annotations=0&transparent=1';

const modelPlayerSeats = [
  { name: 'JASON', seat: 'SEAT 01', stack: '18.6K', side: 'left', cards: [{ rank: 'Q', suit: '♠', color: 'black' }, { rank: '10', suit: '♠', color: 'black' }] },
  { name: 'LUCIA', seat: 'SEAT 06', stack: '21.4K', side: 'right', cards: [{ rank: 'A', suit: '♥', color: 'red' }, { rank: '8', suit: '♣', color: 'black' }] },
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

function PlayerSideCard({ seat }: { seat: (typeof modelPlayerSeats)[number] }) {
  return (
    <div className="poker-side-player-card" aria-label={`${seat.name} ${seat.seat} player information`}>
      <div className="poker-player-station-heading">
        <span><i />{seat.seat}</span>
        <strong>{seat.name}</strong>
      </div>
      <div className="poker-player-station-body">
        <div className="poker-player-station-cards">
          {seat.cards.map((card) => <PokerCard key={`${seat.name}-${card.rank}-${card.suit}`} {...card} small />)}
        </div>
        <div className="poker-player-station-stack">
          <span>STACK / {seat.name}</span>
          <strong>{seat.stack}</strong>
        </div>
      </div>
    </div>
  );
}

export function PokerTablePreview() {
  const [camera, setCamera] = useState<'wide' | 'dealer' | 'hero'>('wide');
  const [heroAction, setHeroAction] = useState<'ready' | 'called' | 'checked' | 'folded'>('ready');
  const [isReady, setIsReady] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [chipMove, setChipMove] = useState<'call' | 'fold' | null>(null);
  const [pot, setPot] = useState(18600);
  const [heroStack, setHeroStack] = useState(12000);
  const [actionSequence, setActionSequence] = useState(19);
  const [tableModelVisible, setTableModelVisible] = useState(false);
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
    <section id="poker-table-preview" className={`poker-arena poker-arena-camera-${camera} ${sceneIsActive ? 'poker-arena-action-live' : ''}`} aria-label="Poker arena preview">
      <div className="poker-arena-topline">
        <div className="poker-camera-badge"><i /> LIVE TABLE / CAM 09 <span className="poker-camera-telemetry">60 FPS · HDR</span></div>
        <span className="poker-camera-title">JASON NO-LIMIT HOLD'EM <b>•</b> ARENA ROOM</span>
        <div className="poker-camera-signal">
          <button type="button" className={`poker-control-button ${soundOn ? 'is-active' : ''}`} onClick={() => setSoundOn((value) => !value)} aria-label={soundOn ? 'Mute table audio' : 'Enable table audio'} title={soundOn ? 'Mute table audio' : 'Enable table audio'}>{soundOn ? <Volume2 size={13} /> : <AudioLines size={13} />}</button>
          <span>WALLET RAIL <strong>OFFLINE</strong></span>
        </div>
      </div>
      <div className="poker-view-controls" aria-label="Poker camera controls">
        <span className="poker-view-label"><Camera size={13} /> CAMERA</span>
        {(['wide', 'dealer', 'hero'] as const).map((mode) => (
          <button type="button" key={mode} className={camera === mode ? 'is-active' : ''} onClick={() => setCamera(mode)}>
            {mode === 'wide' ? 'WIDE' : mode === 'dealer' ? 'DEALER CAM' : 'YOUR SEAT'}
          </button>
        ))}
        <button type="button" className="poker-control-button poker-expand-button" aria-label="Toggle immersive table view" title="Immersive view"><Maximize2 size={13} /></button>
      </div>
      <div className="poker-arena-stamp" aria-hidden="true">
        <span>SUI ARENA / PRIVATE ROOM</span>
        <strong>NO LIMIT · 6 SEATS · 09</strong>
      </div>
      <div className="poker-table-layout">
        <aside className="poker-character-side poker-character-side-left" aria-label="Jason side of the poker table">
          <UnrealPixelStreamingStage action={characterAction} character="jason" />
          <PlayerSideCard seat={modelPlayerSeats[0]} />
        </aside>
        <div className="poker-table">
         <div className={`poker-table-model-shell ${tableModelVisible ? 'is-visible' : ''}`} aria-hidden="true">
           <iframe
             className="poker-table-3d-asset"
             src={pokerTableModelEmbed}
             title="Poker table model"
             allow="autoplay; fullscreen; xr-spatial-tracking"
             allowFullScreen
             loading="eager"
             tabIndex={-1}
             onLoad={() => window.setTimeout(() => setTableModelVisible(true), 1200)}
           />
         </div>
        <div className="poker-table-vignette" aria-hidden="true" />
        <div className="poker-felt-print poker-felt-print-left">NO LIMIT HOLD'EM</div>
        <div className="poker-felt-print poker-felt-print-right">READ THE BLUFF · VERIFY THE HAND</div>
        <div className="poker-table-mark" aria-hidden="true">
          <span>SUI</span>
          <strong>POKER ARENA</strong>
          <small>NO LIMIT HOLD'EM</small>
        </div>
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
          <div className="poker-hero-action-cards">
            <PokerCard rank="Q" suit="♠" color="black" small />
            <PokerCard rank="10" suit="♠" color="black" small />
            <span className="poker-hero-action-hint">TABLE SIMULATION · NO FUNDS MOVED</span>
          </div>
          <div className="poker-hero-action-buttons">
            <button type="button" className="poker-action-fold" onClick={(event) => { event.stopPropagation(); handleHeroAction('folded'); }}>FOLD</button>
            <button type="button" className="poker-action-quiet" onClick={(event) => { event.stopPropagation(); handleHeroAction('checked'); }}>CHECK</button>
            <button type="button" className="poker-action-call" onClick={(event) => { event.stopPropagation(); handleHeroAction('called'); }} disabled={heroStack < 1200}>CALL 1.2K</button>
          </div>
          <div className="poker-hero-stack-readout"><span>YOUR STACK</span><strong>{(heroStack / 1000).toFixed(1)}K</strong></div>
        </div>
        <div className="poker-table-footer mono">
           <span><i /> LIVE FEED / {camera.toUpperCase()}</span>
           <strong>READ THE BLUFF. VERIFY THE HAND.</strong>
           <span><LockKeyhole size={11} /> PREVIEW ROOM / NO WALLET ACTIONS</span>
        </div>
        </div>
        <aside className="poker-character-side poker-character-side-right" aria-label="Lucia side of the poker table">
          <UnrealPixelStreamingStage action={characterAction} character="lucia" />
          <PlayerSideCard seat={modelPlayerSeats[1]} />
        </aside>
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