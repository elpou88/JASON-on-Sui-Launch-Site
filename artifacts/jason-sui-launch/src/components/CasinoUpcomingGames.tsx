import { LockKeyhole } from 'lucide-react';
import './casino-upcoming-games.css';

const upcomingGames = [
  { name: 'Crash', format: 'Cash-out run', category: 'HOUSE PACK / 01', art: 'jason-casino-crash.png' },
  { name: 'Sic Bo', format: 'Three-dice table', category: 'HOUSE PACK / 02', art: 'jason-casino-dice.png' },
  { name: 'Craps', format: 'Pass-line table', category: 'HOUSE PACK / 03', art: 'jason-casino-dice.png' },
  { name: 'Casino War', format: 'High-card duel', category: 'HOUSE PACK / 04', art: 'jason-casino-blackjack.png' },
  { name: 'Dragon Tiger', format: 'Rank duel', category: 'HOUSE PACK / 05', art: 'jason-casino-baccarat.png' },
  { name: 'Bingo', format: 'Four-cell draw', category: 'HOUSE PACK / 06', art: 'jason-casino-keno.png' },
  { name: 'Darts', format: 'Target zones', category: 'HOUSE PACK / 07', art: 'jason-casino-plinko.png' },
  { name: 'Three Doors', format: 'Prize reveal', category: 'HOUSE PACK / 08', art: 'jason-casino-jackpot.png' },
  { name: 'Teddy Picker', format: 'Capsule pick', category: 'HOUSE PACK / 09', art: 'jason-casino-jackpot.png' },
  { name: 'Duck Race', format: 'Solo lane race', category: 'HOUSE PACK / 10', art: 'jason-casino-crash.png' },
  { name: 'Video Poker', format: 'Hold and draw', category: 'CONTRACT WORK / 11', art: 'jason-casino-poker.png' },
  { name: 'Three-Card Poker', format: 'Three-card hand', category: 'CONTRACT WORK / 12', art: 'jason-casino-baccarat.png' },
  { name: 'Battlefield', format: 'Hidden-fleet match', category: 'CONTRACT WORK / 13', art: 'jason-casino-blackjack.png' },
  { name: 'Dominoes', format: 'Private-hand table', category: 'CONTRACT WORK / 14', art: 'jason-casino-dice.png' },
  { name: 'Hangman', format: 'Committed-word game', category: 'CONTRACT WORK / 15', art: 'jason-casino-keno.png' },
];

export default function CasinoUpcomingGames() {
  return (
    <section
      id="new-games"
      className="casino-upcoming-games"
      aria-labelledby="casino-upcoming-games-title"
      data-testid="casino-upcoming-games"
    >
      <div className="casino-modern-section-heading">
        <div>
          <span className="modern-eyebrow">15 NEW GAME ROOMS</span>
          <h2 id="casino-upcoming-games-title">Ready for<br /><em>their release.</em></h2>
        </div>
        <div className="casino-modern-section-copy">
          <p>Casino-style game cards are prepared here. They will open when their real contracts and release checks are complete.</p>
        </div>
      </div>
      <div className="casino-modern-game-grid casino-upcoming-games__grid">
        {upcomingGames.map((game, index) => (
          <article
            key={game.name}
            className={`casino-modern-game-card casino-upcoming-game-card modern-game-card-upcoming-${index + 1}`}
            aria-label={`${game.name}, not yet released`}
            data-testid={`upcoming-game-${index + 1}`}
          >
            <img
              src={`${import.meta.env.BASE_URL}${game.art}`}
              alt=""
              loading="lazy"
              draggable="false"
            />
            <span className="modern-card-number">{String(index + 1).padStart(2, '0')}</span>
            <span className="modern-card-icon" aria-hidden="true"><LockKeyhole size={16} /></span>
            <span className="modern-card-info">
              <small>{game.category} · {game.format}</small>
              <strong>{game.name}</strong>
              <em>COMING SOON <LockKeyhole size={12} /></em>
            </span>
          </article>
        ))}
      </div>
      <p className="casino-upcoming-games__note">
        Horse-Race Pools and Tic-Tac-Toe remain in the separate Shared Games room.
      </p>
    </section>
  );
}
