import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ArrowDown,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
  Filter,
  RefreshCw,
  Sparkles,
  Shield,
  WalletCards,
  X,
} from 'lucide-react';
import jasonBettingArt from '@assets/jason-betting-art-clean.png';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import { useCurrentNetwork, useWalletConnection } from '@mysten/dapp-kit-react';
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

function FixtureCard({ fixture, onSelect }: { fixture: EspnFixture; onSelect: (fixture: EspnFixture) => void }) {
  return (
    <article className={`betting-fixture-card ${sportCardClass(fixture.sport)}`}>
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
        View matchup <ArrowUpRight size={14} />
      </button>
    </article>
  );
}

export default function JasonBetting() {
  const connection = useWalletConnection();
  const network = useCurrentNetwork();
  const account = connection.account;
  const [fixtures, setFixtures] = useState<EspnFixture[]>([]);
  const [activeSport, setActiveSport] = useState('All sports');
  const [selectedFixture, setSelectedFixture] = useState<EspnFixture | null>(null);
  const [selection, setSelection] = useState<'home' | 'away' | 'draw'>('home');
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

  const sports = useMemo(() => ['All sports', ...supportedSports], []);
  const visibleFixtures = useMemo(() => activeSport === 'All sports' ? fixtures : fixtures.filter((fixture) => fixture.sportLabel === activeSport), [activeSport, fixtures]);
  const selectionLabel = selectedFixture ? selection === 'home' ? selectedFixture.home : selection === 'away' ? selectedFixture.away : 'Draw' : '';
  const potentialReturn = (Number(stake) || 0) * (Number(odds) || 0);
  const isMainnet = network === mainnet;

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

  return (
    <main className="betting-page min-h-screen bg-[#050817] text-[#f7f8ff]">
      <section className="betting-art-frame" aria-label="JASON sports betting desk">
        <img className="betting-artwork" src={jasonBettingArt} alt="" aria-hidden="true" />
        <button type="button" onClick={() => setWalletPickerOpen((open) => !open)} className="betting-art-wallet-hotspot inline-flex items-center justify-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.1em]" data-testid="button-betting-connect" aria-label={account ? `Change wallet ${shortenAddress(account.address)}` : 'Connect wallet'}>
          <WalletCards size={14} />
          <span>{account ? shortenAddress(account.address) : 'Connect wallet'}</span>
        </button>
        <ConnectModal open={walletPickerOpen} />
        <div className="betting-art-panel">
          <div className="betting-panel-intro">
            <div className="flex flex-wrap items-center gap-2"><span className="betting-kicker"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" /> ESPN fixtures</span><span className="mono text-[9px] text-[#73878b]">JASON / P2P SPORTS BOARD</span></div>
          </div>

      <section id="fixtures" className="betting-panel-section scroll-mt-24 pb-8">
        <div className="betting-section-head">
          <div><span className="mono text-[9px] text-[#ff2dbd]">01 / LIVE FIXTURES</span><h2 className="display mt-3 text-5xl text-[#f7f8ff] sm:text-7xl">THE BOARD</h2></div>
          <div className="flex items-center gap-3"><span className="hidden mono text-[9px] text-[#73878b] sm:inline">{fixtures.length} upcoming / 7 day window</span><button type="button" onClick={() => void loadFixtures(true)} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" disabled={refreshing}><RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh</button></div>
        </div>
        <div className="betting-filter-row mt-8"><Filter size={15} className="text-[#73878b]" />{sports.map((sport) => <button key={sport} type="button" onClick={() => setActiveSport(sport)} className={`betting-filter ${activeSport === sport ? 'is-active' : ''}`}>{sport}</button>)}</div>
        {feedNote && <p className="mt-5 flex items-center gap-2 text-[11px] text-[#73878b]"><Check size={13} className="text-[#ddff3f]" /> {feedNote}</p>}
        {error && <div className="betting-state betting-state-error mt-8"><CircleAlert size={20} className="text-[#ff6955]" /><div><strong>Fixture feed offline</strong><p>{error}</p></div><button type="button" onClick={() => void loadFixtures()} className="outline-button ml-auto px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]">Retry</button></div>}
        {loading && <div className="grid gap-4 pt-8 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="betting-skeleton" />)}</div>}
        {!loading && !error && visibleFixtures.length === 0 && <div className="betting-state mt-8"><CalendarDays size={22} className="text-[#67c7ff]" /><div><strong>No upcoming {activeSport === 'All sports' ? '' : activeSport.toLowerCase()} fixtures in the feed.</strong><p>Try another sport or refresh the live ESPN schedule window.</p></div></div>}
         {!loading && visibleFixtures.length > 0 && <div className="betting-fixtures-grid grid gap-4 pt-8 md:grid-cols-2 xl:grid-cols-3">{visibleFixtures.map((fixture) => <FixtureCard key={fixture.id} fixture={fixture} onSelect={setSelectedFixture} />)}</div>}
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

      {selectedFixture && <div className="betting-drawer-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) setSelectedFixture(null); }}><aside className="betting-drawer" role="dialog" aria-modal="true" aria-labelledby="jason-market-title">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5"><div><span className="mono text-[9px] text-[#67c7ff]">{selectedFixture.leagueLabel} / {formatFixtureDate(selectedFixture.startTime)}</span><h2 id="jason-market-title" className="display mt-3 text-4xl leading-none text-[#f7f8ff]">BUILD YOUR<br /><span className="text-[#ddff3f]">JASON OFFER.</span></h2></div><button type="button" onClick={() => setSelectedFixture(null)} className="border border-white/15 p-2 text-[#f7f8ff]" aria-label="Close market"><X size={18} /></button></div>
        <div className="mt-6 border border-[#67c7ff]/25 bg-[#67c7ff]/[.04] p-4"><span className="mono text-[8px] text-[#73878b]">{formatFixtureTime(selectedFixture.startTime)} / UPCOMING</span><p className="mt-2 text-lg font-semibold text-[#f7f8ff]">{selectedFixture.away} <span className="text-[#73878b]">at</span> {selectedFixture.home}</p></div>
        <label className="mono mt-7 block text-[9px] text-[#73878b]">YOUR PICK</label><div className="mt-2 grid gap-2">{[['away', selectedFixture.away], ['draw', 'Draw'], ['home', selectedFixture.home]].map(([value, label]) => <button key={value} type="button" onClick={() => setSelection(value as 'home' | 'away' | 'draw')} className={`betting-pick ${selection === value ? 'is-selected' : ''}`}>{label}<span>{selection === value ? <Check size={15} /> : <span className="h-3 w-3 rounded-full border border-white/20" />}</span></button>)}</div>
        <div className="mt-6 grid grid-cols-2 gap-3"><label className="mono text-[9px] text-[#73878b]">ODDS<input value={odds} onChange={(event) => setOdds(event.target.value)} inputMode="decimal" className="meme-input mt-2 w-full" /></label><label className="mono text-[9px] text-[#73878b]">YOUR STAKE<input value={stake} onChange={(event) => setStake(event.target.value)} inputMode="decimal" className="meme-input mt-2 w-full" /></label></div>
        <div className="mt-4 flex gap-2">{(['SUI', 'JASON'] as const).map((asset) => <button key={asset} type="button" onClick={() => setCurrency(asset)} className={`betting-currency ${currency === asset ? 'is-selected' : ''}`}>{asset}</button>)}</div>
        <div className="mt-5 flex items-center justify-between border-y border-white/10 py-4 text-sm"><span className="text-[#9eadaf]">Potential matched return</span><strong className="text-[#ddff3f]">{potentialReturn.toFixed(3)} {currency}</strong></div>
        <button type="button" onClick={stageOffer} className="lime-button mt-6 flex w-full items-center justify-center gap-2 px-4 py-4 text-[10px] font-bold uppercase tracking-[.14em]">{account ? 'Prepare live JASON offer' : 'Connect wallet for live offer'} <WalletCards size={15} /></button>
        {notice && <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-[#ffdf5d]" role="status"><CircleAlert size={15} className="mt-0.5 shrink-0" />{notice}</p>}
        <p className="mt-6 flex items-start gap-2 text-[10px] leading-relaxed text-[#73878b]"><Clock3 size={14} className="mt-0.5 shrink-0" />A sports bet is not submitted, signed, or funded until the JASON settlement rail is live and you approve the exact transaction in your wallet.</p>
      </aside></div>}
    </main>
  );
}