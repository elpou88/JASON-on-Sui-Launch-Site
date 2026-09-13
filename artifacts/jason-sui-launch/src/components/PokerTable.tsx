import { useState } from 'react';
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

export function PokerTablePreview() {
  const [camera, setCamera] = useState<'wide' | 'dealer' | 'hero'>('wide');
  const [heroAction, setHeroAction] = useState<'ready' | 'called' | 'checked' | 'folded'>('ready');
  const [isReady, setIsReady] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const sceneIsActive = isReady || heroAction !== 'ready';
  const characterAction = heroAction === 'called'
    ? 'celebrate'
    : heroAction === 'checked'
      ? 'deal'
      : heroAction === 'folded'
        ? 'look'
        : 'idle';

  const actionLabel = heroAction === 'folded' ? 'FOLDED / WATCHING' : heroAction === 'ready' ? 'YOUR ACTION' : `${heroAction.toUpperCase()} / SIMULATION`;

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
      <div className="poker-table">
        <div className="poker-table-vignette" aria-hidden="true" />
        <UnrealPixelStreamingStage action={characterAction} />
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
            <strong>{heroAction === 'folded' ? '12.8K' : '18.6K'} <small>JASON</small></strong>
          </div>
        </div>
        <div className="poker-chip-tray" aria-hidden="true">
          <ChipStack tone="pink" amount="100" />
          <ChipStack tone="gold" amount="500" />
          <ChipStack tone="blue" amount="1K" />
        </div>
        {modelPlayerSeats.map((seat) => (
          <div className={`poker-player-station poker-player-station-${seat.side}`} key={seat.name}>
            <div className="poker-player-station-heading">
              <span><i />{seat.seat}</span>
              <strong>{seat.name}</strong>
            </div>
            <div className="poker-player-station-body">
              <div className="poker-player-station-cards">
                {seat.cards.map((card) => <PokerCard key={`${seat.name}-${card.rank}-${card.suit}`} {...card} small />)}
              </div>
              <div className="poker-player-station-stack">
                <span>STACK / JASON</span>
                <strong>{seat.stack}</strong>
              </div>
            </div>
          </div>
        ))}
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
            <button type="button" className="poker-action-fold" onClick={(event) => { event.stopPropagation(); setHeroAction('folded'); }}>FOLD</button>
            <button type="button" className="poker-action-quiet" onClick={(event) => { event.stopPropagation(); setHeroAction('checked'); }}>CHECK</button>
            <button type="button" className="poker-action-call" onClick={(event) => { event.stopPropagation(); setHeroAction('called'); }}>CALL 1.2K</button>
          </div>
        </div>
        <div className="poker-table-footer mono">
           <span><i /> LIVE FEED / {camera.toUpperCase()}</span>
           <strong>READ THE BLUFF. VERIFY THE HAND.</strong>
           <span><LockKeyhole size={11} /> PREVIEW ROOM / NO WALLET ACTIONS</span>
        </div>
      </div>
       <div className="poker-arena-console">
         <div className="poker-console-status"><span className="poker-status-dot" /> {isReady ? 'YOU ARE READY / WAITING FOR HAND' : 'WAITING ROOM / TABLE IS OPEN'} <small>ROUND 1482 · ACTION SEQ 019</small></div>
         <button type="button" className={`poker-ready-button ${isReady ? 'is-ready' : ''}`} onClick={() => setIsReady((value) => !value)}>
           {isReady ? <ShieldCheck size={14} /> : <Sparkles size={14} />} {isReady ? 'READY UP' : 'TAKE A SEAT'}
         </button>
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