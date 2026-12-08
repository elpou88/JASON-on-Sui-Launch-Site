import { LockKeyhole } from 'lucide-react';
import './casino-upcoming-games.css';
import battlefieldArt from '@/assets/upcoming-games/battlefield.png';
import dominoesArt from '@/assets/upcoming-games/dominoes.png';
import hangmanArt from '@/assets/upcoming-games/hangman.png';

const upcomingGames = [
  { name: 'Battlefield', format: 'Hidden-fleet match', category: 'CONTRACT BACKLOG / 01', artSrc: battlefieldArt },
  { name: 'Dominoes', format: 'Private-hand table', category: 'CONTRACT BACKLOG / 02', artSrc: dominoesArt },
  { name: 'Hangman', format: 'Committed-word game', category: 'CONTRACT BACKLOG / 03', artSrc: hangmanArt },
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
          <span className="modern-eyebrow">3 GAMES IN DEVELOPMENT</span>
          <h2 id="casino-upcoming-games-title">The next<br /><em>tables.</em></h2>
        </div>
        <div className="casino-modern-section-copy">
          <p>These rooms are in contract development. They will appear on the floor only after their contracts and release checks are complete.</p>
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
              src={game.artSrc}
              alt=""
              loading="lazy"
              draggable="false"
            />
            <span className="modern-card-number">{String(index + 1).padStart(2, '0')}</span>
            <span className="modern-card-icon" aria-hidden="true"><LockKeyhole size={16} /></span>
            <span className="modern-card-info">
              <small>{game.category} · {game.format}</small>
              <strong>{game.name}</strong>
              <em>IN DEVELOPMENT <LockKeyhole size={12} /></em>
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
