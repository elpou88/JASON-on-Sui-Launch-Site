import { lazy, Suspense, useEffect, useState } from 'react';
import { AudioLines, Camera, Eye, LockKeyhole, Maximize2, ShieldCheck, Sparkles, Volume2 } from 'lucide-react';
import { UnrealPixelStreamingStage } from './UnrealPixelStreamingStage';
import './poker-table.css';
import { useDeferred3D, useWebGLAvailable } from './poker-3d-loading';

const baseUrl = import.meta.env.BASE_URL || '/';
const PokerTableCanvas3D = lazy(() => import('./Poker3DScene').then(({ PokerTableCanvas }) => ({ default: PokerTableCanvas })));

const communityCards = [
  { rank: 'A', suit: '♠', color: 'black' },
  { rank: 'K', suit: '♦', color: 'red' },
  { rank: '9', suit: '♣', color: 'black' },
  { rank: '7', suit: '♥', color: 'red' },
  { rank: '2', suit: '♠', color: 'black' },
];

const modelPlayerSeats = [
  { name: 'JASON', seat: 'SEAT 01', stack: '18.6K', position: 'top-left', character: 'jason', cards: [{ rank: 'Q', suit: '♠', color: 'black' }, { rank: '10', suit: '♠', color: 'black' }] },
  { name: 'LUCIA', seat: 'SEAT 06', stack: '21.4K', position: 'top-right', character: 'lucia', cards: [{ rank: 'A', suit: '♥', color: 'red' }, { rank: '8', suit: '♣', color: 'black' }] },
  { name: 'SKIRT', seat: 'SEAT 02', stack: '16.8K', position: 'left', character: 'skirt', cards: [{ rank: 'J', suit: '♦', color: 'red' }, { rank: '6', suit: '♣', color: 'black' }] },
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

function PokerTableFallback({ loading }: { loading: boolean }) {
  return (
    <div className="poker-table-static-fallback" aria-label="Poker table preview fallback">
      <img src={`${baseUrl}poker-table-fallback.png`} alt="" draggable="false" />
      <span>{loading ? 'TABLE ART / 3D LOADING' : '3D TABLE / WEBGL REQUIRED'}</span>
    </div>
  );
}

function PokerTableSurface() {
  const webglAvailable = useWebGLAvailable();
  const deferred3DReady = useDeferred3D();
  if (!webglAvailable || !deferred3DReady) {
    return <PokerTableFallback loading={webglAvailable && !deferred3DReady} />;
  }
  return (
    <Suspense fallback={<PokerTableFallback loading={true} />}>
      <PokerTableCanvas3D />
    </Suspense>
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
        <div className="poker-table">
          <div className="poker-table-model-shell is-visible" aria-hidden="true">
             <PokerTableSurface />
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
             <PlayerSideCard seat={seat} />
           </div>
         ))}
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