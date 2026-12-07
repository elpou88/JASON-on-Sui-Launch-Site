import { LockKeyhole } from 'lucide-react';
import './casino-upcoming-games.css';
import sicboArt from '@/assets/upcoming-games/sicbo.png';
import crapsArt from '@/assets/upcoming-games/craps.png';
import warArt from '@/assets/upcoming-games/war.png';
import dragonTigerArt from '@/assets/upcoming-games/dragon-tiger.png';
import bingoArt from '@/assets/upcoming-games/bingo.png';
import dartsArt from '@/assets/upcoming-games/darts.png';
import threeDoorsArt from '@/assets/upcoming-games/three-doors.png';
import teddyPickerArt from '@/assets/upcoming-games/teddy-picker.png';
import duckRaceArt from '@/assets/upcoming-games/duck-race.png';
import videoPokerArt from '@/assets/upcoming-games/video-poker.png';
import threeCardPokerArt from '@/assets/upcoming-games/three-card-poker.png';
import battlefieldArt from '@/assets/upcoming-games/battlefield.png';
import dominoesArt from '@/assets/upcoming-games/dominoes.png';
import hangmanArt from '@/assets/upcoming-games/hangman.png';

const upcomingGames = [
  { name: 'Crash', format: 'Cash-out run', category: 'HOUSE PACK / 01', artSrc: `${import.meta.env.BASE_URL}jason-casino-crash.png` },
  { name: 'Sic Bo', format: 'Three-dice table', category: 'HOUSE PACK / 02', artSrc: sicboArt },
  { name: 'Craps', format: 'Pass-line table', category: 'HOUSE PACK / 03', artSrc: crapsArt },
  { name: 'Casino War', format: 'High-card duel', category: 'HOUSE PACK / 04', artSrc: warArt },
  { name: 'Dragon Tiger', format: 'Rank duel', category: 'HOUSE PACK / 05', artSrc: dragonTigerArt },
  { name: 'Bingo', format: 'Four-cell draw', category: 'HOUSE PACK / 06', artSrc: bingoArt },
  { name: 'Darts', format: 'Target zones', category: 'HOUSE PACK / 07', artSrc: dartsArt },
  { name: 'Three Doors', format: 'Prize reveal', category: 'HOUSE PACK / 08', artSrc: threeDoorsArt },
  { name: 'Teddy Picker', format: 'Capsule pick', category: 'HOUSE PACK / 09', artSrc: teddyPickerArt },
  { name: 'Duck Race', format: 'Solo lane race', category: 'HOUSE PACK / 10', artSrc: duckRaceArt },
  { name: 'Video Poker', format: 'Hold and draw', category: 'CONTRACT WORK / 11', artSrc: videoPokerArt },
  { name: 'Three-Card Poker', format: 'Three-card hand', category: 'CONTRACT WORK / 12', artSrc: threeCardPokerArt },
  { name: 'Battlefield', format: 'Hidden-fleet match', category: 'CONTRACT WORK / 13', artSrc: battlefieldArt },
  { name: 'Dominoes', format: 'Private-hand table', category: 'CONTRACT WORK / 14', artSrc: dominoesArt },
  { name: 'Hangman', format: 'Committed-word game', category: 'CONTRACT WORK / 15', artSrc: hangmanArt },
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
