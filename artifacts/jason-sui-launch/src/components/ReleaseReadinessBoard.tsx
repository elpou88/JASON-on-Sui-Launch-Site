import { useEffect, useState } from 'react';
import PracticeGamePack, { type PracticeGameId } from './PracticeGamePack';
import './release-readiness-board.css';

const sourceOnlyGames = [
  { id: 'crash' as const, number: '01', name: 'Crash', note: 'Single-round 2×–5× target' },
  { id: 'sicbo' as const, number: '02', name: 'Sic Bo', note: 'Three-dice total' },
  { id: 'craps' as const, number: '03', name: 'Craps', note: 'Pass line' },
  { id: 'casinoWar' as const, number: '04', name: 'Casino War', note: 'High-card duel' },
  { id: 'dragonTiger' as const, number: '05', name: 'Dragon Tiger', note: 'Rank duel' },
  { id: 'bingo' as const, number: '06', name: 'Bingo', note: 'Four-cell draw' },
  { id: 'darts' as const, number: '07', name: 'Darts', note: 'Target zones' },
  { id: 'threeDoors' as const, number: '08', name: 'Three Doors', note: 'Prize reveal' },
  { id: 'teddyPicker' as const, number: '09', name: 'Teddy Picker', note: 'Capsule pick' },
  { id: 'duckRace' as const, number: '10', name: 'Duck Race', note: 'Solo prediction only' },
];

const releaseGates = [
  'Package published',
  'Required ABI verified',
  'Wallet preview verified',
  'House configured',
];

const contractRequests = [
  {
    id: 'video-poker' as const,
    name: 'Video Poker',
    detail: 'Hold / draw session state and settlement',
  },
  {
    id: 'three-card-poker' as const,
    name: 'Three-Card Poker',
    detail: 'Payout rules and Move settlement',
  },
  {
    id: 'horse-race-pools' as const,
    name: 'Horse-Race Pools',
    detail: 'Shared-pool entry and settlement; distinct from solo Duck Race',
  },
  {
    id: 'battlefield-pvp' as const,
    name: 'Battlefield PvP',
    detail: 'Two-user escrow, turns, timeouts, and claims',
  },
  {
    id: 'tic-tac-toe' as const,
    name: 'Hot and Crosses / Tic-Tac-Toe',
    detail: 'Alternating turns, draws, timeouts, and claims',
  },
  {
    id: 'dominoes' as const,
    name: 'Dominoes',
    detail: 'Hidden hands and fair turn-state handling',
  },
  {
    id: 'hangman' as const,
    name: 'Hangman',
    detail: 'Committed word, guess limits, and settlement',
  },
];

export default function ReleaseReadinessBoard({
  packageVerified,
  network,
}: {
  packageVerified: boolean;
  network: string | null;
}) {
  const [selectedDemo, setSelectedDemo] = useState<PracticeGameId | null>(null);
  useEffect(() => {
    if (!selectedDemo) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById('active-practice-room')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedDemo]);
  return (
    <section
      className="release-board"
      aria-labelledby="release-board-title"
      data-testid="casino-release-readiness-board"
    >
      <header className="release-board__header">
        <div className="release-board__intro">
          <p className="release-board__eyebrow">JASON / SUI · RELEASE DESK</p>
          <h2 id="release-board-title">READINESS<br /><span>BEFORE PLAY.</span></h2>
          <p className="release-board__lede">
            A clear line between source that exists and games that can actually take a wager.
          </p>
        </div>
        <div
          className="release-board__package"
          aria-label={packageVerified
            ? 'Exact reviewed House game package is configured'
            : 'House game package verification is not configured'}
        >
          <div className="release-board__package-orbit release-board__package-orbit--outer" aria-hidden="true" />
          <div className="release-board__package-orbit release-board__package-orbit--inner" aria-hidden="true" />
          <div className="release-board__package-cube" aria-hidden="true">
            <span className="release-board__cube-top" />
            <span className="release-board__cube-left" />
            <span className="release-board__cube-right" />
            <b>MOVE</b>
          </div>
          <span className="release-board__package-label">
            {network ? `${network.toUpperCase()} PACKAGE` : 'TARGET PACKAGE'}
          </span>
          <strong className="release-board__package-state">
            {packageVerified ? 'PACKAGE VERIFIED' : 'VERIFICATION REQUIRED'}
          </strong>
          <span className="release-board__package-caption">
            {packageVerified
              ? '10 game codes · live House checks still apply'
              : '10 game codes · wager controls locked'}
          </span>
        </div>
      </header>

      <div className={`release-board__notice ${packageVerified ? 'is-verified' : ''}`} role="note">
        <span className="release-board__notice-mark" aria-hidden="true">!</span>
        <p>
          <strong>{packageVerified ? 'PACKAGE PIN MATCHED' : 'LOCKED — NOT WAGERABLE'}</strong>
          <span>
            {packageVerified
              ? 'The app package matches the explicitly verified package pin. Each wager remains subject to live House, balance, reserve, and settlement checks.'
              : 'Move source and controls exist for this pack. Wagering stays locked until the exact published package is verified and pinned in app configuration.'}
          </span>
        </p>
      </div>

      <div className="release-board__columns">
        <section className="release-board__source" aria-labelledby="source-pack-title">
          <div className="release-board__section-head">
            <div>
              <p className="release-board__eyebrow">
                {packageVerified ? 'HOUSE GAME PACK / 10' : 'SOURCE-ONLY PACK / 10'}
              </p>
              <h3 id="source-pack-title">{packageVerified ? 'Release checks configured' : 'Awaiting release gates'}</h3>
            </div>
            <span className={`release-board__state-tag ${packageVerified ? 'is-verified' : ''}`}>
              {packageVerified ? 'PACKAGE MATCHED' : 'LOCKED'}
            </span>
          </div>

          <ul className="release-board__game-list">
            {sourceOnlyGames.map((game) => (
              <li className="release-board__game" key={game.number}>
                <span className="release-board__game-number">{game.number}</span>
                <span className="release-board__game-copy">
                  <strong>{game.name}</strong>
                  <small>{game.note}</small>
                </span>
                <button className="release-board__demo-button" type="button" onClick={() => setSelectedDemo(game.id)} aria-label={`Try ${game.name} local practice demo`}>TRY DEMO</button>
                <span className="release-board__lock" aria-label="Locked pending release">LOCKED</span>
              </li>
            ))}
          </ul>

          <div className="release-board__gates">
            <div className="release-board__gates-title">
              <span className="release-board__gate-icon" aria-hidden="true">04</span>
              <div>
                <strong>Release gates</strong>
                <small>All required before wagerability</small>
              </div>
            </div>
            <ul>
              {releaseGates.map((gate, index) => (
                <li key={gate}>
                  <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <span>{gate}</span>
                  <b>{packageVerified ? 'VERIFIED' : 'OPEN'}</b>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="release-board__contracts" aria-labelledby="contract-work-title">
          <div className="release-board__section-head">
            <div>
              <p className="release-board__eyebrow">BACKLOG / CONTRACT WORK</p>
              <h3 id="contract-work-title">Contract backlog</h3>
            </div>
            <span className="release-board__state-tag release-board__state-tag--muted">7 REQUESTS</span>
          </div>
          <p className="release-board__contract-intro">
            Practice rooms below test the game feel only. Online play and wager settlement still need the listed Move work.
          </p>
          <ul className="release-board__request-list">
            {contractRequests.map((request, index) => (
              <li className="release-board__request" key={request.name}>
                <span className="release-board__request-number">{String(index + 1).padStart(2, '0')}</span>
                <span className="release-board__request-copy">
                  <strong>{request.name}</strong>
                  <small>{request.detail}</small>
                </span>
                <button className="release-board__demo-button" type="button" onClick={() => setSelectedDemo(request.id)} aria-label={`Try ${request.name} local practice demo`}>TRY DEMO</button>
                <span className="release-board__request-state">CONTRACT WORK</span>
              </li>
            ))}
          </ul>
          <aside className="release-board__duck-note">
            <span className="release-board__duck-mark" aria-hidden="true">D</span>
            <p><strong>Race types are not interchangeable.</strong> Duck Race is a solo prediction in the source-only pack. Horse-Race Pools would require shared-pool settlement.</p>
          </aside>
        </section>
      </div>
      {selectedDemo && <div id="active-practice-room"><PracticeGamePack key={selectedDemo} gameId={selectedDemo} onClose={() => setSelectedDemo(null)} /></div>}

      <footer className="release-board__footer">
        <span className="release-board__footer-line" aria-hidden="true" />
        <p><strong>WAGERABILITY STATUS</strong><span>Source code is not a release. Settlement clarity comes first.</span></p>
          <span className="release-board__footer-stamp">
            {packageVerified ? 'LIVE HOUSE CHECKS' : 'NO LIVE WAGERS'}
          </span>
      </footer>
    </section>
  );
}
