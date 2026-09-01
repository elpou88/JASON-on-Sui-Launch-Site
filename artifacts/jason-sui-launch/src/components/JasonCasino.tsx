import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, CircleDollarSign, Dices, Gamepad2, RefreshCw, ShieldAlert, Sparkles, WalletCards, X, Zap } from 'lucide-react';
import { useCurrentNetwork, useDAppKit, useWalletConnection, useWallets } from '@mysten/dapp-kit-react';
import { coinWithBalance, Transaction } from '@mysten/sui/transactions';

type GameId = 'jackpot' | 'wheel' | 'dice';
type Network = 'testnet' | 'devnet' | 'mainnet';
type SubmittedRound = { game: string; digest: string };

const gameOptions: Array<{ id: GameId; label: string; kicker: string; description: string; icon: typeof Dices }> = [
  { id: 'jackpot', label: 'Jackpot', kicker: '01 / slot machine', description: 'Three reels. One clean pull. Three 7s trigger the house siren.', icon: Gamepad2 },
  { id: 'wheel', label: 'Roulette Wheel', kicker: '02 / fortune wheel', description: 'Pick a stake, spin the signal, and let the on-chain outcome decide the payout.', icon: RefreshCw },
  { id: 'dice', label: 'High / Low', kicker: '03 / dice run', description: 'Set the line, choose your side, and roll against secure Sui randomness.', icon: Dices },
];

const wheelSegments = [
  { label: 'BLUE', multiplier: '1.50X', color: '#67c7ff' },
  { label: 'HOUSE', multiplier: '—', color: '#222848' },
  { label: 'GREEN', multiplier: '1.75X', color: '#4fe0a0' },
  { label: 'HOUSE', multiplier: '—', color: '#222848' },
  { label: 'PURPLE', multiplier: '2X', color: '#a879ff' },
  { label: 'HOUSE', multiplier: '—', color: '#222848' },
  { label: 'RED', multiplier: '3X', color: '#ff6b84' },
  { label: 'HOUSE', multiplier: '—', color: '#222848' },
  { label: 'BLUE', multiplier: '1.50X', color: '#67c7ff' },
  { label: 'HOUSE', multiplier: '—', color: '#222848' },
  { label: 'YELLOW', multiplier: '5X', color: '#ffdf5d' },
  { label: 'HOUSE', multiplier: '—', color: '#222848' },
];

const expectedNetwork = ((import.meta.env.VITE_JASON_CASINO_NETWORK || 'testnet').toLowerCase() as Network);
const packageId = (import.meta.env.VITE_JASON_CASINO_PACKAGE_ID || '').trim();
const houseId = (import.meta.env.VITE_JASON_CASINO_HOUSE_ID || '').trim();
const revenueConfigId = (import.meta.env.VITE_JASON_CASINO_REVENUE_CONFIG_ID || '').trim();
const casinoConfigured = Boolean(packageId && houseId && revenueConfigId);
const mistPerSui = 1_000_000_000;

function shortenAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function formatError(error: unknown) {
  if (error instanceof Error) return error.message;
  return 'The wallet or network rejected the transaction.';
}

export default function JasonCasino() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const wallets = useWallets();
  const currentNetwork = useCurrentNetwork();
  const account = connection.account;
  const [activeGame, setActiveGame] = useState<GameId>('jackpot');
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [stake, setStake] = useState('0.01');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState(casinoConfigured ? 'Connect a Sui wallet, then submit a signed round.' : 'Contract configuration is required before on-chain play can be enabled.');
  const [balance, setBalance] = useState<string | null>(null);
  const [diceLine, setDiceLine] = useState(50);
  const [diceAbove, setDiceAbove] = useState(false);
  const [diceOutcome, setDiceOutcome] = useState<number | null>(null);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [wheelSpinning, setWheelSpinning] = useState(false);
  const [submittedRounds, setSubmittedRounds] = useState<SubmittedRound[]>([]);
  const [slotSymbols, setSlotSymbols] = useState(['7', '7', '7']);
  const [slotSpinning, setSlotSpinning] = useState(false);
  const slotTimer = useRef<number | null>(null);

  const activeOption = gameOptions.find((game) => game.id === activeGame) || gameOptions[0];
  const walletLabel = account ? `${connection.wallet?.name || 'Sui wallet'} · ${shortenAddress(account.address)}` : 'Connect a Sui wallet';
  const mistStake = Math.round(Number(stake) * mistPerSui);

  const stopSlotSpin = (symbols: string[]) => {
    if (slotTimer.current !== null) {
      window.clearInterval(slotTimer.current);
      slotTimer.current = null;
    }
    setSlotSpinning(false);
    setSlotSymbols(symbols);
  };

  const startSlotSpin = () => {
    if (slotTimer.current !== null) window.clearInterval(slotTimer.current);
    setSlotSpinning(true);
    slotTimer.current = window.setInterval(() => {
      setSlotSymbols(() => Array.from({ length: 3 }, () => String(Math.floor(Math.random() * 10))));
    }, 85);
  };

  useEffect(() => () => {
    if (slotTimer.current !== null) window.clearInterval(slotTimer.current);
  }, []);

  const refreshBalance = async (address = account?.address) => {
    if (!address) {
      setBalance(null);
      return;
    }
    try {
      const client = dAppKit.getClient(expectedNetwork);
      const response = await client.getBalance({ owner: address });
      setBalance((Number(response.balance.balance) / mistPerSui).toFixed(4));
    } catch {
      setBalance(null);
    }
  };

  useEffect(() => {
    void refreshBalance();
  }, [account?.address, currentNetwork]);

  const selectWallet = async (wallet: (typeof wallets)[number]) => {
    try {
      await dAppKit.connectWallet({ wallet });
      setWalletPickerOpen(false);
      setNotice(`Connected to ${wallet.name}. The next round will require a wallet signature.`);
    } catch (error) {
      setNotice(formatError(error));
    }
  };

  const disconnect = async () => {
    await dAppKit.disconnectWallet();
    setNotice('Wallet disconnected. No transaction was sent.');
  };

  const submitRound = async () => {
    if (!account) {
      setWalletPickerOpen(true);
      setNotice('Connect a Sui wallet before placing an on-chain round.');
      return;
    }
    if (!casinoConfigured) {
      setNotice('Set the package, House, and RevenueConfig IDs after the fee-enabled Move upgrade is published.');
      return;
    }
    if (currentNetwork !== expectedNetwork) {
      dAppKit.switchNetwork(expectedNetwork);
      setNotice(`Your wallet is on ${currentNetwork}. Switch it to ${expectedNetwork}, then submit again.`);
      return;
    }
    if (!Number.isSafeInteger(mistStake) || mistStake < 1_000_000) {
      setNotice('Enter at least 0.001 SUI. The Move contract enforces the final limits.');
      return;
    }
    if (balance !== null && Number(stake) > Number(balance)) {
      setNotice('The connected wallet does not have enough SUI for this stake plus gas.');
      return;
    }

     setIsSubmitting(true);
     if (activeGame === 'jackpot') startSlotSpin();
     if (activeGame === 'wheel') {
       setWheelSpinning(true);
       setWheelRotation((current) => current + 1440 + Math.floor(Math.random() * 360));
     }
     if (activeGame === 'dice') setDiceOutcome(null);
    setNotice('Build complete. Approve the exact SUI transaction in your wallet.');
    try {
      const tx = new Transaction();
      const [wager] = tx.splitCoins(tx.gas, [mistStake]);
      tx.moveCall({
        target: `${packageId}::casino::play_with_revenue`,
        arguments: [
          tx.object(houseId),
           tx.object(revenueConfigId),
          tx.object('0x8'),
          tx.pure.u8(activeGame === 'jackpot' ? 0 : activeGame === 'wheel' ? 1 : 2),
          tx.pure.u8(diceLine),
          tx.pure.bool(diceAbove),
          wager,
        ],
      });
      const result = await dAppKit.signAndExecuteTransaction({ transaction: tx });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'Sui rejected the transaction.');
      }
       const digest = result.Transaction.digest;
       let confirmedOutcome: number | null = null;
       try {
         const confirmation = await dAppKit.getClient(expectedNetwork).waitForTransaction({
           digest,
           include: { events: true },
         });
         if ('Transaction' in confirmation) {
           const transaction = confirmation.Transaction;
           const playEvent = transaction?.events?.find((event) => event.eventType.endsWith('::PlayEvent'));
           const outcome = playEvent?.json?.outcome;
           if (typeof outcome === 'number' || typeof outcome === 'string') {
             const parsedOutcome = Number(outcome);
             confirmedOutcome = Number.isFinite(parsedOutcome) ? parsedOutcome : null;
           }
         }
       } catch {
         confirmedOutcome = null;
       }
       if (activeGame === 'jackpot') {
         const confirmedSlotSymbols = confirmedOutcome === null
           ? null
           : String(confirmedOutcome).padStart(3, '0').slice(-3).split('');
         stopSlotSpin(confirmedSlotSymbols || ['?', '?', '?']);
       }
       if (activeGame === 'wheel') {
         setWheelSpinning(false);
         if (confirmedOutcome !== null) {
           setWheelRotation((current) => {
             const currentDegrees = ((current % 360) + 360) % 360;
             const targetDegrees = (360 - ((confirmedOutcome * 30 + currentDegrees) % 360)) % 360;
             return current + 1440 + targetDegrees;
           });
         }
       }
       if (activeGame === 'dice') setDiceOutcome(confirmedOutcome);
      setSubmittedRounds((current) => [{ game: activeOption.label, digest }, ...current].slice(0, 4));
        setNotice(confirmedOutcome !== null ? `Round confirmed on ${expectedNetwork}. Visual result settled from the on-chain PlayEvent.` : `Round confirmed on ${expectedNetwork}. Inspect the PlayEvent and payout in Sui Vision.`);
      window.setTimeout(() => void refreshBalance(account.address), 1500);
    } catch (error) {
       if (activeGame === 'jackpot') stopSlotSpin(['7', '7', '7']);
        if (activeGame === 'wheel') setWheelSpinning(false);
      setNotice(formatError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="casino-page min-h-[100dvh] text-[#f7f8ff]">
      <header className="border-b border-white/10 bg-[#070b20]/90 backdrop-blur-md">
        <div className="section-wrap flex min-h-[76px] items-center justify-between gap-5">
          <a href={import.meta.env.BASE_URL} className="flex items-center gap-3 text-[#f7f8ff]" data-testid="link-casino-home">
            <span className="grid h-10 w-10 place-items-center border border-[#ff2dbd] text-[#ff2dbd]"><ArrowLeft size={18} /></span>
            <span><span className="mono block text-[8px] text-[#67c7ff]">Jason Labs / Sui on-chain</span><span className="display text-3xl tracking-wide">$JASON CASINO</span></span>
          </a>
          <div className="relative flex items-center gap-3">
            <span className="hidden text-right sm:block"><span className="mono block text-[8px] text-[#73878b]">Wallet / {expectedNetwork}</span><span className="text-xs text-[#d8daeb]">{walletLabel}</span></span>
            {account ? <button type="button" onClick={disconnect} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-casino-disconnect"><X size={14} /> Disconnect</button> : <button type="button" onClick={() => setWalletPickerOpen((current) => !current)} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-casino-connect"><WalletCards size={14} /> Connect Sui</button>}
            {walletPickerOpen && !account && <div className="absolute right-0 top-12 z-30 w-64 border border-[#67c7ff]/50 bg-[#0b1230] p-3 shadow-2xl"><div className="mb-3 flex items-center justify-between"><span className="mono text-[9px] text-[#67c7ff]">Choose wallet</span><button type="button" onClick={() => setWalletPickerOpen(false)} aria-label="Close wallet picker"><X size={14} /></button></div>{wallets.length ? wallets.map((wallet) => <button key={wallet.name} type="button" onClick={() => void selectWallet(wallet)} className="mb-2 flex w-full items-center justify-between border border-white/10 px-3 py-3 text-left text-xs hover:border-[#ff2dbd]">{wallet.name}<ArrowLeft className="rotate-180 text-[#ff2dbd]" size={14} /></button>) : <p className="text-xs leading-relaxed text-[#9eadaf]">No Sui wallet detected. Install a compatible wallet extension and refresh.</p>}</div>}
          </div>
        </div>
      </header>

      <div className="casino-scanline pointer-events-none fixed inset-x-0 top-0 z-20 h-px" />
      <section className="section-wrap grid gap-10 py-14 lg:grid-cols-[.78fr_1.22fr] lg:items-end lg:py-20">
        <div>
          <div className="flex flex-wrap items-center gap-3"><span className="casino-badge mono text-[9px] text-[#ffdf5d]"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ffdf5d]" /> Sui casino / {expectedNetwork}</span><span className="mono text-[9px] text-[#73878b]">Move settlement / secure randomness</span></div>
          <h1 className="display mt-6 text-[clamp(4rem,11vw,8.5rem)] leading-[.78] text-[#f7f8ff]">THE HOUSE<br /><span className="text-[#ff2dbd]">JUST PULLED UP.</span></h1>
          <p className="mt-7 max-w-xl text-base leading-relaxed text-[#b4bdbe] sm:text-lg">The supplied casino games are now wired for actual Sui transaction signing. The Move package owns the vault, validates every wager, generates the outcome on-chain, and emits a public event for every round.</p>
          <div className="mt-8 flex flex-wrap gap-3"><a href="#tables" className="lime-button inline-flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]">Enter the tables <Zap size={16} /></a><a href={`${import.meta.env.BASE_URL}missions`} className="outline-button inline-flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]">Back to missions <ArrowLeft size={15} /></a></div>
        </div>
        <div className="casino-table relative border border-[#67c7ff]/30 p-5 sm:p-7">
          <div className="absolute right-5 top-5 flex items-center gap-2 text-[#67c7ff]"><CircleDollarSign size={17} /><span className="mono text-[8px]">ON-CHAIN SUI BANK</span></div>
          <span className="mono text-[9px] text-[#67c7ff]">PLAYER LEDGER / WALLET READ</span>
          <div className="mt-9 flex items-end justify-between gap-5 border-b border-white/10 pb-6"><div><p className="mono text-[9px] text-[#73878b]">Wallet balance</p><p className="mt-2 text-5xl font-semibold tabular-nums text-[#ffdf5d]">{balance === null ? '—' : balance} <span className="text-lg text-[#f7f8ff]">SUI</span></p></div><button type="button" onClick={() => void refreshBalance()} className="meme-icon-button" aria-label="Refresh wallet balance" title="Refresh wallet balance"><RefreshCw size={15} /></button></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">TABLES</span><p className="mt-2 text-xl text-[#f7f8ff]">03</p></div><div className="border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">RANDOMNESS</span><p className="mt-2 text-xl text-[#67c7ff]">MOVE</p></div><div className="border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">CONTRACT</span><p className="mt-2 truncate text-xl text-[#f7f8ff]">{casinoConfigured ? 'READY' : 'PENDING'}</p></div></div>
           <p className="mt-5 text-[10px] leading-relaxed text-[#73878b]">Your wallet signs the wager. The contract settles it, pays winners atomically, and routes a fixed 2.5% fee to the on-chain revenue wallet.</p>
        </div>
      </section>

      <section id="tables" className="border-y border-white/10 bg-[#08111f] py-14 sm:py-20">
        <div className="section-wrap">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="mono text-[10px] text-[#ff2dbd]">Choose your run</p><h2 className="display mt-3 text-6xl leading-[.8] text-[#f7f8ff] sm:text-8xl">PLAY<br /><span className="text-[#67c7ff]">THE TABLE.</span></h2></div><p className="max-w-sm text-sm leading-relaxed text-[#9eadaf]">Payouts, game rules, and secure randomness live in the published Move package—not in this React surface.</p></div>
          <div className="mt-10 grid gap-3 md:grid-cols-3">{gameOptions.map((game, index) => { const Icon = game.icon; const active = activeGame === game.id; return <button type="button" key={game.id} onClick={() => { if (!isSubmitting) { setActiveGame(game.id); setNotice('Table selected. Set your SUI stake and sign the move.'); } }} className={`casino-game-button text-left ${active ? 'casino-game-button-active' : ''}`} data-testid={`button-casino-game-${game.id}`}><div className="flex items-start justify-between gap-4"><span className="casino-game-number">{String(index + 1).padStart(2, '0')}</span><Icon size={20} /></div><span className="mono mt-10 block text-[9px]">{game.kicker}</span><h3 className="display mt-2 text-4xl leading-none">{game.label}</h3><p className="mt-4 text-sm leading-relaxed text-[#9eadaf]">{game.description}</p><span className="mono mt-6 block text-[8px]">{active ? 'Table selected' : 'Open table'} {active && <Check size={12} className="ml-1 inline" />}</span></button>; })}</div>

          <div className="casino-console mt-6 grid gap-8 border border-[#67c7ff]/30 p-5 sm:p-8 lg:grid-cols-[1.1fr_.9fr]">
            <div><div className="flex items-center justify-between gap-4 border-b border-white/10 pb-5"><div><span className="mono text-[9px] text-[#67c7ff]">{activeOption.kicker}</span><h3 className="display mt-2 text-5xl text-[#f7f8ff]">{activeOption.label}</h3></div><span className="casino-live-dot mono text-[8px] text-[#ffdf5d]"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ffdf5d]" /> ON-CHAIN</span></div>
               {activeGame === 'jackpot' && <figure className="casino-slot-stage"><div className="casino-slot-art-frame"><img className="casino-slot-art" src={`${import.meta.env.BASE_URL}jackpot-jason-art.png`} alt="Jackpot Jason artwork with three reel windows and SUI wager controls" draggable="false" /><div className="casino-slot-reel-overlay" aria-live="polite" aria-label={slotSpinning ? 'Slot reels spinning' : `Slot result ${slotSymbols.join(' ')}`}>{slotSymbols.map((symbol, index) => <div className={`casino-slot-reel-window ${slotSpinning ? 'casino-slot-reel-window-spinning' : ''}`} key={index}><span className="casino-slot-digit" key={`${index}-${symbol}`}>{symbol}</span></div>)}</div></div><figcaption className="sr-only">Jackpot Jason artwork with live reel overlays. Use the signed wager controls beside this image to place a real SUI round.</figcaption></figure>}
               {activeGame === 'wheel' && <figure className="casino-wheel-stage"><div className="casino-wheel-art-frame"><img className="casino-wheel-art" src={`${import.meta.env.BASE_URL}roulette-wheel-art.png`} alt="Roulette wheel artwork with Sui rewards and the Vice City scene" draggable="false" /><div className={`casino-wheel-spin-window ${wheelSpinning ? 'casino-wheel-spin-window-active' : ''}`} aria-live="polite" aria-label={wheelSpinning ? 'Roulette wheel spinning' : 'Roulette wheel settled from the on-chain result'} style={{ transform: `rotate(${wheelRotation}deg)` }}><img className="casino-wheel-spin-art" src={`${import.meta.env.BASE_URL}roulette-wheel-art.png`} alt="" aria-hidden="true" draggable="false" /></div><div className="casino-wheel-pointer" /></div><figcaption className="mono mt-6 text-center text-[10px] text-[#ffdf5d]">{wheelSpinning ? 'Wheel spinning / Move decides' : 'Outcome selected by Move / Random'}</figcaption></figure>}
               {activeGame === 'dice' && <div className="py-10"><figure className="casino-dice-stage"><div className={`casino-dice-art-frame ${isSubmitting ? 'casino-dice-art-frame-rolling' : ''}`}><img className="casino-dice-art" src={`${import.meta.env.BASE_URL}dice-run-art.png`} alt="High and low dice run artwork with a target number and Vice City scene" draggable="false" /><div className="casino-dice-art-target" aria-live="polite" aria-label={diceOutcome === null ? `Target ${diceLine} out of 100` : `On-chain roll result ${diceOutcome} out of 100`}><span className="mono text-[9px] text-[#ff2dbd]">{diceOutcome === null ? 'TARGET' : 'ON-CHAIN ROLL'}</span><strong>{diceOutcome ?? diceLine}</strong><span className="mono text-[10px] text-[#f7f8ff]">/ 100</span></div><span className="casino-dice-art-mode">{diceAbove ? 'ROLL ABOVE' : 'ROLL UNDER'} {diceLine}</span></div><figcaption className="mono mt-6 text-center text-[10px] text-[#ffdf5d]">{diceOutcome === null ? 'Move decides the final roll' : 'Result settled from Move / Random'}</figcaption></figure><div className="mt-8"><div className="flex items-center justify-between gap-4"><span className="mono text-[9px] text-[#73878b]">ROLL {diceAbove ? 'ABOVE' : 'UNDER'} {diceLine}</span><span className="mono text-[9px] text-[#ffdf5d]">MOVE DECIDES</span></div><input aria-label="Dice line" type="range" min="5" max="95" value={diceLine} disabled={isSubmitting} onChange={(event) => { setDiceLine(Number(event.target.value)); setDiceOutcome(null); }} className="casino-range mt-5 w-full" /><div className="mt-3 flex justify-between text-[9px] text-[#73878b]"><span>5</span><span>50</span><span>95</span></div><button type="button" onClick={() => { setDiceAbove((current) => !current); setDiceOutcome(null); }} disabled={isSubmitting} className="outline-button mt-6 w-full px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]">Roll {diceAbove ? 'above' : 'under'} the line</button></div></div>}
            </div>

             <aside className="border-l-0 border-white/10 lg:border-l lg:pl-8"><div className="flex items-center gap-2 text-[#ffdf5d]"><CircleDollarSign size={16} /><span className="mono text-[9px]">SIGN A REAL SUI WAGER</span></div><p className="mt-4 border border-[#ffdf5d]/30 bg-[#ffdf5d]/[.05] p-3 text-[10px] leading-relaxed text-[#ffdf5d]">A fixed 2.5% protocol fee is sent atomically to the configured on-chain revenue wallet on every stake.</p><label className="mt-7 block"><span className="mono text-[9px] text-[#73878b]">Stake amount</span><div className="mt-2 flex items-center border border-white/15 bg-[#050817]"><input type="number" min="0.001" step="0.001" value={stake} disabled={isSubmitting} onChange={(event) => setStake(event.target.value)} className="w-full bg-transparent px-4 py-4 text-xl text-[#f7f8ff] outline-none" /><span className="mono pr-4 text-[9px] text-[#67c7ff]">SUI</span></div></label><div className="mt-4 grid grid-cols-4 gap-2">{['0.001', '0.01', '0.05', '0.1'].map((amount) => <button key={amount} type="button" disabled={isSubmitting} onClick={() => setStake(amount)} className="border border-white/15 px-2 py-2 text-[9px] text-[#9eadaf] transition-colors hover:border-[#ff2dbd] hover:text-[#f7f8ff]">{amount}</button>)}</div><button type="button" disabled={isSubmitting} onClick={() => void submitRound()} className="lime-button mt-7 flex w-full items-center justify-center gap-2 px-4 py-4 text-xs font-bold uppercase tracking-[.14em]" data-testid="button-casino-play">{isSubmitting ? 'Waiting for wallet' : 'Sign & play'} <Zap size={16} /></button><p className="mt-4 min-h-[58px] text-xs leading-relaxed text-[#ddff3f]" role="status">{notice}</p><div className="mt-6 border-t border-white/10 pt-5"><span className="mono text-[9px] text-[#73878b]">Submitted this session</span><div className="mt-3 space-y-2">{submittedRounds.length ? submittedRounds.map((entry) => <a key={entry.digest} href={`https://suivision.xyz/txblock/${entry.digest}`} target="_blank" rel="noreferrer" className="block truncate border border-white/10 bg-white/[.02] px-3 py-2 text-[10px] text-[#67c7ff] hover:text-[#ddff3f]">{entry.game} / {entry.digest}</a>) : <p className="mt-3 text-[10px] text-[#73878b]">No signed rounds in this session.</p>}</div></div></aside>
          </div>

          <div className="mt-8 flex items-start gap-3 border-l-2 border-[#ff2dbd] bg-[#ff2dbd]/[.06] p-4 text-xs leading-relaxed text-[#d8daeb]"><ShieldAlert className="mt-0.5 shrink-0 text-[#ff2dbd]" size={17} /><p><strong className="text-[#ff2dbd]">Before mainnet.</strong> The contract is testnet-first and must be independently audited, funded through multisig custody, and reviewed for applicable gambling rules before real-money operation. AdminCap and UpgradeCap must never be placed in a browser or server secret.</p></div>
        </div>
      </section>
      <footer className="border-t border-white/10 bg-[#050817] py-7"><div className="section-wrap flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left"><div><span className="display text-2xl text-[#f7f8ff]">$JASON <span className="text-[#ff2dbd]">/</span> HOUSE RULES</span><span className="mono mt-1 block text-[8px] text-[#73878b]">Jason Labs · Sui · every round is signed</span></div><div className="flex items-center gap-2 text-[#67c7ff]"><Sparkles size={15} /><span className="mono text-[9px]">Verify the package before you play</span></div></div></footer>
    </main>
  );
}