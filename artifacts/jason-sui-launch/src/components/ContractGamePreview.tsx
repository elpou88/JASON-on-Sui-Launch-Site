import './contract-game-preview.css';

export type ContractGameId =
  | 'video-poker'
  | 'three-card-poker'
  | 'horse-race-pools'
  | 'battlefield-pvp'
  | 'tic-tac-toe'
  | 'dominoes'
  | 'hangman';

interface ContractGamePreviewProps {
  gameId: ContractGameId;
  className?: string;
}

const gamePreviews: Record<ContractGameId, {
  name: string;
  index: string;
  concept: string;
  requirement: string;
  motif: string;
  motifLabel: string;
}> = {
  'video-poker': {
    name: 'Video Poker',
    index: '01',
    concept: 'A solo poker room built around a hand that continues through a hold-and-draw session.',
    requirement: 'A session-aware Move contract for hold choices, draw state, and final settlement.',
    motif: 'cards',
    motifLabel: 'Layered hand motif',
  },
  'three-card-poker': {
    name: 'Three-Card Poker',
    index: '02',
    concept: 'A compact poker table centered on a three-card hand and a defined payout schedule.',
    requirement: 'Contract-defined payout rules and Move settlement for the three-card hand.',
    motif: 'trio',
    motifLabel: 'Three-card motif',
  },
  'horse-race-pools': {
    name: 'Horse-Race Pools',
    index: '03',
    concept: 'A shared race pool where multiple entries resolve against the same event.',
    requirement: 'Shared-pool accounting and settlement in Move. This is distinct from Duck Race, which is a solo prediction.',
    motif: 'lanes',
    motifLabel: 'Shared-pool lanes motif',
  },
  'battlefield-pvp': {
    name: 'Battlefield PvP',
    index: '04',
    concept: 'A head-to-head room for two players, with a contract-governed match lifecycle.',
    requirement: 'Two-user escrow, turn progression, timeout handling, and claim settlement in Move.',
    motif: 'versus',
    motifLabel: 'Two-party escrow motif',
  },
  'tic-tac-toe': {
    name: 'Hot and Crosses / Tic-Tac-Toe',
    index: '05',
    concept: 'A two-player turn-based room for a small, shared board.',
    requirement: 'Alternating turns, draw detection, timeouts, and claims enforced by contract.',
    motif: 'grid',
    motifLabel: 'Unplayed board motif',
  },
  dominoes: {
    name: 'Dominoes',
    index: '06',
    concept: 'A turn-based table where each player’s hand stays private during play.',
    requirement: 'Move state that protects hidden hands while preserving fair turn-state verification.',
    motif: 'tiles',
    motifLabel: 'Private hand motif',
  },
  hangman: {
    name: 'Hangman',
    index: '07',
    concept: 'A word-guessing room where the answer must remain private until the round is resolved.',
    requirement: 'A committed secret word, bounded guesses, and contract-defined settlement.',
    motif: 'commit',
    motifLabel: 'Word commitment motif',
  },
};

function PreviewArtwork({ motif, label }: { motif: string; label: string }) {
  return (
    <div className={`contract-preview__art contract-preview__art--${motif}`} role="img" aria-label={label}>
      <div className="contract-preview__art-floor" aria-hidden="true" />
      {motif === 'cards' && (
        <div className="contract-preview__card-stack" aria-hidden="true">
          <i /><i /><i /><i /><i />
        </div>
      )}
      {motif === 'trio' && (
        <div className="contract-preview__trio" aria-hidden="true">
          <i /><i /><i />
        </div>
      )}
      {motif === 'lanes' && (
        <div className="contract-preview__pool-lanes" aria-hidden="true">
          <i /><i /><i /><span />
        </div>
      )}
      {motif === 'versus' && (
        <div className="contract-preview__versus" aria-hidden="true">
          <i /><b /><i />
        </div>
      )}
      {motif === 'grid' && (
        <div className="contract-preview__empty-grid" aria-hidden="true">
          {Array.from({ length: 9 }, (_, index) => <i key={index} />)}
        </div>
      )}
      {motif === 'tiles' && (
        <div className="contract-preview__tile-stack" aria-hidden="true">
          <i /><i /><i /><i />
        </div>
      )}
      {motif === 'commit' && (
        <div className="contract-preview__commit-mark" aria-hidden="true">
          <i /><b /><span />
        </div>
      )}
      <span className="contract-preview__art-caption" aria-hidden="true">CONCEPT ONLY · NO GAME STATE</span>
    </div>
  );
}

export default function ContractGamePreview({ gameId, className = '' }: ContractGamePreviewProps) {
  const game = gamePreviews[gameId];

  return (
    <section className={`contract-preview ${className}`.trim()} aria-labelledby={`contract-preview-title-${gameId}`}>
      <header className="contract-preview__header">
        <div>
          <p className="contract-preview__eyebrow">CONTRACT WORK / {game.index}</p>
          <h2 id={`contract-preview-title-${gameId}`}>{game.name}</h2>
        </div>
        <span className="contract-preview__status">NOT IMPLEMENTED</span>
      </header>

      <PreviewArtwork motif={game.motif} label={game.motifLabel} />

      <div className="contract-preview__copy">
        <div className="contract-preview__concept">
          <span className="contract-preview__label">ROOM CONCEPT</span>
          <p>{game.concept}</p>
        </div>
        <div className="contract-preview__requirement">
          <span className="contract-preview__label">CONTRACT REQUIREMENT</span>
          <p>{game.requirement}</p>
        </div>
      </div>

      <p className="contract-preview__locked-note">
        <span aria-hidden="true" />
        This game is not implemented and cannot accept wagers.
      </p>
    </section>
  );
}
