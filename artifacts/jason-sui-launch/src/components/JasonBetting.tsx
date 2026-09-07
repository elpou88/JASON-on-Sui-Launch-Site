import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ArrowDown,
  BarChart3,
  CalendarDays,
  Check,
  CircleAlert,
  ChevronRight,
  Clock3,
  Filter,
  Gauge,
  Info,
  RefreshCw,
  Sparkles,
  Shield,
  SlidersHorizontal,
  WalletCards,
} from 'lucide-react';
import jasonBettingArt from '@assets/jason-betting-art-clean.png';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { getUpcomingEspnFixtures, supportedSports } from '@/lib/espn';
import { jasonSportsConfig } from '@/lib/jason-sports-config';
import type { EspnFixture } from '@/types/jason-betting';

const refreshMs = 45_000;
const mainnet = 'mainnet';

function formatFixtureDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(value));
}

function formatFixtureTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(value));
}

function shortenAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function sportCardClass(sport: string) {
  return `betting-card-${sport.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
}

function TeamLogo({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <span className={`betting-team-badge ${!src || failed ? 'betting-team-badge-empty' : ''}`} aria-hidden="true">
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : <Shield size={14} strokeWidth={1.8} />}
    </span>
  );
}

function FixtureCard({ fixture, onSelect, selected }: { fixture: EspnFixture; onSelect: (fixture: EspnFixture) => void; selected: boolean }) {
  return (
    <article className={`betting-fixture-card ${sportCardClass(fixture.sport)} ${selected ? 'is-selected' : ''}`}>
      <div className="betting-card-glow" aria-hidden="true" />
      <div className="betting-card-topline flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="betting-sport-chip"><span className="betting-sport-mark">{fixture.sportLabel.slice(0, 3).toUpperCase()}</span>{fixture.sportLabel}</span>
          <span className="mono truncate text-[9px] text-[#73878b]">{fixture.leagueLabel}</span>
        </div>
        <span className="betting-live-pill"><span className="status-dot mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" /> UPCOMING</span>
      </div>
      <div className="betting-fixture-teams betting-matchup mt-6">
        <span className="betting-fixture-date mono text-[9px] text-[#67c7ff]">{formatFixtureDate(fixture.startTime)} / {formatFixtureTime(fixture.startTime)}</span>
        <div className="betting-team-row">
          <TeamLogo src={fixture.awayLogo} />
          <h3 className="betting-fixture-team display mt-3 text-3xl leading-[.95] text-[#f7f8ff] sm:text-4xl">{fixture.away}</h3>
        </div>
        <div className="betting-match-divider my-2 flex items-center gap-3 text-[#73878b]"><span className="h-px w-8 bg-white/15" /><span className="mono text-[9px]">AT</span><span className="h-px flex-1 bg-white/15" /></div>
        <div className="betting-team-row">
          <TeamLogo src={fixture.homeLogo} />
          <h3 className="betting-fixture-team display text-3xl leading-[.95] text-[#f7f8ff] sm:text-4xl">{fixture.home}</h3>
        </div>
      </div>
      <div className="betting-card-meta mt-6 grid grid-cols-2 gap-3 border-y border-white/10 py-4">
        <div><span className="mono text-[8px] text-[#73878b]">VENUE</span><p className="mt-1 truncate text-xs text-[#d8daeb]">{fixture.venue || 'Venue TBA'}</p></div>
        <div><span className="mono text-[8px] text-[#73878b]">MARKET</span><p className="mt-1 text-xs text-[#ddff3f]">JASON P2P</p></div>
      </div>
      <button type="button" onClick={() => onSelect(fixture)} className="betting-card-action lime-button mt-5 flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid={`button-open-fixture-${fixture.id}`}>
        {selected ? 'In betslip' : 'Build P2P line'} <ArrowUpRight size={14} />
      </button>
    </article>
  );
}

type BetSelection = 'home' | 'away' | 'draw';

type BetslipProps = {
  fixture: EspnFixture | null;
  selection: BetSelection;
  setSelection: (selection: BetSelection) => void;
  odds: string;
  setOdds: (odds: string) => void;
  stake: string;
  setStake: (stake: string) => void;
  currency: 'SUI' | 'JASON';
  setCurrency: (currency: 'SUI' | 'JASON') => void;
  account?: { address: string } | null;
  notice: string;
  onStage: () => void;
  enabled: boolean;
};

function Betslip({ fixture, selection, setSelection, odds, setOdds, stake, setStake, currency, setCurrency, account, notice, onStage, enabled }: BetslipProps) {
  const decimalOdds = Number(odds);
  const makerStake = Number(stake);
  const validOdds = Number.isFinite(decimalOdds) && decimalOdds >= 1.01 && decimalOdds <= 10;
  const validStake = Number.isFinite(makerStake) && makerStake > 0;
  const takerStake = validOdds && validStake ? makerStake * (decimalOdds - 1) : 0;
  const matchedPot = validOdds && validStake ? makerStake + takerStake : 0;
  const projectedPayout = matchedPot * 0.975;
  const impliedProbability = validOdds ? (100 / decimalOdds).toFixed(1) : '—';
  const oddsError = odds && !validOdds;

  return (
    <aside className={`betting-betslip ${fixture ? 'has-selection' : 'is-empty'}`} aria-label="P2P betslip">
      <div className="betting-betslip-scanline" aria-hidden="true" />
      <div className="betting-betslip-header">
        <div>
          <div className="betting-slip-eyebrow"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" /> P2P CREATOR MODE</div>
          <h3 className="display mt-2 text-3xl text-[#f7f8ff]">BETSLIP<span className="text-[#ff2dbd]">.</span></h3>
        </div>
        <div className="betting-betslip-counter"><BarChart3 size={13} /> {fixture ? '01' : '00'} <span>LINE</span></div>
      </div>

      {!fixture ? (
        <div className="betting-betslip-empty">
          <div className="betting-betslip-empty-icon"><SlidersHorizontal size={22} /></div>
          <strong>Build your own line</strong>
          <p>Pick a fixture from the board. You choose the side, stake, and odds another wallet can accept.</p>
          <div className="betting-slip-hint"><ChevronRight size={13} /> Select any matchup to start</div>
        </div>
      ) : (
        <>
          <div className="betting-slip-matchup">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="mono text-[8px] text-[#67c7ff]">{fixture.leagueLabel} / {formatFixtureDate(fixture.startTime)}</span>
                <p className="mt-2 text-sm font-semibold leading-snug text-[#f7f8ff]">{fixture.away} <span className="text-[#73878b]">at</span> {fixture.home}</p>
              </div>
              <span className="betting-slip-live-tag">PRE</span>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[10px] text-[#9eadaf]"><Clock3 size={12} className="text-[#67c7ff]" /> {formatFixtureTime(fixture.startTime)}</div>
          </div>

          <div className="betting-slip-block">
            <div className="betting-slip-label-row"><span>01 / YOUR PICK</span><span className="text-[#ddff3f]">WINNER</span></div>
            <div className="betting-pick-grid mt-2">
              {[
                ['away', fixture.away],
                ['draw', 'Draw'],
                ['home', fixture.home],
              ].map(([value, label]) => (
                <button key={value} type="button" onClick={() => setSelection(value as BetSelection)} className={`betting-pick betting-pick-compact ${selection === value ? 'is-selected' : ''}`}>
                  <span className="truncate">{label}</span>
                  {selection === value ? <Check size={14} /> : <span className="betting-pick-dot" />}
                </button>
              ))}
            </div>
          </div>

          <div className="betting-slip-block">
            <div className="betting-slip-label-row">
              <span>02 / YOUR ODDS</span>
              <span className="betting-custom-tag"><Gauge size={11} /> CUSTOM</span>
            </div>
            <div className="betting-odds-input-wrap mt-2">
              <input value={odds} onChange={(event) => setOdds(event.target.value)} type="number" min="1.01" max="10" step="0.01" inputMode="decimal" aria-label="Your custom decimal odds" className="betting-odds-input" />
              <span className="betting-odds-suffix">DECIMAL</span>
            </div>
            <p className={`betting-input-note mt-2 ${oddsError ? 'is-error' : ''}`}>
              {oddsError ? 'Use a decimal price between 1.01 and 10.00.' : `You set the price. Implied probability: ${impliedProbability}%`}
            </p>
            <div className="betting-quick-odds mt-3">
              {['1.50', '1.80', '2.00', '2.50'].map((quickOdds) => <button key={quickOdds} type="button" onClick={() => setOdds(quickOdds)} className={odds === quickOdds ? 'is-active' : ''}>{quickOdds}x</button>)}
            </div>
          </div>

          <div className="betting-slip-block">
            <div className="betting-slip-label-row"><span>03 / YOUR STAKE</span><span className="text-[#9eadaf]">MAKER</span></div>
            <div className="betting-stake-row mt-2">
              <input value={stake} onChange={(event) => setStake(event.target.value)} type="number" min="0.001" step="0.001" inputMode="decimal" aria-label="Your maker stake" className="betting-stake-input" />
              <div className="betting-currency-toggle">{(['SUI', 'JASON'] as const).map((asset) => <button key={asset} type="button" onClick={() => setCurrency(asset)} className={currency === asset ? 'is-selected' : ''}>{asset}</button>)}</div>
            </div>
          </div>

          <div className="betting-slip-math">
            <div><span>Taker stake required</span><strong>{takerStake.toFixed(3)} {currency}</strong></div>
            <div><span>Matched pot</span><strong>{matchedPot.toFixed(3)} {currency}</strong></div>
            <div className="is-highlight"><span>Projected payout after 2.5%</span><strong>{projectedPayout.toFixed(3)} {currency}</strong></div>
          </div>

          <div className="betting-slip-disclaimer"><Info size={13} /><span>No house line. Your custom odds become the terms another wallet accepts on-chain.</span></div>
          <button type="button" onClick={onStage} disabled={!validOdds || !validStake} className="lime-button betting-slip-submit mt-4 flex w-full items-center justify-center gap-2 px-4 py-4 text-[10px] font-bold uppercase tracking-[.14em]">
            {account ? 'Stage this P2P offer' : 'Connect wallet to continue'} <WalletCards size={15} />
          </button>
          {!enabled && <p className="betting-slip-readonly mt-3"><Shield size={12} /> Live signing is safety-locked until the JASON sports rail is verified.</p>}
          {notice && <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-[#ffdf5d]" role="status"><CircleAlert size={14} className="mt-0.5 shrink-0" />{notice}</p>}
        </>
      )}
    </aside>
  );
}

export default function JasonBetting() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const network = useCurrentNetwork();
  const account = connection.account;
  const [fixtures, setFixtures] = useState<EspnFixture[]>([]);
  const [activeSport, setActiveSport] = useState('All sports');
  const [selectedFixture, setSelectedFixture] = useState<EspnFixture | null>(null);
  const [selection, setSelection] = useState<BetSelection>('home');
  const [stake, setStake] = useState('0.10');
  const [odds, setOdds] = useState('1.80');
  const [currency, setCurrency] = useState<'SUI' | 'JASON'>('SUI');
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [feedNote, setFeedNote] = useState('');
  const [notice, setNotice] = useState('');
  const requestRef = useRef<AbortController | null>(null);
  const walletModalRef = useRef<HTMLElement | null>(null);

  const loadFixtures = async (background = false) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const result = await getUpcomingEspnFixtures(controller.signal);
      setFixtures(result.fixtures);
      setFeedNote(result.failedFeeds ? `${result.failedFeeds} of ${result.feedCount} ESPN league feeds were unavailable. Showing every successful live feed.` : 'All connected ESPN league feeds are responding.');
    } catch (loadError) {
      if ((loadError as Error).name !== 'AbortError') setError('Could not connect to ESPN. Check your connection and retry the fixture feed.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadFixtures();
    const interval = window.setInterval(() => void loadFixtures(true), refreshMs);
    return () => {
      window.clearInterval(interval);
      requestRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (account) setWalletPickerOpen(false);
  }, [account]);

  useEffect(() => {
    const modal = walletModalRef.current;
    if (!modal) return;
    const handleClosed = () => setWalletPickerOpen(false);
    modal.addEventListener('closed', handleClosed);
    return () => modal.removeEventListener('closed', handleClosed);
  }, []);

  const sports = useMemo(() => ['All sports', ...supportedSports], []);
  const visibleFixtures = useMemo(() => activeSport === 'All sports' ? fixtures : fixtures.filter((fixture) => fixture.sportLabel === activeSport), [activeSport, fixtures]);
  const isMainnet = network === mainnet;

  const selectFixture = (fixture: EspnFixture) => {
    setSelectedFixture(fixture);
    setSelection('home');
    setNotice('');
  };

  const stageOffer = () => {
    if (!account) {
      setWalletPickerOpen(true);
      setNotice('Connect a Sui wallet before staging a JASON P2P offer.');
      return;
    }
    if (!isMainnet) {
      setNotice('JASON sports settlement is mainnet-only. Switch the connected wallet to Sui Mainnet.');
      return;
    }
    setNotice(jasonSportsConfig.error || 'The JASON sports settlement contract is not ready. No wallet transaction was created.');
  };

  const changeWallet = async () => {
    try {
      await dAppKit.disconnectWallet();
    } catch (error) {
      console.warn('Wallet disconnect was not acknowledged by the wallet extension.', error);
    } finally {
      setWalletPickerOpen(true);
      setNotice('Select the wallet and account you want this betting desk to use.');
    }
  };

  return (
    <main className="betting-page min-h-screen bg-[#050817] text-[#f7f8ff]">
      <section className="betting-art-frame" aria-label="JASON sports betting desk">
        <img className="betting-artwork" src={jasonBettingArt} alt="" aria-hidden="true" />
        <button type="button" onClick={() => account ? void changeWallet() : setWalletPickerOpen(true)} className="betting-art-wallet-hotspot inline-flex items-center justify-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.1em]" data-testid="button-betting-connect" aria-label={account ? `Change wallet ${shortenAddress(account.address)}` : 'Connect wallet'}>
          <WalletCards size={14} />
          <span>{account ? shortenAddress(account.address) : 'Connect wallet'}</span>
        </button>
        <ConnectModal ref={(element) => { walletModalRef.current = element; }} open={walletPickerOpen && !account} />
        <div className="betting-art-panel">
          <div className="betting-panel-intro">
            <div className="flex flex-wrap items-center gap-2"><span className="betting-kicker"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" /> ESPN fixtures</span><span className="mono text-[9px] text-[#73878b]">JASON / P2P SPORTS BOARD</span></div>
          </div>

      <section id="fixtures" className="betting-panel-section scroll-mt-24 pb-8">
        <div className="betting-section-head">
           <div><span className="mono text-[9px] text-[#ff2dbd]">01 / LIVE FIXTURES</span><h2 className="display mt-3 text-5xl text-[#f7f8ff] sm:text-7xl">THE BOARD</h2><p className="betting-section-subtitle mt-3">Find a matchup, name your price, let the other side come to you.</p></div>
          <div className="flex items-center gap-3"><span className="hidden mono text-[9px] text-[#73878b] sm:inline">{fixtures.length} upcoming / 7 day window</span><button type="button" onClick={() => void loadFixtures(true)} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" disabled={refreshing}><RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh</button></div>
        </div>
        <div className="betting-filter-row mt-8"><Filter size={15} className="text-[#73878b]" />{sports.map((sport) => <button key={sport} type="button" onClick={() => setActiveSport(sport)} className={`betting-filter ${activeSport === sport ? 'is-active' : ''}`}>{sport}</button>)}</div>
        <div className="betting-board-layout mt-8">
          <div className="betting-board-feed">
            {feedNote && <p className="flex items-center gap-2 text-[11px] text-[#73878b]"><Check size={13} className="text-[#ddff3f]" /> {feedNote}</p>}
            {error && <div className="betting-state betting-state-error mt-5"><CircleAlert size={20} className="text-[#ff6955]" /><div><strong>Fixture feed offline</strong><p>{error}</p></div><button type="button" onClick={() => void loadFixtures()} className="outline-button ml-auto px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]">Retry</button></div>}
            {loading && <div className="grid gap-4 pt-5 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="betting-skeleton" />)}</div>}
            {!loading && !error && visibleFixtures.length === 0 && <div className="betting-state mt-5"><CalendarDays size={22} className="text-[#67c7ff]" /><div><strong>No upcoming {activeSport === 'All sports' ? '' : activeSport.toLowerCase()} fixtures in the feed.</strong><p>Try another sport or refresh the live ESPN schedule window.</p></div></div>}
            {!loading && visibleFixtures.length > 0 && <div className="betting-fixtures-grid grid gap-4 pt-5 md:grid-cols-2 xl:grid-cols-3">{visibleFixtures.map((fixture) => <FixtureCard key={fixture.id} fixture={fixture} onSelect={selectFixture} selected={selectedFixture?.id === fixture.id} />)}</div>}
          </div>
          <Betslip fixture={selectedFixture} selection={selection} setSelection={setSelection} odds={odds} setOdds={setOdds} stake={stake} setStake={setStake} currency={currency} setCurrency={setCurrency} account={account} notice={notice} onStage={stageOffer} enabled={jasonSportsConfig.enabled} />
        </div>
      </section>

       <div className="betting-board-divider" role="separator"><span className="betting-board-divider-line" /><span className="betting-board-divider-label"><ArrowDown size={13} /> Scroll down for community offers</span><span className="betting-board-divider-line" /></div>

       <section id="offers" className="betting-offers-section betting-panel-section scroll-mt-24 pb-8">
         <div className="betting-section-head">
           <div><span className="mono text-[9px] text-[#ff2dbd]">02 / OPEN COMMUNITY OFFERS</span><h2 className="display mt-3 text-5xl text-[#f7f8ff]">TAKE A SIDE.<br /><span className="text-[#ddff3f]">SET THE TERMS.</span></h2></div>
           <span className="mono text-[9px] text-[#73878b]">P2P / WALLET TO WALLET</span>
         </div>
         <div className="betting-offers-layout mt-8">
           <div className="betting-offer-empty">
             <div className="betting-offer-empty-mark"><WalletCards size={24} className="text-[#67c7ff]" /></div>
             <div><span className="mono text-[9px] text-[#67c7ff]">OPEN OFFERS</span><h3 className="display mt-3 text-3xl text-[#f7f8ff]">{jasonSportsConfig.enabled ? 'No open offers yet.' : 'Offers are not live yet.'}</h3><p className="mt-3 max-w-xl text-sm leading-relaxed text-[#9eadaf]">{jasonSportsConfig.enabled ? 'When another JASON user creates a fixture offer, it will appear here for you to review and accept.' : 'The fixture feed is live, but the JASON sports settlement contract still needs to be published and configured before users can create or accept funded offers.'}</p></div>
             <button type="button" disabled={!jasonSportsConfig.enabled || visibleFixtures.length === 0} onClick={() => setSelectedFixture(visibleFixtures[0] ?? null)} className="outline-button mt-6 inline-flex items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">{jasonSportsConfig.enabled ? 'Create an offer' : 'Create offer unavailable'} <ArrowUpRight size={14} /></button>
           </div>
           <div className="betting-offer-steps">
             <span className="mono text-[9px] text-[#ddff3f]">HOW P2P ACCEPTANCE WORKS</span>
             <ol className="mt-5">
               <li><strong>01</strong><span>Choose a fixture and set your pick, odds, stake, and asset.</span></li>
               <li><strong>02</strong><span>Publish a wallet-signed offer for another JASON user to review.</span></li>
               <li><strong>03</strong><span>The other user accepts the exact terms in their wallet.</span></li>
             </ol>
           </div>
         </div>
       </section>

      <section className="betting-market-strip border-y border-white/10">
        <div className="betting-panel-section grid gap-8 py-8 lg:grid-cols-[1fr_auto] lg:items-center">
           <div><span className="mono text-[9px] text-[#67c7ff]">03 / JASON P2P MARKETS</span><h2 className="display mt-3 text-5xl text-[#f7f8ff]">YOUR CALL.<br /><span className="text-[#ff2dbd]">YOUR TERMS.</span></h2><p className="mt-5 max-w-xl text-sm leading-relaxed text-[#9eadaf]">This desk is connected to the real fixture feed, but no sports offer is invented here. The separate JASON sports contract supports native SUI and JASON escrow; the wallet flow stays safely read-only until its published mainnet package is configured.</p></div>
          <div className="betting-market-status"><Sparkles size={24} className="text-[#ddff3f]" /><div><span className="mono text-[9px] text-[#ddff3f]">MARKET STATUS</span><strong className="mt-2 block text-2xl text-[#f7f8ff]">{jasonSportsConfig.enabled ? 'Mainnet rail configured' : 'Contract publish required'}</strong><span className="mt-2 block text-xs leading-relaxed text-[#9eadaf]">{jasonSportsConfig.enabled ? 'JASON sports package detected / verify ABI before signing' : '0 live sports offers / no funds at risk'}</span></div></div>
        </div>
      </section>
        </div>
      </section>

    </main>
  );
}