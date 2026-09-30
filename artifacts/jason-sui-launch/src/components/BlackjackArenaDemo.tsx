import { useMemo, useState, type CSSProperties } from 'react';
import { CircleDollarSign, Flag, Play, RotateCcw, Shield, Zap } from 'lucide-react';
import './blackjack-arena.css';

export type BlackjackArenaPhase = 'ready' | 'opening' | 'active' | 'settled';

export type BlackjackArenaProps = {
  phase: BlackjackArenaPhase;
  playerCards?: number[];
  dealerCards?: number[];
  resultPlayerTotal?: number;
  resultDealerTotal?: number;
  isSubmitting?: boolean;
  onHit?: () => void;
  onStand?: () => void;
  onForfeit?: () => void;
  onNewHand?: () => void;
  demoMode?: boolean;
};

type CardProps = {
  rank: number;
  index: number;
  hidden?: boolean;
  compact?: boolean;
};

const demoPlayerStart = [10, 6];
const demoDealerStart = [10, 6];
const demoDrawPile = [4, 8, 2, 10, 3, 7, 5, 9, 1, 6, 11, 4, 8, 2];
const seatData = [
  { name: 'MIA V.', meta: 'SEAT 01', cards: [10, 7], state: 'watching' },
  { name: 'RAFAEL', meta: 'SEAT 02', cards: [8, 8], state: 'watching' },
  { name: 'NOAH_7', meta: 'SEAT 04', cards: [1, 9], state: 'folded' },
  { name: 'SOLACE', meta: 'SEAT 05', cards: [10, 4], state: 'watching' },
  { name: 'OPEN', meta: 'SEAT 06', cards: [], state: 'empty' },
] as const;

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
  isSubmitting = false,
  onHit,
  onStand,
  onForfeit,
  onNewHand,
  demoMode = false,
}: BlackjackArenaProps) {
  const [demoPhase, setDemoPhase] = useState<BlackjackArenaPhase>('ready');
  const [demoPlayerCards, setDemoPlayerCards] = useState<number[]>([]);
  const [demoDealerCards, setDemoDealerCards] = useState<number[]>([]);
  const [drawIndex, setDrawIndex] = useState(0);
  const [demoSettlement, setDemoSettlement] = useState<{ label: string; amount: string; tone: 'win' | 'push' | 'loss' } | null>(null);

  const activePhase = demoMode ? demoPhase : phase;
  const activePlayerCards = demoMode ? demoPlayerCards : playerCards;
  const activeDealerCards = demoMode ? demoDealerCards : dealerCards;
  const isActive = activePhase === 'active';
  const isSettled = activePhase === 'settled';
  const isBusy = demoMode ? false : isSubmitting;
  const visibleDealerCards = isActive ? activeDealerCards.slice(0, 1) : activeDealerCards;
  const playerHandTotal = activePlayerCards.length ? handTotal(activePlayerCards) : null;
  const dealerHandTotal = !isActive && activeDealerCards.length ? handTotal(activeDealerCards) : null;
  const playerTotal = playerHandTotal ?? (isSettled ? resultPlayerTotal ?? null : null);
  const dealerTotal = dealerHandTotal ?? (isSettled ? resultDealerTotal ?? null : null);

  const phaseCopy = useMemo(() => {
    if (isActive) return { eyebrow: 'LIVE HAND', title: 'YOUR MOVE', detail: 'Action window is open' };
    if (isSettled) return { eyebrow: 'HAND COMPLETE', title: 'ROUND VERIFIED', detail: 'The table is ready for another hand' };
    if (activePhase === 'opening') return { eyebrow: 'DEALING', title: 'JOINING TABLE', detail: 'Waiting for the house to deal' };
    return { eyebrow: 'TABLE OPEN', title: 'TAKE YOUR SEAT', detail: 'Start a hand when the table is ready' };
  }, [activePhase, isActive, isSettled]);

  const startDemoHand = () => {
    setDemoPlayerCards(demoPlayerStart);
    setDemoDealerCards(demoDealerStart);
    setDrawIndex(0);
    setDemoSettlement(null);
    setDemoPhase('active');
  };

  const settleDemo = (playerCardsForResult: number[], dealerCardsForResult: number[]) => {
    const playerResult = handTotal(playerCardsForResult);
    const dealerResult = handTotal(dealerCardsForResult);
    const won = playerResult <= 21 && (dealerResult > 21 || playerResult > dealerResult);
    const push = playerResult <= 21 && playerResult === dealerResult;
    setDemoSettlement({
      label: won ? 'CASH OUT READY' : push ? 'STAKE RETURNED' : 'ROUND SETTLED',
      amount: won ? '+0.95' : push ? '+0.50' : '0.00',
      tone: won ? 'win' : push ? 'push' : 'loss',
    });
  };

  const hit = () => {
    if (!isActive) return;
    const nextCard = demoDrawPile[drawIndex % demoDrawPile.length];
    setDrawIndex((index) => index + 1);
    const nextPlayerCards = [...demoPlayerCards, nextCard];
    setDemoPlayerCards(nextPlayerCards);
    if (handTotal(nextPlayerCards) >= 21) {
      setDemoPhase('settled');
      settleDemo(nextPlayerCards, demoDealerCards);
    }
    onHit?.();
  };

  const stand = () => {
    if (!isActive) return;
    const nextDealerCards = demoDealerCards.length > 2 ? demoDealerCards : [...demoDealerCards, 5];
    setDemoDealerCards(nextDealerCards);
    setDemoPhase('settled');
    settleDemo(demoPlayerCards, nextDealerCards);
    onStand?.();
  };

  const forfeit = () => {
    if (!isActive) return;
    setDemoPhase('settled');
    setDemoSettlement({ label: 'HAND FORFEITED', amount: '0.00', tone: 'loss' });
    onForfeit?.();
  };

  const handleStartOrNew = () => {
    if (demoMode) {
      startDemoHand();
      return;
    }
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
          <span>TABLE 07 · LIVE</span>
          <b>{activePhase === 'opening' ? 'DEALING' : isActive ? 'IN PLAY' : 'OPEN'}</b>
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
              <span className="bj-kicker">ROUND 1482 · HOUSE EDGE 0.42%</span>
              <strong>DEALER <span>•</span> JASON</strong>
            </div>
            <div className="bj-table-balance">
              <span className="bj-kicker">YOUR STAKE</span>
              <strong>0.50 <small>JASON</small></strong>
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
                <span className="bj-kicker">SEAT 03 · 0.50 JASON</span>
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

          {seatData.map((seat, index) => (
            <div className={`bj-seat bj-seat-${index + 1} ${seat.state === 'empty' ? 'is-empty' : ''}`} key={seat.meta} data-testid={`seat-${index + 1}`}>
              <div className="bj-seat-label">
                <div className="bj-avatar">{seat.state === 'empty' ? '+' : seat.name.slice(0, 2)}</div>
                <div>
                  <span className="bj-kicker">{seat.meta}</span>
                  <strong>{seat.name}</strong>
                </div>
              </div>
              {seat.cards.length ? <Hand cards={seat.cards} compact /> : <span className="bj-open-seat">OPEN SEAT</span>}
              {seat.state !== 'empty' ? <span className="bj-seat-state">{seat.state === 'folded' ? 'STOOD' : 'WATCHING'}</span> : null}
            </div>
          ))}
        </div>
      </div>

      {demoMode && isSettled && demoSettlement && (
        <div className={`bj-cashout-card is-${demoSettlement.tone}`} role="status" aria-live="polite">
          <div className="bj-cashout-icon" aria-hidden="true"><CircleDollarSign size={18} /></div>
          <div>
            <span className="bj-kicker">DEMO SETTLEMENT / LOCAL PREVIEW</span>
            <strong>{demoSettlement.label}</strong>
            <small>No wallet transaction was sent. Start a new hand to play again.</small>
          </div>
          <b>{demoSettlement.amount} <small>JASON</small></b>
        </div>
      )}

      <footer className="bj-action-dock">
        <div className="bj-dock-readout">
          <span className="bj-kicker">TABLE SIGNAL</span>
          <strong data-testid="status-hand">{phaseCopy.eyebrow}</strong>
          <small>{isActive ? 'Choose an action before the timer expires' : 'Private signed table · moves are verified'}</small>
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