import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, CircleDollarSign, Dices, Gamepad2, RefreshCw, ShieldAlert, Sparkles, Trophy, WalletCards, Zap } from 'lucide-react';

type GameId = 'jackpot' | 'wheel' | 'dice';
type HistoryEntry = {
  game: string;
  result: string;
  amount: number;
  won: boolean;
};

type CasinoState = {
  credits: number;
  history: HistoryEntry[];
};

type SuiWalletAccount = { address: string };
type SuiWallet = {
  name?: string;
  accounts?: SuiWalletAccount[];
  connect?: () => Promise<{ accounts?: SuiWalletAccount[] } | void>;
  features?: Record<string, { connect?: () => Promise<{ accounts?: SuiWalletAccount[] } | void> } | undefined>;
};

const casinoStateKey = 'jason-casino-state';
const startingCredits = 1000;

const gameOptions: Array<{ id: GameId; label: string; kicker: string; description: string; icon: typeof Dices }> = [
  { id: 'jackpot', label: 'Jackpot', kicker: '01 / slot machine', description: 'Three reels. One clean pull. Three 7s trigger the house siren.', icon: Gamepad2 },
  { id: 'wheel', label: 'Roulette Wheel', kicker: '02 / fortune wheel', description: 'Pick a stake, spin the signal, and let the color decide the payout.', icon: RefreshCw },
  { id: 'dice', label: 'High / Low', kicker: '03 / dice run', description: 'Set the line, choose your side, and roll against the city.', icon: Dices },
];

const wheelSegments = [
  { label: 'BLUE', multiplier: 1.5, color: '#67c7ff' },
  { label: 'HOUSE', multiplier: 0, color: '#222848' },
  { label: 'GREEN', multiplier: 1.75, color: '#4fe0a0' },
  { label: 'HOUSE', multiplier: 0, color: '#222848' },
  { label: 'PURPLE', multiplier: 2, color: '#a879ff' },
  { label: 'HOUSE', multiplier: 0, color: '#222848' },
  { label: 'RED', multiplier: 3, color: '#ff6b84' },
  { label: 'HOUSE', multiplier: 0, color: '#222848' },
  { label: 'BLUE', multiplier: 1.5, color: '#67c7ff' },
  { label: 'HOUSE', multiplier: 0, color: '#222848' },
  { label: 'YELLOW', multiplier: 5, color: '#ffdf5d' },
  { label: 'HOUSE', multiplier: 0, color: '#222848' },
];

function findSuiWallet() {
  const browser = window as Window & {
    sui?: SuiWallet;
    navigator: Navigator & { wallets?: { get?: () => SuiWallet[] } };
  };
  const standardWallets = browser.navigator.wallets?.get?.() || [];
  return standardWallets.find((wallet) => wallet.name?.toLowerCase().includes('sui')) || browser.sui;
}

function shortenAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function roundCredits(value: number) {
  return Math.max(0, Math.round(value * 100) / 100);
}

function readCasinoState(): CasinoState {
  if (typeof window === 'undefined') return { credits: startingCredits, history: [] };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(casinoStateKey) || '') as Partial<CasinoState>;
    return {
      credits: typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) ? parsed.credits : startingCredits,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 6) as HistoryEntry[] : [],
    };
  } catch {
    return { credits: startingCredits, history: [] };
  }
}

export default function JasonCasino() {
  const initialState = useMemo(readCasinoState, []);
  const [activeGame, setActiveGame] = useState<GameId>('jackpot');
  const [credits, setCredits] = useState(initialState.credits);
  const [history, setHistory] = useState<HistoryEntry[]>(initialState.history);
  const [bet, setBet] = useState(25);
  const [isPlaying, setIsPlaying] = useState(false);
  const [notice, setNotice] = useState('Pick a table and place a demo stake.');
  const [walletAddress, setWalletAddress] = useState('');
  const [walletName, setWalletName] = useState('');
  const [walletNotice, setWalletNotice] = useState('');
  const [reels, setReels] = useState([7, 7, 7]);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [wheelResult, setWheelResult] = useState('READY');
  const [diceLine, setDiceLine] = useState(50);
  const [diceAbove, setDiceAbove] = useState(false);
  const [diceResult, setDiceResult] = useState(50);
  const spinTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimer.current) window.clearInterval(spinTimer.current);
    };
  }, []);

  const persistState = (nextCredits: number, nextHistory: HistoryEntry[]) => {
    const nextState = { credits: roundCredits(nextCredits), history: nextHistory.slice(0, 6) };
    setCredits(nextState.credits);
    setHistory(nextState.history);
    window.localStorage.setItem(casinoStateKey, JSON.stringify(nextState));
  };

  const resetDemo = () => {
    if (isPlaying) return;
    persistState(startingCredits, []);
    setNotice('Demo credits reset. The house is ready.');
    setReels([7, 7, 7]);
    setWheelResult('READY');
    setDiceResult(50);
  };

  const connectWallet = async () => {
    setWalletNotice('');
    const wallet = findSuiWallet();
    if (!wallet) {
      setWalletNotice('No Sui wallet found. Install a Sui-compatible wallet, then try again.');
      return;
    }
    try {
      const standardConnect = wallet.features?.['standard:connect']?.connect;
      const result = standardConnect ? await standardConnect() : await wallet.connect?.();
      const account = result?.accounts?.[0] || wallet.accounts?.[0];
      if (!account?.address) {
        setWalletNotice('Wallet opened, but no account was shared.');
        return;
      }
      setWalletAddress(account.address);
      setWalletName(wallet.name || 'Sui wallet');
      setWalletNotice('Identity connected. No transaction was sent.');
    } catch {
      setWalletNotice('Wallet connection was cancelled. No transaction was sent.');
    }
  };

  const beginRound = () => {
    const stake = Number(bet);
    if (isPlaying) return null;
    if (!Number.isFinite(stake) || stake < 1) {
      setNotice('Minimum demo stake is 1 SUI credit.');
      return null;
    }
    if (stake > credits) {
      setNotice('That stake is larger than the available demo credits.');
      return null;
    }
    setIsPlaying(true);
    setNotice('Round live. Keep your eyes on the signal.');
    return { stake, baseCredits: roundCredits(credits - stake) };
  };

  const finishRound = (baseCredits: number, game: string, result: string, multiplier: number) => {
    const payout = multiplier > 0 ? roundCredits(Number(bet) * multiplier) : 0;
    const nextCredits = roundCredits(baseCredits + payout);
    const entry = { game, result, amount: payout || Number(bet), won: multiplier > 0 };
    const nextHistory = [entry, ...history].slice(0, 6);
    persistState(nextCredits, nextHistory);
    setIsPlaying(false);
    setNotice(multiplier > 0 ? `${result} · +${payout.toFixed(2)} SUI credits returned.` : `${result} · The house keeps this stake.`);
  };

  const randomReels = () => Array.from({ length: 3 }, () => Math.floor(Math.random() * 10));

  const playJackpot = () => {
    const round = beginRound();
    if (!round) return;
    let ticks = 0;
    if (spinTimer.current) window.clearInterval(spinTimer.current);
    spinTimer.current = window.setInterval(() => {
      ticks += 1;
      if (ticks < 14) {
        setReels(randomReels());
        return;
      }
      if (spinTimer.current) window.clearInterval(spinTimer.current);
      spinTimer.current = null;
      const finalReels = randomReels();
      setReels(finalReels);
      const [first, second, third] = finalReels;
      let multiplier = 0;
      if (first === second && second === third) multiplier = first === 7 ? 5 : 2;
      else if (first === second || second === third || first === third) multiplier = 0.5;
      else if ((first + 1) % 10 === second && (second + 1) % 10 === third) multiplier = 0.33;
      finishRound(round.baseCredits, 'Jackpot', finalReels.join(' · '), multiplier);
    }, 95);
  };

  const playWheel = () => {
    const round = beginRound();
    if (!round) return;
    const selectedIndex = Math.floor(Math.random() * wheelSegments.length);
    const segment = wheelSegments[selectedIndex];
    setWheelResult('SPINNING');
    setWheelRotation((current) => current + 1440 + (360 - selectedIndex * 30));
    window.setTimeout(() => {
      setWheelResult(segment.multiplier > 0 ? `${segment.label} / ${segment.multiplier}X` : 'HOUSE');
      finishRound(round.baseCredits, 'Wheel', segment.label, segment.multiplier);
    }, 1800);
  };

  const diceMultiplier = Math.max(1.01, Number((98 / (diceAbove ? 100 - diceLine : diceLine)).toFixed(2)));

  const playDice = () => {
    const round = beginRound();
    if (!round) return;
    window.setTimeout(() => {
      const result = Math.floor(Math.random() * 100) + 1;
      const won = diceAbove ? result > diceLine : result < diceLine;
      setDiceResult(result);
      finishRound(round.baseCredits, 'High / Low', `${result} / ${diceAbove ? 'OVER' : 'UNDER'} ${diceLine}`, won ? diceMultiplier : 0);
    }, 900);
  };

  const playActiveGame = activeGame === 'jackpot' ? playJackpot : activeGame === 'wheel' ? playWheel : playDice;
  const activeOption = gameOptions.find((game) => game.id === activeGame) || gameOptions[0];
  const walletLabel = walletAddress ? `${walletName || 'Sui wallet'} · ${shortenAddress(walletAddress)}` : 'Wallet optional for demo play';

  return (
    <main className="casino-page min-h-[100dvh] text-[#f7f8ff]">
      <header className="border-b border-white/10 bg-[#070b20]/90 backdrop-blur-md">
        <div className="section-wrap flex min-h-[76px] items-center justify-between gap-5">
          <a href={import.meta.env.BASE_URL} className="flex items-center gap-3 text-[#f7f8ff]" data-testid="link-casino-home">
            <span className="grid h-10 w-10 place-items-center border border-[#ff2dbd] text-[#ff2dbd]"><ArrowLeft size={18} /></span>
            <span>
              <span className="mono block text-[8px] text-[#67c7ff]">Jason Labs / Sui play mode</span>
              <span className="display text-3xl tracking-wide">$JASON CASINO</span>
            </span>
          </a>
          <div className="flex items-center gap-3">
            <span className="hidden text-right sm:block">
              <span className="mono block text-[8px] text-[#73878b]">Connected route</span>
              <span className="text-xs text-[#d8daeb]">{walletLabel}</span>
            </span>
            <button type="button" onClick={connectWallet} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-casino-connect">
              <WalletCards size={14} /> {walletAddress ? 'Connected' : 'Connect Sui'}
            </button>
          </div>
        </div>
      </header>

      <div className="casino-scanline pointer-events-none fixed inset-x-0 top-0 z-20 h-px" />
      <section className="section-wrap grid gap-10 py-14 lg:grid-cols-[.78fr_1.22fr] lg:items-end lg:py-20">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="casino-badge mono text-[9px] text-[#ffdf5d]"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ffdf5d]" /> Sui casino / live demo</span>
            <span className="mono text-[9px] text-[#73878b]">Ported from supplied casino build</span>
          </div>
          <h1 className="display mt-6 text-[clamp(4rem,11vw,8.5rem)] leading-[.78] text-[#f7f8ff]">THE HOUSE<br /><span className="text-[#ff2dbd]">JUST PULLED UP.</span></h1>
          <p className="mt-7 max-w-xl text-base leading-relaxed text-[#b4bdbe] sm:text-lg">Three playable casino runs from the supplied build, re-skinned for Jason Labs and switched from Aptos labels to Sui. Pick a table, place a demo stake, and see if the city pays out.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#tables" className="lime-button inline-flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]">Enter the tables <Zap size={16} /></a>
            <a href={`${import.meta.env.BASE_URL}missions`} className="outline-button inline-flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]">Back to missions <ArrowLeft size={15} /></a>
          </div>
        </div>
        <div className="casino-table relative border border-[#67c7ff]/30 p-5 sm:p-7">
          <div className="absolute right-5 top-5 flex items-center gap-2 text-[#67c7ff]"><CircleDollarSign size={17} /><span className="mono text-[8px]">SUI CREDIT BANK</span></div>
          <span className="mono text-[9px] text-[#67c7ff]">PLAYER LEDGER / LOCAL DEMO</span>
          <div className="mt-9 flex items-end justify-between gap-5 border-b border-white/10 pb-6">
            <div>
              <p className="mono text-[9px] text-[#73878b]">Available balance</p>
              <p className="mt-2 text-5xl font-semibold tabular-nums text-[#ffdf5d]">{credits.toFixed(2)} <span className="text-lg text-[#f7f8ff]">SUI credits</span></p>
            </div>
            <button type="button" onClick={resetDemo} disabled={isPlaying} className="meme-icon-button" aria-label="Reset demo credits" title="Reset demo credits"><RefreshCw size={15} /></button>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">TABLES</span><p className="mt-2 text-xl text-[#f7f8ff]">03</p></div>
            <div className="border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">NETWORK</span><p className="mt-2 text-xl text-[#67c7ff]">SUI</p></div>
            <div className="border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">WALLET</span><p className="mt-2 truncate text-xl text-[#f7f8ff]">{walletAddress ? 'READY' : 'OPTIONAL'}</p></div>
          </div>
          <p className="mt-5 text-[10px] leading-relaxed text-[#73878b]">Local play mode only. This port does not sign transactions, move SUI, or settle real wagers.</p>
        </div>
      </section>

      <section id="tables" className="border-y border-white/10 bg-[#08111f] py-14 sm:py-20">
        <div className="section-wrap">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="mono text-[10px] text-[#ff2dbd]">Choose your run</p>
              <h2 className="display mt-3 text-6xl leading-[.8] text-[#f7f8ff] sm:text-8xl">PLAY<br /><span className="text-[#67c7ff]">THE TABLE.</span></h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-[#9eadaf]">The original build’s game loops are here. Aptos and AC have been removed from the player-facing surface; every table now speaks Sui.</p>
          </div>

          <div className="mt-10 grid gap-3 md:grid-cols-3">
            {gameOptions.map((game) => {
              const Icon = game.icon;
              const active = activeGame === game.id;
              return (
                <button type="button" key={game.id} onClick={() => { if (!isPlaying) { setActiveGame(game.id); setNotice('Table selected. Set your stake and make the move.'); } }} className={`casino-game-button text-left ${active ? 'casino-game-button-active' : ''}`} data-testid={`button-casino-game-${game.id}`}>
                  <div className="flex items-start justify-between gap-4">
                    <span className="casino-game-number">{String(gameOptions.indexOf(game) + 1).padStart(2, '0')}</span>
                    <Icon size={20} />
                  </div>
                  <span className="mono mt-10 block text-[9px]">{game.kicker}</span>
                  <h3 className="display mt-2 text-4xl leading-none">{game.label}</h3>
                  <p className="mt-4 text-sm leading-relaxed text-[#9eadaf]">{game.description}</p>
                  <span className="mono mt-6 block text-[8px]">{active ? 'Table selected' : 'Open table'} {active && <Check size={12} className="ml-1 inline" />}</span>
                </button>
              );
            })}
          </div>

          <div className="casino-console mt-6 grid gap-8 border border-[#67c7ff]/30 p-5 sm:p-8 lg:grid-cols-[1.1fr_.9fr]">
            <div>
              <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-5">
                <div>
                  <span className="mono text-[9px] text-[#67c7ff]">{activeOption.kicker}</span>
                  <h3 className="display mt-2 text-5xl text-[#f7f8ff]">{activeOption.label}</h3>
                </div>
                <span className="casino-live-dot mono text-[8px] text-[#ffdf5d]"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ffdf5d]" /> LIVE</span>
              </div>

              {activeGame === 'jackpot' && (
                <div className="py-10">
                  <div className="flex justify-center gap-3 sm:gap-5" aria-label="Jackpot reels">
                    {reels.map((reel, index) => <div className="casino-reel" key={`${index}-${reel}`}><span>{reel}</span></div>)}
                  </div>
                  <div className="mt-7 text-center"><span className="mono text-[9px] text-[#73878b]">TRIPLE 7 = 5X / TRIPLE MATCH = 2X / PAIR = .5X</span></div>
                </div>
              )}

              {activeGame === 'wheel' && (
                <div className="flex flex-col items-center py-8">
                  <div className="casino-wheel-wrap">
                    <div className="casino-wheel-pointer" />
                    <div className="casino-wheel" style={{ transform: `rotate(${wheelRotation}deg)` }}>
                      {wheelSegments.map((segment, index) => <span key={`${segment.label}-${index}`} style={{ backgroundColor: segment.color, transform: `rotate(${index * 30}deg) skewY(-60deg)` }} />)}
                      <div className="casino-wheel-center"><span className="display text-2xl text-[#050817]">SPIN</span></div>
                    </div>
                  </div>
                  <span className="mono mt-6 text-[10px] text-[#ffdf5d]">{wheelResult}</span>
                </div>
              )}

              {activeGame === 'dice' && (
                <div className="py-10">
                  <div className="casino-dice-result">
                    <span className="mono text-[9px] text-[#73878b]">LAST ROLL</span>
                    <strong>{diceResult}</strong>
                    <span className="mono text-[9px] text-[#67c7ff]">/ 100</span>
                  </div>
                  <div className="mt-8">
                    <div className="flex items-center justify-between gap-4"><span className="mono text-[9px] text-[#73878b]">ROLL {diceAbove ? 'ABOVE' : 'UNDER'} {diceLine}</span><span className="mono text-[9px] text-[#ffdf5d]">{diceMultiplier.toFixed(2)}X PAYOUT</span></div>
                    <input aria-label="Dice line" type="range" min="5" max="95" value={diceLine} disabled={isPlaying} onChange={(event) => setDiceLine(Number(event.target.value))} className="casino-range mt-5 w-full" />
                    <div className="mt-3 flex justify-between text-[9px] text-[#73878b]"><span>5</span><span>50</span><span>95</span></div>
                    <button type="button" onClick={() => setDiceAbove((current) => !current)} disabled={isPlaying} className="outline-button mt-6 w-full px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]">Roll {diceAbove ? 'above' : 'under'} the line</button>
                  </div>
                </div>
              )}
            </div>

            <aside className="border-l-0 border-white/10 lg:border-l lg:pl-8">
              <div className="flex items-center gap-2 text-[#ffdf5d]"><CircleDollarSign size={16} /><span className="mono text-[9px]">STAKE CONTROL / SUI CREDITS</span></div>
              <label className="mt-7 block"><span className="mono text-[9px] text-[#73878b]">Demo stake</span><div className="mt-2 flex items-center border border-white/15 bg-[#050817]"><input type="number" min="1" max={credits} step="1" value={bet} disabled={isPlaying} onChange={(event) => setBet(Number(event.target.value))} className="w-full bg-transparent px-4 py-4 text-xl text-[#f7f8ff] outline-none" /><span className="mono pr-4 text-[9px] text-[#67c7ff]">SUI</span></div></label>
              <div className="mt-4 grid grid-cols-4 gap-2">{[10, 25, 50, 100].map((amount) => <button key={amount} type="button" disabled={isPlaying} onClick={() => setBet(Math.min(amount, credits))} className="border border-white/15 px-2 py-2 text-[9px] text-[#9eadaf] transition-colors hover:border-[#ff2dbd] hover:text-[#f7f8ff]">{amount}</button>)}</div>
              <button type="button" disabled={isPlaying || credits < 1} onClick={playActiveGame} className="lime-button mt-7 flex w-full items-center justify-center gap-2 px-4 py-4 text-xs font-bold uppercase tracking-[.14em]" data-testid="button-casino-play">{isPlaying ? 'Round in progress' : activeGame === 'wheel' ? 'Spin the wheel' : activeGame === 'dice' ? 'Roll the dice' : 'Pull the lever'} <Zap size={16} /></button>
              <p className="mt-4 min-h-[40px] text-xs leading-relaxed text-[#ddff3f]" role="status">{notice}</p>
              <div className="mt-6 border-t border-white/10 pt-5">
                <div className="flex items-center justify-between"><span className="mono text-[9px] text-[#73878b]">Recent runs</span><Trophy size={15} className="text-[#ffdf5d]" /></div>
                <div className="mt-3 space-y-2">
                  {history.length ? history.slice(0, 4).map((entry, index) => <div key={`${entry.game}-${index}`} className="flex items-center justify-between gap-3 border border-white/10 bg-white/[.02] px-3 py-2 text-[10px]"><span className="truncate text-[#d8daeb]">{entry.game} / {entry.result}</span><span className={entry.won ? 'text-[#ffdf5d]' : 'text-[#73878b]'}>{entry.won ? `+${entry.amount.toFixed(2)}` : `-${entry.amount.toFixed(2)}`}</span></div>) : <p className="text-[10px] text-[#73878b]">No runs logged yet.</p>}
                </div>
              </div>
            </aside>
          </div>

          {walletNotice && <p className="mt-5 text-xs text-[#ffdf5d]" role="status">{walletNotice}</p>}
          <div className="mt-8 flex items-start gap-3 border-l-2 border-[#ff2dbd] bg-[#ff2dbd]/[.06] p-4 text-xs leading-relaxed text-[#d8daeb]">
            <ShieldAlert className="mt-0.5 shrink-0 text-[#ff2dbd]" size={17} />
            <p><strong className="text-[#ff2dbd]">Chain conversion note.</strong> The supplied casino source used Firebase balances and Aptos wallet adapters; it did not include a real wagering contract. This Jason Labs port changes the player-facing currency to SUI and supports Sui wallet identity connection, while keeping rounds local until a published Sui game contract exists.</p>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[#050817] py-7">
        <div className="section-wrap flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <div><span className="display text-2xl text-[#f7f8ff]">$JASON <span className="text-[#ff2dbd]">/</span> HOUSE RULES</span><span className="mono mt-1 block text-[8px] text-[#73878b]">Jason Labs · Sui · no blind transactions</span></div>
          <div className="flex items-center gap-2 text-[#67c7ff]"><Sparkles size={15} /><span className="mono text-[9px]">Keep driving responsibly</span></div>
        </div>
      </footer>
    </main>
  );
}