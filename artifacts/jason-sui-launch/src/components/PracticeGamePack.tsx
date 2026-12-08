import { useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, RotateCcw, ShieldAlert, Sparkles } from 'lucide-react';
import './practice-game-pack.css';

export type PracticeGameId =
  | 'crash'
  | 'sicbo'
  | 'craps'
  | 'casinoWar'
  | 'dragonTiger'
  | 'bingo'
  | 'darts'
  | 'threeDoors'
  | 'teddyPicker'
  | 'duckRace'
  | 'video-poker'
  | 'three-card-poker'
  | 'horse-race-pools'
  | 'battlefield-pvp'
  | 'tic-tac-toe'
  | 'dominoes'
  | 'hangman';

const practiceGameInfo: Record<PracticeGameId, { title: string; category: string; description: string; object: string }> = {
  crash: { title: 'Crash', category: 'HOUSE PACK / 01', description: 'Set a pretend cash-out target and see whether the local demo signal clears it.', object: '📈' },
  sicbo: { title: 'Sic Bo', category: 'HOUSE PACK / 02', description: 'Call low or high, then roll three local demo dice.', object: '🎲' },
  craps: { title: 'Craps', category: 'HOUSE PACK / 03', description: 'Learn the pass-line sequence: come-out, point, and seven-out.', object: '🎲' },
  casinoWar: { title: 'Casino War', category: 'HOUSE PACK / 04', description: 'Choose a side, then compare two locally dealt cards.', object: '🂡' },
  dragonTiger: { title: 'Dragon Tiger', category: 'HOUSE PACK / 05', description: 'Back Dragon or Tiger and reveal a local rank duel.', object: '🐉' },
  bingo: { title: 'Bingo', category: 'HOUSE PACK / 06', description: 'Mark one of four cells and draw a local demo cell.', object: '▦' },
  darts: { title: 'Darts', category: 'HOUSE PACK / 07', description: 'Call a target zone, then reveal where the local dart lands.', object: '🎯' },
  threeDoors: { title: 'Three Doors', category: 'HOUSE PACK / 08', description: 'Choose a door and reveal the demo prize location.', object: '🚪' },
  teddyPicker: { title: 'Teddy Picker', category: 'HOUSE PACK / 09', description: 'Pick a capsule and reveal one of the fixed demo prize tiers.', object: '🧸' },
  duckRace: { title: 'Duck Race', category: 'HOUSE PACK / 10', description: 'Choose a lane and run a solo local race. No shared pool is simulated.', object: '🦆' },
  'video-poker': { title: 'Video Poker', category: 'CONTRACT BACKLOG / 01', description: 'Deal five cards, hold the ones you like, then draw replacements.', object: '🂠' },
  'three-card-poker': { title: 'Three-Card Poker', category: 'CONTRACT BACKLOG / 02', description: 'Play or fold after seeing your three-card hand; compare hands locally.', object: '🂱' },
  'horse-race-pools': { title: 'Horse-Race Pools', category: 'SOURCE-ONLY SHARED GAME', description: 'Local practice race only. Shared wallet pools are shown separately and remain release-gated.', object: '🐎' },
  'battlefield-pvp': { title: 'Battlefield PvP', category: 'CONTRACT BACKLOG / 04', description: 'A two-player, same-device hot-seat prototype. Online rooms are not connected.', object: '⚔️' },
  'tic-tac-toe': { title: 'Tic-Tac-Toe', category: 'SOURCE-ONLY SHARED GAME', description: 'Local practice match only. The two-wallet room is separate and remains release-gated.', object: '✕' },
  dominoes: { title: 'Dominoes', category: 'CONTRACT BACKLOG / 06', description: 'A two-player draw-and-match round. Pass the device between turns.', object: '🁣' },
  hangman: { title: 'Hangman', category: 'CONTRACT BACKLOG / 07', description: 'Guess the hidden practice word before you run out of tries.', object: 'A–Z' },
};

const randomInt = (max: number) => Math.floor(Math.random() * max);

type Card = { rank: number; suit: string };
const suits = ['♠', '♥', '♦', '♣'];
const rankNames: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const cardLabel = (card: Card) => `${rankNames[card.rank] || card.rank}${card.suit}`;
const newDeck = () => {
  const deck = Array.from({ length: 52 }, (_, index) => ({
    rank: (index % 13) + 2,
    suit: suits[Math.floor(index / 13)],
  }));
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const swap = randomInt(index + 1);
    [deck[index], deck[swap]] = [deck[swap], deck[index]];
  }
  return deck;
};

function fiveCardRank(hand: Card[]) {
  const values = hand.map((card) => card.rank).sort((a, b) => a - b);
  const counts = new Map<number, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  const groups = [...counts.values()].sort((a, b) => b - a);
  const flush = hand.every((card) => card.suit === hand[0]?.suit);
  const straight = values[4] - values[0] === 4 && new Set(values).size === 5
    || values.join(',') === '2,3,4,5,14';
  if (flush && straight) return 'Straight flush';
  if (groups[0] === 4) return 'Four of a kind';
  if (groups[0] === 3 && groups[1] === 2) return 'Full house';
  if (flush) return 'Flush';
  if (straight) return 'Straight';
  if (groups[0] === 3) return 'Three of a kind';
  if (groups[0] === 2 && groups[1] === 2) return 'Two pair';
  if (groups[0] === 2) {
    const pair = [...counts.entries()].find(([, count]) => count === 2)?.[0] || 0;
    return pair >= 11 ? 'Jacks or better' : 'One pair';
  }
  return 'High card';
}

function threeCardRank(hand: Card[]) {
  const values = hand.map((card) => card.rank).sort((a, b) => a - b);
  const counts = new Map<number, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  const groups = [...counts.values()].sort((a, b) => b - a);
  const flush = hand.every((card) => card.suit === hand[0]?.suit);
  const straight = values[2] - values[0] === 2 && new Set(values).size === 3
    || values.join(',') === '2,3,14';
  if (flush && straight) return { label: 'Straight flush', score: 6 };
  if (groups[0] === 3) return { label: 'Three of a kind', score: 5 };
  if (straight) return { label: 'Straight', score: 4 };
  if (flush) return { label: 'Flush', score: 3 };
  if (groups[0] === 2) return { label: 'Pair', score: 2 };
  return { label: 'High card', score: 1 };
}

function PracticeRoomShell({
  gameId,
  onClose,
  children,
}: {
  gameId: PracticeGameId;
  onClose: () => void;
  children: ReactNode;
}) {
  const info = practiceGameInfo[gameId];
  return (
    <section className={`practice-room practice-room--${gameId}`} aria-label={`${info.title} practice room`} data-testid={`practice-room-${gameId}`}>
      <header className="practice-room__header">
        <div>
          <span className="practice-room__eyebrow">{info.category}</span>
          <h3>{info.title}<i> / PRACTICE</i></h3>
          <p>{info.description}</p>
        </div>
        <button className="practice-room__close" type="button" onClick={onClose}>
          <ArrowLeft size={14} /> Back to game status
        </button>
      </header>
      <div className="practice-room__body">
        <DemoArt gameId={gameId} />
        <div className="practice-room__play">{children}</div>
      </div>
      <footer className="practice-room__disclaimer">
        <ShieldAlert size={15} />
        <span><strong>LOCAL PRACTICE ONLY</strong> — no wallet, tokens, wagers, pooled users, or on-chain randomness. Hidden-game state lives in this browser and is visible to the device owner; it is not private online play.</span>
      </footer>
    </section>
  );
}

function DemoArt({ gameId }: { gameId: PracticeGameId }) {
  const info = practiceGameInfo[gameId];
  return (
    <div className={`practice-art practice-art--${gameId}`} role="img" aria-label={`${info.title} dimensional practice artwork`}>
      <span className="practice-art__orbit practice-art__orbit--one" />
      <span className="practice-art__orbit practice-art__orbit--two" />
      {gameId === 'teddyPicker' ? (
        <div className="practice-art__machine">
          <span className="practice-art__machine-top">JASON PRIZE ARCADE</span>
          <div className="practice-art__machine-window">
            <span className="practice-art__bear">🧸</span>
            <span className="practice-art__bear">🐻</span>
            <span className="practice-art__bear">🧸</span>
          </div>
          <div className="practice-art__prizes"><b>MEME PRIZES</b><span>★</span><span>♦</span><span>✦</span></div>
          <div className="practice-art__machine-base"><i /><i /><i /></div>
        </div>
      ) : gameId === 'horse-race-pools' || gameId === 'duckRace' ? (
        <div className="practice-art__track">
          {['01', '02', '03', '04'].map((lane, index) => (
            <div className="practice-art__lane" key={lane}><small>{lane}</small><span style={{ '--lane': index } as CSSProperties}>{gameId === 'duckRace' ? '🦆' : '🐎'}</span></div>
          ))}
          <b>FINISH</b>
        </div>
      ) : gameId === 'video-poker' || gameId === 'three-card-poker' || gameId === 'casinoWar' || gameId === 'dragonTiger' ? (
        <div className="practice-art__cards" aria-hidden="true"><i>J</i><i>A</i><i>K</i></div>
      ) : gameId === 'sicbo' || gameId === 'craps' ? (
        <div className="practice-art__dice" aria-hidden="true"><i>⚄</i><i>⚂</i><i>⚅</i></div>
      ) : gameId === 'battlefield-pvp' ? (
        <div className="practice-art__battle" aria-hidden="true"><i>✦</i><b>VS</b><i>✦</i></div>
      ) : gameId === 'tic-tac-toe' ? (
        <div className="practice-art__grid" aria-hidden="true">{['×', '', '○', '', '×', '', '○', '', '×'].map((cell, index) => <i key={index}>{cell}</i>)}</div>
      ) : gameId === 'dominoes' ? (
        <div className="practice-art__domino" aria-hidden="true"><i>••<b />•</i><i>•<b />••</i><i>••<b />••</i></div>
      ) : gameId === 'hangman' ? (
        <div className="practice-art__word" aria-hidden="true"><i>J</i><i>A</i><i>S</i><i>O</i><i>N</i></div>
      ) : (
        <div className="practice-art__hero-object" aria-hidden="true">{info.object}</div>
      )}
      <span className="practice-art__floor" />
      <span className="practice-art__art-tag"><Sparkles size={11} /> 3D-STYLE ROOM ART</span>
    </div>
  );
}

function ResultCard({ title, detail, won }: { title: string; detail: string; won?: boolean }) {
  return (
    <div className={`practice-result ${won === undefined ? '' : won ? 'is-win' : 'is-loss'}`} aria-live="polite">
      <strong>{title}</strong><span>{detail}</span>
    </div>
  );
}

function SourceGamePractice({ gameId }: { gameId: PracticeGameId }) {
  const choicesByGame: Partial<Record<PracticeGameId, string[]>> = {
    crash: ['2×', '3×', '4×', '5×'],
    sicbo: ['LOW', 'HIGH'],
    craps: ['PASS LINE'],
    casinoWar: ['PLAYER', 'HOUSE'],
    dragonTiger: ['DRAGON', 'TIGER'],
    bingo: ['CELL A', 'CELL B', 'CELL C', 'CELL D'],
    darts: ['BULL', 'TRIPLE 20', 'TRIPLE 19', 'OUTER RING'],
    threeDoors: ['DOOR A', 'DOOR B', 'DOOR C'],
    teddyPicker: ['CAPSULE 01', 'CAPSULE 02', 'CAPSULE 03', 'CAPSULE 04'],
    duckRace: ['DUCK 01', 'DUCK 02', 'DUCK 03', 'DUCK 04'],
  };
  const choices = choicesByGame[gameId] || [];
  const [choice, setChoice] = useState(0);
  const [result, setResult] = useState<{ title: string; detail: string; won?: boolean } | null>(null);
  const label = choices[choice] || choices[0] || 'PLAY';

  const play = () => {
    let title = 'Demo complete';
    let detail = 'The local practice round has ended.';
    let won: boolean | undefined;
    if (gameId === 'crash') {
      const target = choice + 2;
      const signal = randomInt(100) + 1;
      const crashAt = 100 / signal;
      won = signal <= Math.floor(100 / target);
      title = won ? `Cashed out at ${target}×` : `Signal ${signal}/100 · ${crashAt.toFixed(2)}×`;
      detail = `Local demo signal ${signal}/100 ${won ? 'cleared' : 'missed'} your ${target}× target.`;
    } else if (gameId === 'sicbo') {
      const dice = [randomInt(6) + 1, randomInt(6) + 1, randomInt(6) + 1];
      const total = dice.reduce((sum, die) => sum + die, 0);
      const triple = dice[0] === dice[1] && dice[1] === dice[2];
      const isLow = total >= 4 && total <= 10 && !triple;
      const isHigh = total >= 11 && total <= 17 && !triple;
      won = choice === 0 ? isLow : isHigh;
      title = `${dice.join(' · ')}  /  TOTAL ${total}`;
      detail = triple ? 'Triple: neither side wins this practice round.' : `${isLow ? 'LOW' : 'HIGH'} was drawn. ${won ? 'Your call matched.' : 'Your call did not match.'}`;
    } else if (gameId === 'craps') {
      const comeOut = [randomInt(6) + 1, randomInt(6) + 1];
      const opening = comeOut[0] + comeOut[1];
      if (opening === 7 || opening === 11) {
        won = true;
        title = `Come-out ${opening} · PASS LINE`;
        detail = 'Natural on the come-out roll.';
      } else if (opening === 2 || opening === 3 || opening === 12) {
        won = false;
        title = `Come-out ${opening} · CRAPS`;
        detail = 'The pass line loses on 2, 3, or 12.';
      } else {
        let roll = 0;
        let pointRolls = 0;
        do {
          roll = randomInt(6) + 1 + randomInt(6) + 1;
          pointRolls += 1;
        } while (roll !== opening && roll !== 7 && pointRolls < 32);
        const cappedOut = roll !== opening && roll !== 7 && pointRolls === 32;
        won = roll === opening;
        title = `Point ${opening} · ${cappedOut ? '32-ROLL CAP' : roll === 7 ? 'SEVEN-OUT' : `REPEATED ON ROLL ${pointRolls}`}`;
        detail = won
          ? 'The point repeated before a seven.'
          : cappedOut
            ? 'The 32-roll contract cap was reached; the round is settled as a loss.'
            : 'The seven came before the point.';
      }
    } else if (gameId === 'casinoWar' || gameId === 'dragonTiger') {
      const left = randomInt(13) + 1;
      const right = randomInt(13) + 1;
      const leftValue = left === 1 ? 14 : left;
      const rightValue = right === 1 ? 14 : right;
      const leftName = gameId === 'casinoWar' ? 'PLAYER' : 'DRAGON';
      const rightName = gameId === 'casinoWar' ? 'HOUSE' : 'TIGER';
      const pickedLeft = choice === 0;
      const picked = pickedLeft ? leftValue : rightValue;
      const opposing = pickedLeft ? rightValue : leftValue;
      const rankLabel = (rank: number) => ['?', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][rank] || String(rank);
      won = left === right ? undefined : picked > opposing;
      title = `${leftName} ${rankLabel(left)}  ·  ${rightName} ${rankLabel(right)}`;
      detail = won === undefined ? 'Tie: push in the practice rules.' : won ? `${pickedLeft ? leftName : rightName} wins the rank duel.` : `${pickedLeft ? rightName : leftName} wins the rank duel.`;
    } else if (gameId === 'bingo') {
      const draw = randomInt(4);
      won = draw === choice;
      title = `DRAW: CELL ${String.fromCharCode(65 + draw)}`;
      detail = won ? 'Your marked cell matched the draw.' : `${label} did not match the drawn cell.`;
    } else if (gameId === 'darts') {
      const hit = randomInt(4);
      won = hit === choice;
      title = `HIT: ${choices[hit]}`;
      detail = won ? 'The local dart hit the zone you called.' : 'The local dart landed in another zone.';
    } else if (gameId === 'threeDoors') {
      const prizeDoor = randomInt(3);
      won = prizeDoor === choice;
      title = `PRIZE BEHIND DOOR ${String.fromCharCode(65 + prizeDoor)}`;
      detail = won ? 'You found the prize door in this demo.' : 'This door was empty in the demo.';
    } else if (gameId === 'teddyPicker') {
      const roll = randomInt(100);
      const tier = roll < 35 ? 'EMPTY' : roll < 65 ? 'STANDARD' : roll < 85 ? 'RARE' : roll < 95 ? 'PREMIUM' : 'LEGENDARY';
      const bears: Record<string, string> = { EMPTY: 'The bear waves hello—no prize in this capsule.', STANDARD: 'Mini Jason plush unlocked.', RARE: 'Chrome Driver bear unlocked.', PREMIUM: 'Neon Night bear unlocked.', LEGENDARY: 'Golden Jason bear unlocked.' };
      won = tier !== 'EMPTY';
      title = `${label}  /  ${tier}`;
      detail = bears[tier];
    } else if (gameId === 'duckRace') {
      const winner = randomInt(4);
      won = winner === choice;
      title = `DUCK ${String(winner + 1).padStart(2, '0')} TAKES THE LINE`;
      detail = won ? 'Your duck won this local solo race.' : 'Your duck finished behind the demo winner.';
    }
    setResult({ title, detail, won });
  };

  return (
    <div className="practice-controls">
      <p className="practice-controls__label">MAKE YOUR PRACTICE PICK</p>
      <div className="practice-choice-grid">
        {choices.map((item, index) => (
          <button key={item} className={`practice-choice ${index === choice ? 'is-selected' : ''}`} type="button" aria-pressed={index === choice} onClick={() => { setChoice(index); setResult(null); }}>
            {item}
          </button>
        ))}
      </div>
      <button className="practice-primary" type="button" onClick={play}>RUN LOCAL DEMO ROUND</button>
      {result && <ResultCard {...result} />}
      {gameId === 'teddyPicker' && <p className="practice-footnote">Fixed demo tiers: 35% empty · 30% standard · 20% rare · 10% premium · 5% legendary. No token value.</p>}
      {gameId === 'duckRace' && <p className="practice-footnote">Four equal demo lanes. This is not a shared horse-race or duck-race pool.</p>}
    </div>
  );
}

function VideoPokerPractice() {
  const [phase, setPhase] = useState<'ready' | 'hold' | 'done'>('ready');
  const [hand, setHand] = useState<Card[]>([]);
  const [held, setHeld] = useState<number[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const [asset, setAsset] = useState<'SUI' | 'JASON'>('SUI');
  const [stake, setStake] = useState('1');
  const numericStake = Number(stake);
  const validStake = Number.isFinite(numericStake) && numericStake > 0;
  const maxReturn = validStake ? numericStake * 3.13 : 0;
  const feeAmount = validStake ? numericStake * 0.025 : 0;
  const reserveNeeded = maxReturn + feeAmount;
  const paytable: Array<[string, string]> = [
    ['Royal / Straight Flush / 4K', '3.13x'],
    ['Full House', '3.00x'],
    ['Flush / Straight', '2.81x'],
    ['Three of a Kind', '2.63x'],
    ['Two Pair', '2.00x'],
    ['Jacks or Better', '1.25x'],
  ];
  const deal = () => {
    setHand(newDeck().slice(0, 5));
    setHeld([]);
    setResult(null);
    setPhase('hold');
  };
  const draw = () => {
    const deck = newDeck().filter((card) => !hand.some((heldCard) => heldCard.rank === card.rank && heldCard.suit === card.suit));
    let nextCard = 0;
    const nextHand = hand.map((card, index) => {
      if (held.includes(index)) return card;
      const replacement = deck[nextCard];
      nextCard += 1;
      return replacement;
    });
    setHand(nextHand);
    setResult(fiveCardRank(nextHand));
    setPhase('done');
  };
  return (
    <div className="practice-controls">
      <p className="practice-controls__label">{phase === 'ready' ? 'VIDEO POKER · SUI / JASON PREVIEW' : phase === 'hold' ? 'TAP CARDS TO HOLD' : 'FINAL HAND'}</p>
      <div className="practice-action-row">
        {(['SUI', 'JASON'] as const).map((coin) => (
          <button key={coin} type="button" className={asset === coin ? 'practice-primary' : 'practice-secondary'} onClick={() => setAsset(coin)}>
            {coin} RAIL
          </button>
        ))}
        <input
          type="number"
          min="0.1"
          step="0.1"
          value={stake}
          onChange={(e) => setStake(e.target.value)}
          aria-label="Video Poker preview stake"
          className="practice-secondary"
          style={{ width: '96px', textAlign: 'center' }}
        />
      </div>
      <div className="practice-card-row">
        {hand.map((card, index) => <button type="button" key={`${card.rank}-${card.suit}`} className={`practice-playing-card ${card.suit === '♥' || card.suit === '♦' ? 'is-red' : ''} ${held.includes(index) ? 'is-held' : ''}`} onClick={() => setHeld((current) => current.includes(index) ? current.filter((item) => item !== index) : [...current, index])} disabled={phase !== 'hold'} aria-pressed={held.includes(index)}><b>{rankNames[card.rank] || card.rank}</b><span>{card.suit}</span>{phase === 'hold' && <small>{held.includes(index) ? 'HELD' : 'HOLD?'}</small>}</button>)}
      </div>
      <button className="practice-primary" type="button" onClick={phase === 'hold' ? draw : deal}>{phase === 'hold' ? 'DRAW NEW CARDS (PRACTICE)' : phase === 'done' ? 'DEAL NEXT HAND' : 'DEAL FIVE CARDS (PRACTICE)'}</button>
      <button className="practice-secondary" type="button" disabled>ON-CHAIN {asset} DEAL LOCKED (PENDING TESTNET ABI REVIEW)</button>
      {result && <ResultCard title={result} detail={`Practice hand complete · On-chain ${asset} max gross return ${maxReturn.toFixed(3)} ${asset} (2.5% fee ${feeAmount.toFixed(3)} ${asset}, bank reserve ${reserveNeeded.toFixed(3)} ${asset}).`} />}
      <div className="practice-footnote">
        <strong>Bounded Paytable (poker_draft · ~78.43% optimal gross RTP):</strong>{' '}
        {paytable.map(([label, mult]) => `${label} ${mult}`).join(' · ')}
      </div>
    </div>
  );
}

function ThreeCardPokerPractice() {
  const [player, setPlayer] = useState<Card[]>([]);
  const [dealer, setDealer] = useState<Card[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const [phase, setPhase] = useState<'ready' | 'decision' | 'done'>('ready');
  const [asset, setAsset] = useState<'SUI' | 'JASON'>('SUI');
  const [stake, setStake] = useState('1');
  const numericStake = Number(stake);
  const validStake = Number.isFinite(numericStake) && numericStake > 0;
  const winReturn = validStake ? numericStake * 1.9 : 0;
  const feeAmount = validStake ? numericStake * 0.025 : 0;
  const reserveNeeded = winReturn + feeAmount;
  const deal = () => {
    const deck = newDeck();
    setPlayer(deck.slice(0, 3));
    setDealer(deck.slice(3, 6));
    setResult(null);
    setPhase('decision');
  };
  const resolve = (fold: boolean) => {
    if (fold) {
      setResult('Folded · round over');
    } else {
      const playerRank = threeCardRank(player);
      const dealerRank = threeCardRank(dealer);
      const winner = playerRank.score === dealerRank.score ? 'Tie hand' : playerRank.score > dealerRank.score ? 'Player hand wins' : 'Dealer hand wins';
      setResult(`${winner} · ${playerRank.label} vs ${dealerRank.label}`);
    }
    setPhase('done');
  };
  const renderCards = (cards: Card[], hidden: boolean) => <div className="practice-card-row practice-card-row--three">{cards.map((card, index) => <div key={`${card.rank}-${card.suit}-${index}`} className={`practice-playing-card ${card.suit === '♥' || card.suit === '♦' ? 'is-red' : ''} ${hidden ? 'is-hidden' : ''}`}>{hidden ? 'J' : <><b>{rankNames[card.rank] || card.rank}</b><span>{card.suit}</span></>}</div>)}</div>;
  return (
    <div className="practice-controls">
      <p className="practice-controls__label">THREE-CARD POKER · SUI / JASON PREVIEW</p>
      <div className="practice-action-row">
        {(['SUI', 'JASON'] as const).map((coin) => (
          <button key={coin} type="button" className={asset === coin ? 'practice-primary' : 'practice-secondary'} onClick={() => setAsset(coin)}>
            {coin} RAIL
          </button>
        ))}
        <input
          type="number"
          min="0.1"
          step="0.1"
          value={stake}
          onChange={(e) => setStake(e.target.value)}
          aria-label="Three-Card Poker preview stake"
          className="practice-secondary"
          style={{ width: '96px', textAlign: 'center' }}
        />
      </div>
      {player.length > 0 && <><span className="practice-cards-label">YOUR HAND</span>{renderCards(player, false)}<span className="practice-cards-label">DEALER HAND</span>{renderCards(dealer, phase !== 'done' || !result?.startsWith('Player hand wins') && !result?.startsWith('Dealer hand wins') && !result?.startsWith('Tie hand'))}</>}
      {phase === 'ready' && <button className="practice-primary" type="button" onClick={deal}>DEAL THREE CARDS (PRACTICE)</button>}
      {phase === 'decision' && <div className="practice-action-row"><button className="practice-primary" type="button" onClick={() => resolve(false)}>PLAY HAND</button><button className="practice-secondary" type="button" onClick={() => resolve(true)}>FOLD</button></div>}
      <button className="practice-secondary" type="button" disabled>ON-CHAIN {asset} DEAL LOCKED (PENDING TESTNET ABI REVIEW)</button>
      {phase === 'done' && <><ResultCard title={result || 'Round complete'} detail={`Single-stake schedule: 1.90x on win (${winReturn.toFixed(3)} ${asset}), 0x tie/loss/fold · 2.5% fee ${feeAmount.toFixed(3)} ${asset}, reserve ${reserveNeeded.toFixed(3)} ${asset}.`}/><button className="practice-secondary" type="button" onClick={() => { setPhase('ready'); setPlayer([]); setDealer([]); setResult(null); }}>NEW HAND</button></>}
      <p className="practice-footnote">Exact combinatorial RTP: 94.85% gross (407,170,400 matchups). Dealer cards are dealt from Sui Random only after Play.</p>
    </div>
  );
}

function HorseRacePractice() {
  const runners = ['Comet', 'Midnight', 'Lucky Star', 'Blue Flame'];
  const [choice, setChoice] = useState<number | null>(null);
  const [winner, setWinner] = useState<number | null>(null);
  const [raceKey, setRaceKey] = useState(0);
  return (
    <div className="practice-controls">
      <p className="practice-controls__label">PAPER POOL · DEMO TICKETS ONLY</p>
      <div className="practice-paper-pool"><span>SIMULATED POOL</span><strong>140 demo tickets</strong><small>Sample entries · not shared with other users</small></div>
      <div className="practice-choice-grid practice-choice-grid--four">{runners.map((runner, index) => <button key={runner} className={`practice-choice ${choice === index ? 'is-selected' : ''}`} type="button" onClick={() => { setChoice(index); setWinner(null); }} aria-pressed={choice === index}><span>{['①', '②', '③', '④'][index]}</span>{runner}</button>)}</div>
      <button className="practice-primary" type="button" disabled={choice === null} onClick={() => { setWinner(randomInt(4)); setRaceKey((key) => key + 1); }}>START PAPER RACE</button>
      {winner !== null && <ResultCard title={`${runners[winner]} wins`} detail={winner === choice ? 'Your local demo pick crossed the line first.' : `${runners[choice ?? 0]} did not win this demo race.`} won={winner === choice} />}
      <span className="sr-only" key={raceKey}>Race animation {raceKey}</span>
      <p className="practice-footnote">This local race is separate from the shared wallet room. The on-chain room remains locked pending package, ABI, and wallet-preview checks.</p>
    </div>
  );
}

type TicCell = 'X' | 'O' | null;
const winningLines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function ticWinner(board: TicCell[]) {
  const line = winningLines.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c]);
  return line ? board[line[0]] : null;
}

function TicTacToePractice() {
  const [board, setBoard] = useState<TicCell[]>(Array(9).fill(null));
  const [turn, setTurn] = useState<TicCell>('X');
  const winner = ticWinner(board);
  const draw = !winner && board.every(Boolean);
  const play = (index: number) => {
    if (board[index] || winner || draw) return;
    const next = [...board];
    next[index] = turn;
    setBoard(next);
    setTurn(turn === 'X' ? 'O' : 'X');
  };
  return (
    <div className="practice-controls">
      <p className="practice-controls__label">LOCAL TWO-PLAYER MATCH · ONE DEVICE</p>
      <strong className="practice-turn">{winner ? `${winner} wins` : draw ? 'Board full · draw' : `Player ${turn} to move`}</strong>
      <div className="practice-ttt-grid">{board.map((cell, index) => <button key={index} type="button" onClick={() => play(index)} disabled={Boolean(cell || winner || draw)} aria-label={`Square ${index + 1}${cell ? `: ${cell}` : ', empty'}`}>{cell}</button>)}</div>
      <button className="practice-secondary" type="button" onClick={() => { setBoard(Array(9).fill(null)); setTurn('X'); }}>NEW MATCH <RotateCcw size={13} /></button>
      <p className="practice-footnote">This is a same-device practice demo. The two-wallet table exists separately and remains locked pending package, ABI, and wallet-preview checks.</p>
    </div>
  );
}

type BattleState = {
  phase: 'place-a' | 'handoff-b' | 'place-b' | 'handoff-a' | 'play' | 'done';
  ships: [number[], number[]];
  shots: [Record<number, 'hit' | 'miss'>, Record<number, 'hit' | 'miss'>];
  turn: 0 | 1;
  winner: 0 | 1 | null;
};
const freshBattle = (): BattleState => ({ phase: 'place-a', ships: [[], []], shots: [{}, {}], turn: 0, winner: null });
function BattlefieldPractice() {
  const [game, setGame] = useState<BattleState>(freshBattle);
  const currentPlayer = game.phase === 'place-b' ? 1 : game.phase === 'play' ? game.turn : 0;
  const handoffText = game.phase === 'handoff-b'
    ? 'Player 1 has hidden three ships. Pass the device to Player 2.'
    : 'Both fleets are placed. Pass the device to Player 1 to start.';
  const place = (index: number) => {
    if (game.phase !== 'place-a' && game.phase !== 'place-b') return;
    const player = game.phase === 'place-a' ? 0 : 1;
    if (game.ships[player].includes(index) || game.ships[player].length >= 3) return;
    const ships: [number[], number[]] = [[...game.ships[0]], [...game.ships[1]]];
    ships[player].push(index);
    const next = { ...game, ships, phase: ships[player].length === 3 ? player === 0 ? 'handoff-b' as const : 'handoff-a' as const : game.phase };
    setGame(next);
  };
  const fire = (index: number) => {
    if (game.phase !== 'play' || game.shots[game.turn][index]) return;
    const shooter = game.turn;
    const target = 1 - shooter as 0 | 1;
    const outcome = game.ships[target].includes(index) ? 'hit' : 'miss';
    const shots: [Record<number, 'hit' | 'miss'>, Record<number, 'hit' | 'miss'>] = [{ ...game.shots[0] }, { ...game.shots[1] }];
    shots[shooter][index] = outcome;
    const hitCount = Object.values(shots[shooter]).filter((value) => value === 'hit').length;
    setGame({ ...game, shots, turn: shooter === 0 ? 1 : 0, winner: hitCount === 3 ? shooter : null, phase: hitCount === 3 ? 'done' : 'play' });
  };
  const handoff = () => setGame((current) => ({ ...current, phase: current.phase === 'handoff-b' ? 'place-b' : 'play' }));
  if (game.phase === 'handoff-b' || game.phase === 'handoff-a') {
    return <div className="practice-controls"><p className="practice-controls__label">HOT-SEAT HANDOFF</p><div className="practice-handoff"><span>📲</span><strong>{handoffText}</strong><small>Keep the previous player’s fleet hidden.</small></div><button className="practice-primary" type="button" onClick={handoff}>{game.phase === 'handoff-b' ? 'PLAYER 2 — PLACE FLEET' : 'PLAYER 1 — START BATTLE'}</button></div>;
  }
  return (
    <div className="practice-controls">
      <p className="practice-controls__label">{game.phase.startsWith('place') ? `PLAYER ${currentPlayer + 1} · PLACE 3 SHIPS` : game.phase === 'done' ? `PLAYER ${(game.winner ?? 0) + 1} WINS` : `PLAYER ${game.turn + 1} · FIRE AT THE GRID`}</p>
      <div className="practice-battle-grid">{Array.from({ length: 25 }, (_, index) => {
        const placing = game.phase === 'place-a' || game.phase === 'place-b';
        const shot = game.phase === 'play' ? game.shots[game.turn][index] : null;
        const ownShip = placing && game.ships[currentPlayer].includes(index);
        return <button type="button" key={index} className={`${ownShip ? 'is-ship' : ''} ${shot === 'hit' ? 'is-hit' : ''} ${shot === 'miss' ? 'is-miss' : ''}`} onClick={() => placing ? place(index) : fire(index)} disabled={game.phase === 'done' || Boolean(shot)} aria-label={`Grid cell ${index + 1}${ownShip ? ', your ship' : ''}${shot ? `, ${shot}` : ''}`}>{ownShip ? '◆' : shot === 'hit' ? '×' : shot === 'miss' ? '·' : ''}</button>;
      })}</div>
      <p className="practice-footnote">Place three ships, then take turns firing at the other player’s grid. Same device only—no online lobby or escrow.</p>
      {game.phase === 'done' && <button className="practice-secondary" type="button" onClick={() => setGame(freshBattle())}>REMATCH <RotateCcw size={13} /></button>}
    </div>
  );
}

type DominoTile = { id: number; left: number; right: number };
type DominoGame = { hands: [DominoTile[], DominoTile[]]; pile: DominoTile[]; chain: DominoTile[]; turn: 0 | 1; passes: number; visible: boolean; winner: 0 | 1 | 'draw' | null };
function newDominoGame(): DominoGame {
  const tiles: DominoTile[] = [];
  let id = 0;
  for (let left = 0; left <= 6; left += 1) for (let right = left; right <= 6; right += 1) tiles.push({ id: id++, left, right });
  for (let index = tiles.length - 1; index > 0; index -= 1) {
    const swap = randomInt(index + 1);
    [tiles[index], tiles[swap]] = [tiles[swap], tiles[index]];
  }
  return { hands: [tiles.slice(0, 7), tiles.slice(7, 14)], pile: tiles.slice(14), chain: [], turn: 0, passes: 0, visible: true, winner: null };
}
const tileMatches = (tile: DominoTile, chain: DominoTile[]) => chain.length === 0 || tile.left === chain[0].left || tile.right === chain[0].left || tile.left === chain[chain.length - 1].right || tile.right === chain[chain.length - 1].right;
function dominoPlaySide(tile: DominoTile, chain: DominoTile[]): 'left' | 'right' {
  if (!chain.length) return 'right';
  const rightEnd = chain[chain.length - 1].right;
  return tile.left === rightEnd || tile.right === rightEnd ? 'right' : 'left';
}
function DominoesPractice() {
  const [game, setGame] = useState<DominoGame>(newDominoGame);
  const playable = game.hands[game.turn].filter((tile) => tileMatches(tile, game.chain));
  const finishTurn = (next: DominoGame) => setGame({ ...next, turn: next.turn === 0 ? 1 : 0, visible: false, passes: 0 });
  const placeTile = (tile: DominoTile, side: 'left' | 'right') => {
    let oriented = { ...tile };
    const chain = [...game.chain];
    if (!chain.length) chain.push(oriented);
    else if (side === 'left') {
      if (oriented.right !== chain[0].left) oriented = { ...oriented, left: oriented.right, right: oriented.left };
      chain.unshift(oriented);
    } else {
      if (oriented.left !== chain[chain.length - 1].right) oriented = { ...oriented, left: oriented.right, right: oriented.left };
      chain.push(oriented);
    }
    const hands: [DominoTile[], DominoTile[]] = [[...game.hands[0]], [...game.hands[1]]];
    hands[game.turn] = hands[game.turn].filter((item) => item.id !== tile.id);
    if (!hands[game.turn].length) {
      setGame({ ...game, hands, chain, winner: game.turn });
      return;
    }
    finishTurn({ ...game, hands, chain, passes: 0 });
  };
  const draw = () => {
    if (!game.pile.length) {
      if (game.passes >= 1) {
        const pips = game.hands.map((hand) => hand.reduce((sum, tile) => sum + tile.left + tile.right, 0));
        setGame({ ...game, winner: pips[0] === pips[1] ? 'draw' : pips[0] < pips[1] ? 0 : 1 });
      } else {
        setGame({
          ...game,
          turn: game.turn === 0 ? 1 : 0,
          visible: false,
          passes: game.passes + 1,
        });
      }
      return;
    }
    const hands: [DominoTile[], DominoTile[]] = [[...game.hands[0]], [...game.hands[1]]];
    hands[game.turn] = [...hands[game.turn], game.pile[0]];
    setGame({ ...game, hands, pile: game.pile.slice(1) });
  };
  if (!game.visible && game.winner === null) return <div className="practice-controls"><p className="practice-controls__label">PASS THE DEVICE</p><div className="practice-handoff"><span>🁣</span><strong>Player {game.turn + 1}, tap when you are ready.</strong><small>The next hand stays hidden until you continue.</small></div><button className="practice-primary" type="button" onClick={() => setGame({ ...game, visible: true })}>SHOW PLAYER {game.turn + 1} HAND</button></div>;
  return (
    <div className="practice-controls">
      <p className="practice-controls__label">{game.winner === null ? `PLAYER ${game.turn + 1} · ${playable.length ? 'CHOOSE A TILE' : 'DRAW OR PASS'}` : game.winner === 'draw' ? 'BLOCKED GAME · DRAW' : `PLAYER ${game.winner + 1} WINS`}</p>
      <div className="practice-domino-chain">{game.chain.length ? game.chain.map((tile) => <DominoFace key={tile.id} tile={tile} />) : <span>Start the chain with any tile</span>}</div>
      {game.winner === null && <><div className="practice-domino-hand">{game.hands[game.turn].map((tile) => <button key={tile.id} type="button" className="practice-domino-tile" disabled={!tileMatches(tile, game.chain)} onClick={() => placeTile(tile, dominoPlaySide(tile, game.chain))} aria-label={`Play domino ${tile.left} to ${tile.right}`}><DominoFace tile={tile} /></button>)}</div><button className="practice-primary" type="button" onClick={draw} disabled={playable.length > 0}>{playable.length ? 'PLAY A MATCHING TILE' : game.pile.length ? `DRAW FROM BONEYARD · ${game.pile.length} LEFT` : 'PASS TURN'}</button><p className="practice-footnote">Match either open end. Draw until playable, or pass when the boneyard is empty.</p></>}
      {game.winner !== null && <button className="practice-secondary" type="button" onClick={() => setGame(newDominoGame())}>NEW ROUND <RotateCcw size={13} /></button>}
    </div>
  );
}
function DominoFace({ tile }: { tile: DominoTile }) {
  return <span className="practice-domino-face"><i>{'●'.repeat(tile.left) || '·'}</i><b /><i>{'●'.repeat(tile.right) || '·'}</i></span>;
}

const wordBank = ['JASON', 'DRIVER', 'NEON', 'SUI', 'ARCADE', 'CASINO', 'TOKYO', 'RACER'];
function HangmanPractice() {
  const [word, setWord] = useState(() => wordBank[randomInt(wordBank.length)]);
  const [guesses, setGuesses] = useState<string[]>([]);
  const wrong = guesses.filter((letter) => !word.includes(letter)).length;
  const won = [...word].every((letter) => guesses.includes(letter));
  const lost = wrong >= 6;
  const finished = won || lost;
  const guess = (letter: string) => { if (!finished && !guesses.includes(letter)) setGuesses([...guesses, letter]); };
  const reset = () => { setWord(wordBank[randomInt(wordBank.length)]); setGuesses([]); };
  return (
    <div className="practice-controls">
      <p className="practice-controls__label">WORD GUESS · {Math.max(0, 6 - wrong)} TRIES LEFT</p>
      <div className="practice-hangman-word">{[...word].map((letter, index) => <span key={`${letter}-${index}`}>{guesses.includes(letter) || lost ? letter : ''}</span>)}</div>
      <div className="practice-keyboard">{'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((letter) => <button key={letter} type="button" disabled={guesses.includes(letter) || finished} onClick={() => guess(letter)}>{letter}</button>)}</div>
      {finished && <ResultCard title={won ? 'Word found' : 'Out of guesses'} detail={`The word was ${word}. Practice round only.`} won={won} />}
      {finished && <button className="practice-secondary" type="button" onClick={reset}>NEW WORD <RotateCcw size={13} /></button>}
    </div>
  );
}

export default function PracticeGamePack({ gameId, onClose }: { gameId: PracticeGameId; onClose: () => void }) {
  let game: ReactNode;
  if (gameId === 'video-poker') game = <VideoPokerPractice />;
  else if (gameId === 'three-card-poker') game = <ThreeCardPokerPractice />;
  else if (gameId === 'horse-race-pools') game = <HorseRacePractice />;
  else if (gameId === 'battlefield-pvp') game = <BattlefieldPractice />;
  else if (gameId === 'tic-tac-toe') game = <TicTacToePractice />;
  else if (gameId === 'dominoes') game = <DominoesPractice />;
  else if (gameId === 'hangman') game = <HangmanPractice />;
  else game = <SourceGamePractice gameId={gameId} />;
  return <PracticeRoomShell gameId={gameId} onClose={onClose}>{game}</PracticeRoomShell>;
}
