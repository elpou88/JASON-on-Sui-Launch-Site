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
  { name: 'FLAME', seat: 'SEAT 06', stack: '21.4K', position: 'top-right', character: 'jason' },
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
          <img src={`${import.meta.env.BASE_URL || '/'}sui-poker-arena.png?v=2`} alt="" />
        </div>
        <div className="poker-table poker-reference-overlay">
          {modelPlayerSeats.map((seat) => (
            <div key={seat.name} className={`poker-table-player poker-table-player-${seat.position} poker-table-player-character-${seat.character}`} aria-label={`${seat.name} seated at the poker table`}>
              <div className="poker-table-player-stage">
                <UnrealPixelStreamingStage
                  action={characterAction}
                  character={seat.character}
                  facing={seat.character === 'jason' ? 'right' : 'left'}
                />
              </div>
            </div>
          ))}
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