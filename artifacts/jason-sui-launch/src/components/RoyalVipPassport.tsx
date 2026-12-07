import type { ReactNode } from 'react';
import { Crown, ShieldCheck, Trophy, WalletCards, Clock3, AlertTriangle, ArrowUpRight } from 'lucide-react';
import './royal-vip-passport.css';

export type RoyalVipMember = {
  rank: number;
  gamesPlayed: number;
  wins: number;
  winRate: number;
  totalStaked: string;
  totalPayout: string;
  bestPayout: string;
  lastPlayedAt: string | null;
};

export type RoyalVipPassportProps = {
  walletAddress: string | null;
  network: string;
  assetLabel: string;
  loading: boolean;
  error: string | null;
  member: RoyalVipMember | null;
  onConnect: () => void;
};

function shortenAddress(address: string) {
  return `${address.slice(0, 7)}…${address.slice(-5)}`;
}

function displayDate(value: string | null) {
  if (!value) return 'No settled play yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function PassportFrame({ children }: { children: ReactNode }) {
  return (
    <section id="royal-vip-passport" className="royal-vip" aria-label="Luxury VIP Card with Golden Crown">
      <div className="royal-vip__rail" aria-hidden="true" />
      {children}
    </section>
  );
}

export default function RoyalVipPassport({
  walletAddress,
  network,
  assetLabel,
  loading,
  error,
  member,
  onConnect,
}: RoyalVipPassportProps) {
  const networkLabel = network.trim() || 'Sui network';

  if (loading) {
    return (
      <PassportFrame>
        <div className="royal-vip__loading" role="status" aria-live="polite">
          <div className="royal-vip__loading-top">
            <span className="royal-vip__skeleton royal-vip__skeleton--icon" />
            <div className="royal-vip__loading-copy">
              <span className="royal-vip__skeleton royal-vip__skeleton--short" />
              <span className="royal-vip__skeleton royal-vip__skeleton--long" />
            </div>
          </div>
          <span className="royal-vip__skeleton royal-vip__skeleton--row" />
          <span className="royal-vip__loading-label">Reading the settled leaderboard record…</span>
        </div>
      </PassportFrame>
    );
  }

  if (error) {
    return (
      <PassportFrame>
        <div className="royal-vip__state">
          <div className="royal-vip__state-mark royal-vip__state-mark--error"><AlertTriangle size={19} /></div>
          <div className="royal-vip__state-copy">
            <p className="royal-vip__eyebrow">Luxury VIP Card with Golden Crown / record unavailable</p>
            <h2 id="royal-vip-heading">We couldn’t read your standing.</h2>
            <p className="royal-vip__state-description">{error}</p>
          </div>
          <span className="royal-vip__state-aside">Leaderboard data</span>
        </div>
      </PassportFrame>
    );
  }

  if (!walletAddress) {
    return (
      <PassportFrame>
        <div className="royal-vip__state royal-vip__state--disconnected">
          <div className="royal-vip__state-mark"><WalletCards size={20} /></div>
          <div className="royal-vip__state-copy">
            <p className="royal-vip__eyebrow">Luxury VIP Card with Golden Crown</p>
            <h2 id="royal-vip-heading">Your play, your passport.</h2>
            <p className="royal-vip__state-description">
              Connect a Sui wallet to view the leaderboard record tied to your settled games.
            </p>
          </div>
          <button className="royal-vip__connect" type="button" onClick={onConnect}>
            <WalletCards size={15} aria-hidden="true" />
            Connect wallet
            <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </div>
      </PassportFrame>
    );
  }

  if (!member) {
    return (
      <PassportFrame>
        <div className="royal-vip__state">
          <div className="royal-vip__state-mark"><ShieldCheck size={20} /></div>
          <div className="royal-vip__state-copy">
            <p className="royal-vip__eyebrow">Luxury VIP Card with Golden Crown / {networkLabel}</p>
            <h2 id="royal-vip-heading">No top-100 record yet.</h2>
            <p className="royal-vip__state-description">
              This wallet is not currently listed among the top 100 for {assetLabel}. Its rank and settled-play totals will appear here when it enters that list.
            </p>
          </div>
          <span className="royal-vip__wallet-chip">{shortenAddress(walletAddress)}</span>
        </div>
      </PassportFrame>
    );
  }

  return (
    <PassportFrame>
      <header className="royal-vip__header">
        <div className="royal-vip__identity">
          <span className="royal-vip__crown" aria-hidden="true"><Crown size={21} strokeWidth={1.7} /></span>
          <div>
            <p className="royal-vip__eyebrow">Luxury VIP Card with Golden Crown</p>
            <h2 id="royal-vip-heading">Royal Passport</h2>
          </div>
        </div>
        <div className="royal-vip__record-mark">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>Settled play record</span>
        </div>
      </header>

      <div className="royal-vip__body">
        <div className="royal-vip__profile">
          <div className="royal-vip__profile-meta">
            <span className="royal-vip__micro-label">PLAYER ADDRESS</span>
            <span className="royal-vip__wallet" title={walletAddress}>{shortenAddress(walletAddress)}</span>
          </div>
          <span className="royal-vip__network">{networkLabel}</span>
        </div>

        <div className="royal-vip__rank">
          <span className="royal-vip__rank-icon"><Trophy size={17} aria-hidden="true" /></span>
          <div className="royal-vip__rank-copy">
            <span className="royal-vip__micro-label">LEADERBOARD STANDING</span>
            <strong>Rank <b>#{member.rank}</b></strong>
          </div>
          <span className="royal-vip__rank-context">Current record</span>
        </div>

        <div className="royal-vip__stats" aria-label="Settled play statistics">
          <div className="royal-vip__stat">
            <span className="royal-vip__micro-label">GAMES PLAYED</span>
            <strong>{member.gamesPlayed}</strong>
            <small>{member.wins} wins · {member.winRate}% win rate</small>
          </div>
          <div className="royal-vip__stat">
            <span className="royal-vip__micro-label">TOTAL STAKED</span>
            <strong>{member.totalStaked}</strong>
            <small>{assetLabel} wager volume</small>
          </div>
          <div className="royal-vip__stat royal-vip__stat--payout">
            <span className="royal-vip__micro-label">TOTAL PAYOUT</span>
            <strong>{member.totalPayout}</strong>
            <small>Gross returns · {assetLabel}</small>
          </div>
          <div className="royal-vip__stat">
            <span className="royal-vip__micro-label">BEST PAYOUT</span>
            <strong>{member.bestPayout}</strong>
            <small>Single settled return</small>
          </div>
        </div>
      </div>

      <footer className="royal-vip__footer">
        <div className="royal-vip__last-played">
          <Clock3 size={14} aria-hidden="true" />
          <span>Last settled play</span>
          <strong>{displayDate(member.lastPlayedAt)}</strong>
        </div>
        <p className="royal-vip__disclosure">
          Displayed payouts are gross returns, not profit. This profile display has no attached rewards or tier benefits.
        </p>
      </footer>
    </PassportFrame>
  );
}
