import { useEffect, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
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
  | 'horse-race-pools'
  | 'battlefield-pvp'
  | 'tic-tac-toe'
  | 'dominoes'
  | 'hangman';

const practiceGameInfo: Record<PracticeGameId, { title: string; category: string; description: string; object: string }> = {
  crash: { title: 'Crash', category: 'HOUSE PACK / 01', description: 'Set a pretend cash-out target and see whether the local demo signal clears it.', object: '×' },
  sicbo: { title: 'Sic Bo', category: 'HOUSE PACK / 02', description: 'Call low or high, then roll three local demo dice.', object: 'DICE' },
  craps: { title: 'Craps', category: 'HOUSE PACK / 03', description: 'Learn the pass-line sequence: come-out, point, and seven-out.', object: 'DICE' },
  casinoWar: { title: 'Casino War', category: 'HOUSE PACK / 04', description: 'Choose a side, then compare two locally dealt cards.', object: 'A' },
  dragonTiger: { title: 'Dragon Tiger', category: 'HOUSE PACK / 05', description: 'Back Dragon or Tiger and reveal a local rank duel.', object: 'DUEL' },
  bingo: { title: 'Bingo', category: 'HOUSE PACK / 06', description: 'Choose numbers from a 100-number practice card and draw unique calls.', object: '100' },
  darts: { title: 'Darts', category: 'HOUSE PACK / 07', description: 'Throw at a full practice board and track the local score.', object: '20' },
  threeDoors: { title: 'Three Doors', category: 'HOUSE PACK / 08', description: 'Choose a door and reveal the demo prize location.', object: 'III' },
  teddyPicker: { title: 'Teddy Picker', category: 'HOUSE PACK / 09', description: 'Pick a capsule and reveal one of the fixed demo prize tiers.', object: 'PRIZE' },
  duckRace: { title: 'Duck Race', category: 'HOUSE PACK / 10', description: 'Choose a lane and run a solo local race. No shared pool is simulated.', object: 'RACE' },
  'horse-race-pools': { title: 'Horse-Race Pools', category: 'SOURCE-ONLY SHARED GAME', description: 'Local practice race only. Shared wallet pools are shown separately and remain release-gated.', object: 'RACE' },
  'battlefield-pvp': { title: 'Battlefield PvP', category: 'CONTRACT BACKLOG / 04', description: 'A two-player, same-device hot-seat prototype. Online rooms are not connected.', object: 'VS' },
  'tic-tac-toe': { title: 'Tic-Tac-Toe', category: 'SOURCE-ONLY SHARED GAME', description: 'Local practice match only. The two-wallet room is separate and remains release-gated.', object: '✕' },
  dominoes: { title: 'Dominoes', category: 'CONTRACT BACKLOG / 06', description: 'A two-player draw-and-match round. Pass the device between turns.', object: '0|0' },
  hangman: { title: 'Hangman', category: 'CONTRACT BACKLOG / 07', description: 'Guess the hidden practice word before you run out of tries.', object: 'A–Z' },
};

const randomInt = (max: number) => Math.floor(Math.random() * max);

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
            <span className="practice-art__bear" aria-label="Prize teddy"><i /><b /><em /></span>
            <span className="practice-art__bear" aria-label="Prize teddy"><i /><b /><em /></span>
            <span className="practice-art__bear" aria-label="Prize teddy"><i /><b /><em /></span>
          </div>
          <div className="practice-art__prizes"><b>MEME PRIZES</b><span>★</span><span>♦</span><span>✦</span></div>
          <div className="practice-art__machine-base"><i /><i /><i /></div>
        </div>
      ) : gameId === 'horse-race-pools' || gameId === 'duckRace' ? (
        <div className="practice-art__track">
          {['01', '02', '03', '04'].map((lane, index) => (
            <div className="practice-art__lane" key={lane}><small>{lane}</small><span style={{ '--lane': index } as CSSProperties}>{gameId === 'duckRace' ? 'D' : 'R'}</span></div>
          ))}
          <b>FINISH</b>
        </div>
      ) : gameId === 'casinoWar' || gameId === 'dragonTiger' ? (
        <div className="practice-art__cards" aria-hidden="true"><i>J</i><i>A</i><i>K</i></div>
      ) : gameId === 'sicbo' || gameId === 'craps' ? (
        <div className="practice-art__dice" aria-hidden="true"><i>5</i><i>3</i><i>6</i></div>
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
  if (gameId === 'crash') return <CrashPractice />;
  if (gameId === 'bingo') return <BingoPractice />;
  if (gameId === 'darts') return <DartsPractice />;
  if (gameId === 'duckRace') return <DuckRacePractice />;
  return <SourceGamePracticeLegacy gameId={gameId} />;
}

function CrashPractice() {
  const targets = [2, 3, 4, 5];
  const [target, setTarget] = useState(2);
  const [multiplier, setMultiplier] = useState(1);
  const [run, setRun] = useState<{ target: number; crashAt: number; startedAt: number } | null>(null);
  const [result, setResult] = useState<{ won: boolean; crashAt: number; target: number } | null>(null);
  const progress = Math.max(0, Math.min(1, Math.log(multiplier) / Math.log(target)));
  const displayedResult = result ? result.won ? result.target : result.crashAt : null;

  useEffect(() => {
    if (!run) return;
    const timer = window.setInterval(() => {
      const elapsedMs = Date.now() - run.startedAt;
      const current = Math.min(run.crashAt, Math.exp(elapsedMs * 0.00052));
      setMultiplier(current);
      if (current >= run.target || current >= run.crashAt) {
        const won = run.crashAt >= run.target;
        setMultiplier(won ? run.target : run.crashAt);
        setResult({ won, crashAt: run.crashAt, target: run.target });
        setRun(null);
      }
    }, 32);
    return () => window.clearInterval(timer);
  }, [run]);

  const start = () => {
    if (run) return;
    const crashAt = 100 / (randomInt(100) + 1);
    setResult(null);
    setMultiplier(1);
    setRun({ target, crashAt, startedAt: Date.now() });
  };

  return (
    <div className="practice-controls practice-crash">
      <p className="practice-controls__label">LOCAL DEMO · AUTO CASH-OUT</p>
      <div className={`practice-crash-chart ${run ? 'is-running' : ''} ${result && !result.won ? 'is-crashed' : ''}`} data-testid="practice-crash-chart" aria-label={run ? 'Crash practice line rising' : displayedResult !== null ? `Crash practice result ${displayedResult.toFixed(2)} times` : 'Crash practice chart ready'}>
        <span className="practice-crash-chart__axis">MULTIPLIER</span>
        <div className="practice-crash-chart__grid" aria-hidden="true"><i /><i /><i /><i /></div>
        <svg viewBox="0 0 100 70" preserveAspectRatio="none" aria-hidden="true">
          <path className="practice-crash-chart__trace" d={`M 4 64 C 20 63, 25 ${58 - progress * 10}, 38 ${56 - progress * 17} S 61 ${48 - progress * 24}, 70 ${38 - progress * 30} S 88 ${22 - progress * 15}, ${Math.max(10, 94 - progress * 14)} ${Math.max(8, 20 - progress * 10)}`} />
        </svg>
        <span className="practice-crash-chart__cursor" style={{ left: `${8 + progress * 82}%`, top: `${82 - progress * 68}%` }} />
        <strong className="practice-crash-chart__multiplier" aria-live="polite">{run ? `${multiplier.toFixed(2)}×` : displayedResult !== null ? `${displayedResult.toFixed(2)}×` : '1.00×'}</strong>
        <small className="practice-crash-chart__state">{run ? 'CLIMBING' : result ? result.won ? 'TARGET CLEARED' : 'CRASHED' : 'READY'}</small>
      </div>
      <div className="practice-crash-targets" role="group" aria-label="Practice auto cash-out target">
        {targets.map((value) => <button key={value} type="button" className={target === value ? 'is-selected' : ''} aria-pressed={target === value} disabled={Boolean(run)} onClick={() => { setTarget(value); setMultiplier(1); setResult(null); }}>{value}×</button>)}
      </div>
      <button className="practice-primary" type="button" disabled={Boolean(run)} onClick={start}>{run ? 'DEMO RUN IN PROGRESS' : 'START PRACTICE RUN'}</button>
      {result && <ResultCard title={result.won ? `Auto-cashed at ${result.target}×` : `Crash at ${result.crashAt.toFixed(2)}×`} detail={`Local practice signal ${result.won ? 'reached your target before crashing' : 'stopped below your target'}. No wager or wallet transaction occurred.`} won={result.won} />}
      <p className="practice-footnote">The contract game uses a hidden on-chain crash point and a selected 2×–5× target. This chart is only a local animation; it does not predict or reproduce a live result.</p>
    </div>
  );
}

function BingoPractice() {
  const makeCard = () => {
    const pool = Array.from({ length: 200 }, (_, index) => index + 1);
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = randomInt(i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 100);
  };
  const [cardCount, setCardCount] = useState(1);
  const [cards, setCards] = useState<number[][]>([]);
  const [selectedCard, setSelectedCard] = useState(0);
  const [drawn, setDrawn] = useState<number[]>([]);
  const [started, setStarted] = useState(false);
  const cardMatches = (card: number[]) => card.filter((number) => drawn.includes(number)).length;
  const winners = cards.reduce<number[]>((result, card, index) => {
    if (cardMatches(card) >= 10) result.push(index);
    return result;
  }, []);
  const finished = drawn.length >= 20;
  const begin = () => {
    if (started) return;
    setCards(Array.from({ length: cardCount }, makeCard));
    setSelectedCard(0);
    setDrawn([]);
    setStarted(true);
  };
  const drawNext = () => {
    if (!started || finished) return;
    const remaining = Array.from({ length: 200 }, (_, index) => index + 1).filter((number) => !drawn.includes(number));
    setDrawn((current) => [...current, remaining[randomInt(remaining.length)]].slice(0, 20));
  };
  const reset = () => {
    setCards([]);
    setSelectedCard(0);
    setDrawn([]);
    setStarted(false);
  };
  const selectedNumbers = cards[selectedCard] || [];
  return (
    <div className="practice-controls practice-bingo">
      <p className="practice-controls__label">100 NUMBERS PER CARD · 20 CALLS · 10 MATCHES TO WIN</p>
      <label className="practice-bingo__count">Practice cards <strong>{cardCount}</strong>
        <input aria-label="Number of practice Bingo cards, from 1 to 100" type="range" min="1" max="100" value={cardCount} disabled={started} onChange={(event) => setCardCount(Number(event.target.value))} />
      </label>
      <div className="practice-bingo__summary">
        <span>ROUND COST</span><strong>Practice only</strong>
        <small>{started ? `${cards.length} generated cards · ${drawn.length}/20 unique calls` : 'No wallet, tokens, or real purchase'}</small>
      </div>
      {!started
        ? <div className="practice-bingo__card-preview" aria-label="Each generated card contains 100 distinct numbers from 1 to 200">
            <span>100</span><strong>RANDOM NUMBERS</strong><small>1–200 · no duplicates</small>
          </div>
        : <>
            <div className="practice-bingo__card-picker" role="group" aria-label="Select a Bingo card">
              {cards.map((card, index) => (
                <button key={index} type="button" className={selectedCard === index ? 'is-selected' : ''} aria-pressed={selectedCard === index} onClick={() => setSelectedCard(index)}>
                  <span>CARD {String(index + 1).padStart(2, '0')}</span><b>{cardMatches(card)}/10</b>{cardMatches(card) >= 10 && <small>WIN</small>}
                </button>
              ))}
            </div>
            <div className="practice-bingo__card" role="group" aria-label={`Bingo practice card ${selectedCard + 1} with 100 distinct numbers`}>
              {selectedNumbers.map((number) => {
                const called = drawn.includes(number);
                return <span key={number} className={called ? 'is-called' : ''} aria-label={`Number ${number}${called ? ', called' : ''}`}>{number}</span>;
              })}
            </div>
          </>}
      <div className="practice-action-row">
        {!started
          ? <button className="practice-primary" type="button" onClick={begin}>GENERATE {cardCount} RANDOM CARD{cardCount === 1 ? '' : 'S'}</button>
          : <button className="practice-primary" type="button" disabled={finished} onClick={drawNext}>{finished ? '20 CALLS COMPLETE' : `DRAW UNIQUE NUMBER · ${drawn.length}/20`}</button>}
        <button className="practice-secondary" type="button" onClick={reset}><RotateCcw size={13} /> RESET ROUND</button>
      </div>
      {drawn.length > 0 && <div className="practice-bingo__calls" aria-live="polite"><span>LAST CALL</span><strong>{drawn[drawn.length - 1]}</strong><small>{drawn.join(' · ')}</small></div>}
      {finished && <ResultCard title={winners.length ? `${winners.length} card${winners.length === 1 ? '' : 's'} reached 10 matches` : 'No card reached 10 matches'} detail={`${winners.length ? winners.map((index) => `card ${index + 1}`).join(', ') : 'No winners'} after 20 unique numbers were called.`} won={winners.length > 0} />}
      <p className="practice-footnote">Local practice only. Each card has 100 distinct numbers from 1–200; each round draws 20 unique numbers. Ten or more matches flags a winning card.</p>
    </div>
  );
}

function DartsPractice() {
  const [dart, setDart] = useState<{ x: number; y: number; score: number } | null>(null);
  const [total, setTotal] = useState(0);
  const throwAt = (x: number, y: number) => {
    const radius = Math.sqrt(x * x + y * y);
    let score = 0;
    if (radius <= 0.08) score = 50;
    else if (radius <= 0.16) score = 25;
    else if (radius <= 0.88) {
      const sector = Math.floor((Math.atan2(x, -y) + Math.PI * 2 + Math.PI / 20) / (Math.PI / 10)) % 20;
      const value = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5][sector];
      score = radius > 0.72 ? value * 3 : radius > 0.64 ? value * 2 : value;
    }
    const throwX = Math.max(8, Math.min(92, 50 + x * 42));
    const throwY = Math.max(8, Math.min(92, 50 + y * 42));
    setDart({ x: throwX, y: throwY, score });
    setTotal((value) => value + score);
  };
  const throwDart = (event: ReactMouseEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    throwAt(((event.clientX - bounds.left) / bounds.width - 0.5) * 2, ((event.clientY - bounds.top) / bounds.height - 0.5) * 2);
  };
  const reset = () => { setDart(null); setTotal(0); };
  return (
    <div className="practice-controls">
      <p className="practice-controls__label">AIM · THROW · SCORE</p>
      <div className="practice-darts__meta" aria-live="polite"><span>ROUND TOTAL</span><strong>{total}</strong><small>{dart ? `Last throw · ${dart.score}` : 'Select any point on the board'}</small></div>
      <div className="practice-dartboard" role="button" tabIndex={0} aria-label="Dartboard. Click or press Enter to throw a local practice dart." onClick={throwDart} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); throwAt((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2); } }}>
        <div className="practice-dartboard__ring"><div className="practice-dartboard__ring"><div className="practice-dartboard__ring"><div className="practice-dartboard__bull" /></div></div></div>
        {dart && <span className="practice-dartboard__dart" style={{ left: `${dart.x}%`, top: `${dart.y}%` }} aria-hidden="true" />}
      </div>
      <div className="practice-action-row"><button className="practice-secondary" type="button" onClick={reset}><RotateCcw size={13} /> RESET SCORE</button></div>
      <p className="practice-footnote">Click or tap the board to throw. Scoring uses local practice zones; no wager or payout is involved.</p>
    </div>
  );
}

function DuckRacePractice() {
  const ducks = ['MARSH', 'PEBBLE', 'SUNBEAM', 'CLOVE'];
  const [choice, setChoice] = useState<number | null>(null);
  const [winner, setWinner] = useState<number | null>(null);
  const [racing, setRacing] = useState(false);
  const [raceKey, setRaceKey] = useState(0);
  useEffect(() => {
    if (!racing) return;
    const timer = window.setTimeout(() => setRacing(false), 3900);
    return () => window.clearTimeout(timer);
  }, [racing, raceKey]);
  const start = () => {
    if (choice === null || racing) return;
    setWinner(randomInt(ducks.length));
    setRaceKey((key) => key + 1);
    setRacing(true);
  };
  return (
    <div className="practice-controls">
      <p className="practice-controls__label">FOUR LANES · SOLO PRACTICE</p>
      <div className={`practice-duck-track ${racing ? 'is-racing' : ''}`} key={raceKey} role="group" aria-label="Four-lane local duck race">
        <span className="practice-duck-track__finish">FINISH</span>
        {ducks.map((duck, index) => <div className={`practice-duck-lane ${choice === index ? 'is-picked' : ''} ${!racing && winner === index ? 'is-winner' : ''}`} key={duck}>
          <span className="practice-duck-lane__name">{String(index + 1).padStart(2, '0')} · {duck}</span>
          <span className="practice-duck-lane__water" />
          <span className={`practice-duck-lane__duck duck-${index + 1}`} style={{ '--lane': index, '--finish': winner === index ? '89%' : `${48 + index * 9}%` } as CSSProperties} aria-label={`${duck} duck`}><i /><b /></span>
        </div>)}
      </div>
      <div className="practice-choice-grid practice-choice-grid--four">{ducks.map((duck, index) => <button key={duck} className={`practice-choice ${choice === index ? 'is-selected' : ''}`} type="button" aria-pressed={choice === index} disabled={racing} onClick={() => { setChoice(index); setWinner(null); }}>{String(index + 1).padStart(2, '0')} · {duck}</button>)}</div>
      <button className="practice-primary" type="button" disabled={choice === null || racing} onClick={start}>{racing ? 'RACE IN PROGRESS' : 'START LOCAL RACE'}</button>
      {!racing && winner !== null && <ResultCard title={`${ducks[winner]} takes the line`} detail={winner === choice ? 'Your selected duck won this local practice race.' : `${ducks[choice ?? 0]} finished behind ${ducks[winner]}.`} won={winner === choice} />}
      <button className="practice-secondary" type="button" disabled={racing} onClick={() => { setChoice(null); setWinner(null); }}>RESET RACE <RotateCcw size={13} /></button>
      <p className="practice-footnote">Four local lanes, one locally selected winner. No shared pool or other players are simulated.</p>
    </div>
  );
}

function SourceGamePracticeLegacy({ gameId }: { gameId: PracticeGameId }) {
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
      <button className="practice-secondary" type="button" onClick={() => { setChoice(0); setResult(null); }}><RotateCcw size={13} /> RESET ROUND</button>
      {result && <ResultCard {...result} />}
      {gameId === 'teddyPicker' && <p className="practice-footnote">Fixed demo tiers: 35% empty · 30% standard · 20% rare · 10% premium · 5% legendary. No token value.</p>}
      {gameId === 'duckRace' && <p className="practice-footnote">Four equal demo lanes. This is not a shared horse-race or duck-race pool.</p>}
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
      <div className="practice-choice-grid practice-choice-grid--four">{runners.map((runner, index) => <button key={runner} className={`practice-choice ${choice === index ? 'is-selected' : ''}`} type="button" onClick={() => { setChoice(index); setWinner(null); }} aria-pressed={choice === index}><span>0{index + 1}</span>{runner}</button>)}</div>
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
    return <div className="practice-controls"><p className="practice-controls__label">HOT-SEAT HANDOFF</p><div className="practice-handoff"><span aria-hidden="true">PASS</span><strong>{handoffText}</strong><small>Hide the board from the previous player. This is not private device storage.</small></div><button className="practice-primary" type="button" onClick={handoff}>{game.phase === 'handoff-b' ? 'PLAYER 2 — PLACE FLEET' : 'PLAYER 1 — START BATTLE'}</button><button className="practice-secondary" type="button" onClick={() => setGame(freshBattle())}>RESET BATTLE <RotateCcw size={13} /></button></div>;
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
      <p className="practice-footnote">Place three ships, then take turns firing at the other player’s grid. A screen handoff only obscures the board from the next player; this same-device state is visible to the device owner and is not private online play.</p>
      <button className="practice-secondary" type="button" onClick={() => setGame(freshBattle())}>{game.phase === 'done' ? 'REMATCH' : 'RESET BATTLE'} <RotateCcw size={13} /></button>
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
  if (!game.visible && game.winner === null) return <div className="practice-controls"><p className="practice-controls__label">PASS THE DEVICE</p><div className="practice-handoff"><span aria-hidden="true">TILES</span><strong>Player {game.turn + 1}, tap when you are ready.</strong><small>The hand is hidden from the screen until continue; it is not private from the device owner.</small></div><button className="practice-primary" type="button" onClick={() => setGame({ ...game, visible: true })}>SHOW PLAYER {game.turn + 1} HAND</button><button className="practice-secondary" type="button" onClick={() => setGame(newDominoGame())}>RESET ROUND <RotateCcw size={13} /></button></div>;
  return (
    <div className="practice-controls">
      <p className="practice-controls__label">{game.winner === null ? `PLAYER ${game.turn + 1} · ${playable.length ? 'CHOOSE A TILE' : 'DRAW OR PASS'}` : game.winner === 'draw' ? 'BLOCKED GAME · DRAW' : `PLAYER ${game.winner + 1} WINS`}</p>
      <div className="practice-domino-chain">{game.chain.length ? game.chain.map((tile) => <DominoFace key={tile.id} tile={tile} />) : <span>Start the chain with any tile</span>}</div>
      {game.winner === null && <><div className="practice-domino-hand">{game.hands[game.turn].map((tile) => <button key={tile.id} type="button" className="practice-domino-tile" disabled={!tileMatches(tile, game.chain)} onClick={() => placeTile(tile, dominoPlaySide(tile, game.chain))} aria-label={`Play domino ${tile.left} to ${tile.right}`}><DominoFace tile={tile} /></button>)}</div><button className="practice-primary" type="button" onClick={draw} disabled={playable.length > 0}>{playable.length ? 'PLAY A MATCHING TILE' : game.pile.length ? `DRAW FROM BONEYARD · ${game.pile.length} LEFT` : 'PASS TURN'}</button><p className="practice-footnote">Match either open end. Draw until playable, or pass when the boneyard is empty.</p></>}
      <button className="practice-secondary" type="button" onClick={() => setGame(newDominoGame())}>{game.winner === null ? 'RESET ROUND' : 'NEW ROUND'} <RotateCcw size={13} /></button>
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
      <button className="practice-secondary" type="button" onClick={reset}>{finished ? 'NEW WORD' : 'RESET WORD'} <RotateCcw size={13} /></button>
    </div>
  );
}

export default function PracticeGamePack({ gameId, onClose }: { gameId: PracticeGameId; onClose: () => void }) {
  let game: ReactNode;
  if (gameId === 'horse-race-pools') game = <HorseRacePractice />;
  else if (gameId === 'battlefield-pvp') game = <BattlefieldPractice />;
  else if (gameId === 'tic-tac-toe') game = <TicTacToePractice />;
  else if (gameId === 'dominoes') game = <DominoesPractice />;
  else if (gameId === 'hangman') game = <HangmanPractice />;
  else game = <SourceGamePractice gameId={gameId} />;
  return <PracticeRoomShell gameId={gameId} onClose={onClose}>{game}</PracticeRoomShell>;
}
