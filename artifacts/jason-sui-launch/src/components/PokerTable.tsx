import './poker-table.css';
import { LiveAvatar } from '@/components/LiveAvatar';

type PokerSeat = {
  position: string;
  label: string;
  player: string;
  stack: string;
  state: 'occupied' | 'open';
  accent: 'pink' | 'blue' | 'gold' | 'white';
};

const pokerSeats: PokerSeat[] = [
  { position: 'top-left', label: 'SEAT 01', player: 'MERCURY', stack: '12.4K', state: 'occupied', accent: 'pink' },
  { position: 'top-right', label: 'SEAT 06', player: 'OPEN SEAT', stack: '—', state: 'open', accent: 'white' },
  { position: 'right', label: 'SEAT 05', player: 'NIGHTSHIFT', stack: '8.9K', state: 'occupied', accent: 'gold' },
  { position: 'bottom-right', label: 'SEAT 04', player: 'OPEN SEAT', stack: '—', state: 'open', accent: 'white' },
  { position: 'bottom-left', label: 'SEAT 03', player: 'THE VAULT', stack: '24.1K', state: 'occupied', accent: 'blue' },
  { position: 'left', label: 'SEAT 02', player: 'OPEN SEAT', stack: '—', state: 'open', accent: 'white' },
];

const communityCards = [
  { rank: 'A', suit: '♠', color: 'black' },
  { rank: 'K', suit: '♦', color: 'red' },
  { rank: '9', suit: '♣', color: 'black' },
  { rank: '7', suit: '♥', color: 'red' },
  { rank: '2', suit: '♠', color: 'black' },
];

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
  return (
    <section className="poker-arena" aria-label="Poker arena preview">
      <div className="poker-arena-topline">
        <span className="poker-camera-badge"><i /> LIVE TABLE / CAM 09</span>
        <span className="poker-camera-title">JASON NO-LIMIT HOLD'EM <b>•</b> WAITING ROOM</span>
        <span className="poker-camera-signal">WALLET RAIL <strong>OFFLINE</strong></span>
      </div>
      <div className="poker-arena-stamp" aria-hidden="true">
        <span>VICE CITY / PRIVATE ROOM</span>
        <strong>NO LIMIT · 6 SEATS</strong>
      </div>
      <div className="poker-table">
        <img
          className="poker-table-art"
          src={`${import.meta.env.BASE_URL}jason-blackjack-table.png`}
          alt=""
          aria-hidden="true"
          draggable="false"
        />
        <div className="poker-table-vignette" aria-hidden="true" />
        <div className="poker-felt-print poker-felt-print-left">NO LIMIT HOLD'EM</div>
        <div className="poker-felt-print poker-felt-print-right">READ THE BLUFF · VERIFY THE HAND</div>
        <div className="poker-table-mark" aria-hidden="true">
          <span>J</span>
          <strong>JASON</strong>
          <small>POKER ROOM</small>
        </div>
        <div className="poker-dealer-station">
          <div className="poker-dealer-avatar"><LiveAvatar accent="pink" role="dealer" active /></div>
          <div>
            <span className="mono">DEALER / LIVE FEED</span>
            <strong>THE HOUSE</strong>
          </div>
          <span className="poker-dealer-status"><i /> DEALER READY</span>
        </div>
        <div className="poker-community" aria-label="Preview community cards">
          <div className="poker-community-label mono">COMMUNITY / PREVIEW BOARD</div>
          <div className="poker-community-cards">
            {communityCards.map((card) => <PokerCard key={`${card.rank}-${card.suit}`} {...card} />)}
          </div>
          <div className="poker-pot-readout">
            <span className="mono">POT / PREVIEW</span>
            <strong>18.6K <small>JASON</small></strong>
          </div>
        </div>
        <div className="poker-chip-tray" aria-hidden="true">
          <ChipStack tone="pink" amount="100" />
          <ChipStack tone="gold" amount="500" />
          <ChipStack tone="blue" amount="1K" />
        </div>
        {pokerSeats.map((seat) => (
          <div className={`poker-seat poker-seat-${seat.position} ${seat.state === 'open' ? 'is-open' : ''}`} key={seat.label}>
            <div className="poker-seat-heading">
              <div className="poker-seat-identity">
                {seat.state === 'occupied' && <LiveAvatar accent={seat.accent} active={seat.position === 'top-left'} />}
                <div>
                  <span className="mono">{seat.label} / {seat.state === 'open' ? 'OPEN' : 'PLAYER'}</span>
                  <strong>{seat.player}</strong>
                </div>
              </div>
              <span className={`poker-seat-led poker-seat-led-${seat.accent}`} />
            </div>
            <div className="poker-seat-tablet">
              <div className="poker-seat-cards">
                {seat.state === 'occupied'
                  ? <><PokerCard rank="?" suit="♠" color="black" small /><PokerCard rank="?" suit="♥" color="red" small /></>
                  : <span className="poker-seat-open-mark">+</span>}
              </div>
              <div className="poker-seat-stack">
                <span className="mono">STACK</span>
                <strong>{seat.stack}</strong>
              </div>
            </div>
            <span className="poker-seat-footer mono">{seat.state === 'open' ? 'SEAT AVAILABLE / PREVIEW ONLY' : 'WATCHING THE BOARD'}</span>
          </div>
        ))}
        <div className="poker-table-footer mono">
          <span><i /> LIVE FEED</span>
          <strong>READ THE BLUFF. VERIFY THE HAND.</strong>
          <span>PREVIEW ROOM / NO WALLET ACTIONS</span>
        </div>
      </div>
      <div className="poker-preview-notice">
        <span className="poker-preview-lock">PREVIEW ONLY</span>
        <div>
          <strong>Physical room is ready. Wallet rail is not.</strong>
          <small>This poker table is a presentation surface until a published poker contract and verified settlement flow are connected.</small>
        </div>
      </div>
    </section>
  );
}

export default PokerTablePreview;