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

const releaseGateDefinitions = [
  { key: 'package', label: 'Package compatible with local rules' },
  { key: 'abi', label: 'Required ABI independently verified' },
  { key: 'walletPreview', label: 'Controlled wallet preview verified' },
  { key: 'houses', label: 'SUI and JASON Houses configured' },
] as const;

const contractRequests = [
  {
    id: 'video-poker' as const,
    name: 'Video Poker',
    detail: 'Hold / draw session state and settlement',
    status: 'CONTRACT WORK',
  },
  {
    id: 'three-card-poker' as const,
    name: 'Three-Card Poker',
    detail: 'Payout rules and Move settlement',
    status: 'CONTRACT WORK',
  },
  {
    id: 'battlefield-pvp' as const,
    name: 'Battlefield PvP',
    detail: 'Hidden fleets need reviewed circuit proofs and keys',
    status: 'BLOCKED · PROOF SETUP',
  },
  {
    id: 'dominoes' as const,
    name: 'Dominoes',
    detail: 'Private deal, shuffle, and proof keys are missing',
    status: 'BLOCKED · PROOF SETUP',
  },
  {
    id: 'hangman' as const,
    name: 'Hangman',
    detail: 'Word circuit, reviewed keys, and dictionary are missing',
    status: 'BLOCKED · PROOF SETUP',
  },
  {
    id: 'horse-race-pools' as const,
    name: 'Horse-Race Pools',
    detail: 'Shared pool funding and winner settlement',
    status: 'SOURCE ONLY · LOCKED',
  },
  {
    id: 'tic-tac-toe' as const,
    name: 'Tic-Tac-Toe',
    detail: 'Shared board actions and turn validation',
    status: 'SOURCE ONLY · LOCKED',
  },
];

export default function ReleaseReadinessBoard({
  gates,
  wageringEnabled,
  network,
}: {
  gates: {
    package: boolean;
    abi: boolean;
    walletPreview: boolean;
    houses: boolean;
  };
  wageringEnabled: boolean;
  network: string | null;
}) {
  const verifiedGateCount = Object.values(gates).filter(Boolean).length;
  const allGatesVerified = verifiedGateCount === releaseGateDefinitions.length;
  const readyForWagers = allGatesVerified && wageringEnabled;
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
          aria-label={`${verifiedGateCount} of 4 independent release gates are verified`}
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
            {readyForWagers ? 'RELEASE READY' : 'RELEASE LOCKED'}
          </strong>
          <span className="release-board__package-caption">
            {`${verifiedGateCount} / 4 gates verified · ${wageringEnabled ? 'global wager rail enabled' : 'global wager rail locked'}`}
          </span>
        </div>
      </header>

      <div className={`release-board__notice ${readyForWagers ? 'is-verified' : ''}`} role="note">
        <span className="release-board__notice-mark" aria-hidden="true">!</span>
        <p>
          <strong>{readyForWagers ? 'ALL RELEASE GATES PASSED' : 'LOCKED — NOT WAGERABLE'}</strong>
          <span>
            {readyForWagers
              ? 'The package, ABI, wallet preview, Houses, and global wager rail are verified. Live limits, reserve, and settlement checks still apply.'
              : 'The ten games exist in local source. Each release gate is tracked separately; no game is wagerable until every gate and the global wager rail are enabled.'}
          </span>
        </p>
      </div>

      <div className="release-board__columns">
        <section className="release-board__source" aria-labelledby="source-pack-title">
          <div className="release-board__section-head">
            <div>
              <p className="release-board__eyebrow">
                SOURCE IMPLEMENTED / 10
              </p>
              <h3 id="source-pack-title">{readyForWagers ? 'Release gates verified' : 'Awaiting release gates'}</h3>
            </div>
            <span className={`release-board__state-tag ${readyForWagers ? 'is-verified' : ''}`}>
              {readyForWagers ? 'READY' : 'LOCKED'}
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
                <span className="release-board__lock" aria-label={readyForWagers ? 'Ready after release checks' : 'Locked pending release'}>
                  {readyForWagers ? 'READY' : 'LOCKED'}
                </span>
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
              {releaseGateDefinitions.map((gate, index) => (
                <li key={gate.key}>
                  <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <span>{gate.label}</span>
                  <b>{gates[gate.key] ? 'VERIFIED' : 'OPEN'}</b>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="release-board__contracts" aria-labelledby="contract-work-title">
          <div className="release-board__section-head">
            <div>
              <p className="release-board__eyebrow">BACKLOG / 7 GAMES</p>
              <h3 id="contract-work-title">Contract backlog</h3>
            </div>
            <span className="release-board__state-tag release-board__state-tag--muted">7 GAMES</span>
          </div>
          <p className="release-board__contract-intro">
            Five games still need contract work. Two shared games have local source but remain locked pending independent release checks.
          </p>
          <aside className="release-board__duck-note" aria-label="Hidden game privacy status">
            <span className="release-board__duck-mark" aria-hidden="true">!</span>
            <p><strong>Hidden-game proof setup is blocked.</strong> The project has no game circuits, proving keys, trusted-setup records, or reviewed verifying keys. Dominoes also needs a trustless private shuffle and hand-delivery design. Practice screens do not provide private on-chain play.</p>
          </aside>
          <aside className="release-board__duck-note" aria-label="Shared game release status">
            <span className="release-board__duck-mark" aria-hidden="true">S</span>
            <p><strong>Horse-Race Pools and Tic-Tac-Toe are source-only.</strong> Shared-object contract logic and browser rooms are present, but they remain locked until package compatibility, published ABI, and wallet-preview checks pass.</p>
          </aside>
          <ul className="release-board__request-list">
            {contractRequests.map((request, index) => (
              <li className="release-board__request" key={request.name}>
                <span className="release-board__request-number">{String(index + 1).padStart(2, '0')}</span>
                <span className="release-board__request-copy">
                  <strong>{request.name}</strong>
                  <small>{request.detail}</small>
                </span>
                <span className="release-board__request-state">{request.status}</span>
              </li>
            ))}
          </ul>
          <aside className="release-board__duck-note">
            <span className="release-board__duck-mark" aria-hidden="true">D</span>
            <p><strong>Race types are not interchangeable.</strong> Duck Race is a solo prediction in the source-only pack. Horse-Race Pools would require shared-pool settlement.</p>
          </aside>
        </section>
      </div>
      <footer className="release-board__footer">
        <span className="release-board__footer-line" aria-hidden="true" />
        <p><strong>WAGERABILITY STATUS</strong><span>Source code is not a release. Every gate and the global wager control must pass.</span></p>
          <span className="release-board__footer-stamp">
            {readyForWagers ? 'LIVE HOUSE CHECKS' : 'NO LIVE WAGERS'}
          </span>
      </footer>
    </section>
  );
}
