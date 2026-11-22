import { useMemo, type CSSProperties } from 'react';
import { Flag, Play, RotateCcw, Shield, Zap } from 'lucide-react';
import './blackjack-arena.css';

export type BlackjackArenaPhase = 'ready' | 'opening' | 'active' | 'settled';

export type BlackjackArenaProps = {
  phase: BlackjackArenaPhase;
  playerCards?: number[];
  dealerCards?: number[];
  resultPlayerTotal?: number;
  resultDealerTotal?: number;
  stakeLabel?: string;
  assetLabel?: string;
  isSubmitting?: boolean;
  onHit?: () => void;
  onStand?: () => void;
  onForfeit?: () => void;
  onNewHand?: () => void;
};

type CardProps = {
  rank: number;
  index: number;
  hidden?: boolean;
  compact?: boolean;
};


function rankLabel(rank: number) {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

function cardSuit(index: number, rank: number) {
  const suits = ['♠', '♥', '♦', '♣'];
  return suits[(index + rank) % suits.length];
}

function handTotal(cards: number[]) {
  let total = cards.reduce((sum, card) => sum + Math.min(card, 10), 0);
  const aces = cards.filter((card) => card === 1).length;
  for (let index = 0; index < aces && total + 10 <= 21; index += 1) total += 10;
  return total;
}

function Card({ rank, index, hidden = false, compact = false }: CardProps) {
  const suit = cardSuit(index, rank);
  const isRed = suit === '♥' || suit === '♦';
  return (
    <div
      className={`bj-card ${hidden ? 'is-hidden' : ''} ${compact ? 'is-compact' : ''}`}
      style={{ '--card-order': index } as CSSProperties}
      aria-label={hidden ? 'Hidden dealer card' : `${rankLabel(rank)} of ${suit}`}
      data-testid={hidden ? 'card-hidden-dealer' : `card-${rank}-${index}`}
    >
      {hidden ? (
        <div className="bj-card-back">
          <span>J</span>
          <small>HOUSE</small>
        </div>
      ) : (
        <>
          <div className={`bj-card-corner ${isRed ? 'is-red' : ''}`}>
            <b>{rankLabel(rank)}</b>
            <span>{suit}</span>
          </div>
          <div className={`bj-card-suit ${isRed ? 'is-red' : ''}`}>{suit}</div>
          <div className={`bj-card-corner is-bottom ${isRed ? 'is-red' : ''}`}>
            <b>{rankLabel(rank)}</b>
            <span>{suit}</span>
          </div>
        </>
      )}
    </div>
  );
}

function DealingCards({ side }: { side: 'player' | 'dealer' }) {
  return (
    <div className="bj-hand" aria-label={`${side} cards being dealt`}>
      {[0, 1].map((index) => (
        <div
          key={index}
          className="bj-card bj-deal-placeholder"
          style={{ '--card-order': index } as CSSProperties}
          role="img"
          aria-label={`${side} card ${index + 1} being dealt`}
          data-testid={`dealing-${side}-card-${index + 1}`}
        >
          <div className="bj-card-back">
            <span>J</span>
            <small>DEALING</small>
          </div>
        </div>
      ))}
    </div>
  );
}

function VerifiedTotalCard({ side, total }: { side: 'player' | 'dealer'; total: number }) {
  return (
    <div className="bj-hand">
      <div
        className="bj-card bj-verified-total"
        role="img"
        aria-label={`${side} verified total ${total}`}
        data-testid={`verified-total-${side}`}
      >
        <span className="bj-verified-total-label">{side.toUpperCase()} TOTAL</span>
        <strong>{total}</strong>
        <small>ON-CHAIN VERIFIED</small>
      </div>
    </div>
  );
}

function Hand({
  cards,
  hiddenHole = false,
  compact = false,
}: {
  cards: readonly number[];
  hiddenHole?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={`bj-hand ${compact ? 'is-compact' : ''}`} data-testid="hand-cards">
      {cards.map((card, index) => (
        <Card
          key={`${card}-${index}`}
          rank={card}
          index={index}
          compact={compact}
          hidden={hiddenHole && index === 1}
        />
      ))}
      {hiddenHole && cards.length < 2 ? <Card rank={10} index={1} compact={compact} hidden /> : null}
    </div>
  );
}

export function BlackjackArenaDemo({
  phase,
  playerCards = [],
  dealerCards = [],
  resultPlayerTotal,
  resultDealerTotal,
  stakeLabel = '0.50',
  assetLabel = 'JASON',
  isSubmitting = false,
  onHit,
  onStand,
  onForfeit,
  onNewHand,
}: BlackjackArenaProps) {
  const activePhase = phase;
  const activePlayerCards = playerCards;
  const activeDealerCards = dealerCards;
  const isActive = activePhase === 'active';
  const isSettled = activePhase === 'settled';
  const isBusy = isSubmitting;
  const visibleDealerCards = isActive ? activeDealerCards.slice(0, 1) : activeDealerCards;
  const playerHandTotal = activePlayerCards.length ? handTotal(activePlayerCards) : null;
  const dealerHandTotal = !isActive && activeDealerCards.length ? handTotal(activeDealerCards) : null;
  const playerTotal = playerHandTotal ?? (isSettled ? resultPlayerTotal ?? null : null);
  const dealerTotal = dealerHandTotal ?? (isSettled ? resultDealerTotal ?? null : null);

  const phaseCopy = useMemo(() => {
    if (isActive) return { eyebrow: 'LIVE HAND', title: 'YOUR MOVE', detail: 'Action window is open' };
    if (isSettled) {
      return {
        eyebrow: 'HAND COMPLETE',
        title: 'ROUND VERIFIED',
        detail: 'The hand settled on-chain. Start a new hand when you are ready.',
      };
    }
    if (activePhase === 'opening') return { eyebrow: 'DEALING', title: 'OPENING HAND', detail: 'Waiting for the confirmed deal' };
    return {
      eyebrow: 'READY TO DEAL',
      title: 'SET YOUR STAKE',
      detail: 'Deal two cards, then choose Hit or Stand during your turn.',
    };
  }, [activePhase, isActive, isSettled]);

  const hit = () => {
    if (!isActive) return;
    onHit?.();
  };

  const stand = () => {
    if (!isActive) return;
    onStand?.();
  };

  const forfeit = () => {
    if (!isActive) return;
    onForfeit?.();
  };

  const handleStartOrNew = () => {
    if (isSettled) {
      onNewHand?.();
      return;
    }
    onHit?.();
  };

  return (
    <section className="blackjack-arena" aria-label="JASON live Blackjack arena" data-testid="blackjack-arena">
      <div className="bj-arena-noise" aria-hidden="true" />
      <header className="bj-arena-header">
        <div className="bj-brand-lockup">
          <span className="bj-brand-mark">J</span>
          <div>
            <span className="bj-kicker">JASON / BLUE FLAME</span>
            <h1>BLACKJACK <em>ARENA</em></h1>
          </div>
        </div>
        <div className="bj-table-status" data-testid="status-table">
          <span className="bj-live-dot" />
          <span>SOLO HAND · LIVE</span>
          <b>{activePhase === 'opening' ? 'DEALING' : isActive ? 'IN PLAY' : isSettled ? 'SETTLED' : 'OPEN'}</b>
        </div>
      </header>

      <div className="bj-arena-room">
        <div
          className="bj-room-art"
          aria-hidden="true"
          style={{ '--bj-room-image': `url(${import.meta.env.BASE_URL}jason-style-hero.png)` } as CSSProperties}
        />
        <div className="bj-room-fade" aria-hidden="true" />
        <div className="bj-table-surface">
          <div className="bj-table-rim" aria-hidden="true" />
          <div className="bj-table-header">
            <div>
              <span className="bj-kicker">ON-CHAIN BLACKJACK SESSION</span>
              <strong>DEALER <span>•</span> HOUSE</strong>
            </div>
            <div className="bj-table-balance">
              <span className="bj-kicker">YOUR STAKE</span>
              <strong>{stakeLabel} <small>{assetLabel}</small></strong>
            </div>
          </div>

          <div className="bj-dealer-zone" data-testid="dealer-zone">
            <div className="bj-dealer-label">
              <div className="bj-avatar bj-avatar-house">J</div>
              <div>
                <span className="bj-kicker">THE HOUSE</span>
                <strong>DEALER</strong>
              </div>
              <span className={`bj-score ${isActive ? 'is-hidden' : ''}`} data-testid="text-dealer-total">
                {dealerTotal === null ? '—' : `TOTAL ${dealerTotal}`}
              </span>
            </div>
            {activeDealerCards.length ? (
              <Hand cards={visibleDealerCards} hiddenHole={isActive} />
            ) : activePhase === 'opening' ? (
              <DealingCards side="dealer" />
            ) : dealerTotal !== null ? (
              <VerifiedTotalCard side="dealer" total={dealerTotal} />
            ) : (
              <div className="bj-hand" aria-label="Dealer hand waiting for deal" />
            )}
            <span className="bj-dealer-note">{isActive ? 'HOLE CARD HELD' : activeDealerCards.length ? 'HAND REVEALED' : dealerTotal !== null ? 'ON-CHAIN TOTAL VERIFIED' : 'WAITING FOR DEAL'}</span>
          </div>

          <div className="bj-table-center">
            <span className="bj-center-kicker">{phaseCopy.eyebrow}</span>
            <strong>{phaseCopy.title}</strong>
            <span>{phaseCopy.detail}</span>
            <div className="bj-center-rule"><i /><i /><i /></div>
          </div>

          <div className="bj-seat bj-seat-you is-active" data-testid="seat-you">
            <div className="bj-seat-label">
              <div className="bj-avatar bj-avatar-you">YOU</div>
              <div>
                <span className="bj-kicker">YOUR STAKE · {stakeLabel} {assetLabel}</span>
                <strong>YOUR HAND</strong>
              </div>
              <span className="bj-score" data-testid="text-player-total">{playerTotal === null ? '—' : `TOTAL ${playerTotal}`}</span>
            </div>
            {activePlayerCards.length ? (
              <Hand cards={activePlayerCards} />
            ) : activePhase === 'opening' ? (
              <DealingCards side="player" />
            ) : playerTotal !== null ? (
              <VerifiedTotalCard side="player" total={playerTotal} />
            ) : (
              <div className="bj-empty-hand">PLACE A BET TO DEAL</div>
            )}
            <span className="bj-turn-flag">{isActive ? 'YOUR TURN' : isSettled ? 'ROUND CLOSED' : 'READY'}</span>
          </div>

        </div>
      </div>

      <footer className="bj-action-dock">
        <div className="bj-dock-readout">
          <span className="bj-kicker">TABLE SIGNAL</span>
          <strong data-testid="status-hand">{phaseCopy.eyebrow}</strong>
          <small>
            {isActive
              ? 'Choose Hit or Stand while your hand is active.'
              : isSettled
                ? 'Hand settled on-chain. Start a new hand when you are ready.'
                : 'Choose your stake to deal. Hit and Stand appear here during your turn.'}
          </small>
        </div>
        <div className="bj-actions">
          {!isActive ? (
            <button type="button" className="bj-button bj-button-primary" onClick={handleStartOrNew} disabled={isBusy || activePhase === 'opening'} data-testid={isSettled ? 'button-new-hand' : 'button-start-hand'}>
              {isSettled ? <RotateCcw size={15} strokeWidth={2.2} /> : <Play size={15} fill="currentColor" />}
              {isSettled ? 'New hand' : activePhase === 'opening' ? 'Dealing' : 'Start hand'}
            </button>
          ) : (
            <>
              <button type="button" className="bj-button bj-button-primary" onClick={hit} disabled={isBusy} data-testid="button-hit">
                <Zap size={15} fill="currentColor" /> Hit
              </button>
              <button type="button" className="bj-button bj-button-secondary" onClick={stand} disabled={isBusy} data-testid="button-stand">
                <Shield size={15} /> Stand
              </button>
              <button type="button" className="bj-button bj-button-quiet" onClick={forfeit} disabled={isBusy} data-testid="button-forfeit">
                <Flag size={14} /> Forfeit
              </button>
            </>
          )}
        </div>
        <span className="bj-dock-annotation">MIN 0.10 · MAX 25.00</span>
      </footer>
    </section>
  );
}

export default BlackjackArenaDemo;