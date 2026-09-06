import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  Clock3,
  Filter,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  WalletCards,
  X,
} from 'lucide-react';
import jasonBettingArt from '@assets/image_1788729755540.png';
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

function FixtureCard({ fixture, onSelect }: { fixture: EspnFixture; onSelect: (fixture: EspnFixture) => void }) {
  return (
    <article className="betting-fixture-card">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="betting-sport-chip">{fixture.sportLabel}</span>
          <span className="mono truncate text-[9px] text-[#73878b]">{fixture.leagueLabel}</span>
        </div>
        <span className="betting-live-pill"><span className="status-dot mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" /> UPCOMING</span>
      </div>
      <div className="mt-6">
        <span className="mono text-[9px] text-[#67c7ff]">{formatFixtureDate(fixture.startTime)} / {formatFixtureTime(fixture.startTime)}</span>
        <h3 className="display mt-3 text-3xl leading-[.95] text-[#f7f8ff] sm:text-4xl">{fixture.away}</h3>
        <div className="my-2 flex items-center gap-3 text-[#73878b]"><span className="h-px w-8 bg-white/15" /><span className="mono text-[9px]">AT</span><span className="h-px flex-1 bg-white/15" /></div>
        <h3 className="display text-3xl leading-[.95] text-[#f7f8ff] sm:text-4xl">{fixture.home}</h3>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 border-y border-white/10 py-4">
        <div><span className="mono text-[8px] text-[#73878b]">VENUE</span><p className="mt-1 truncate text-xs text-[#d8daeb]">{fixture.venue || 'Venue TBA'}</p></div>
        <div><span className="mono text-[8px] text-[#73878b]">MARKET</span><p className="mt-1 text-xs text-[#ddff3f]">JASON P2P</p></div>
      </div>
      <button type="button" onClick={() => onSelect(fixture)} className="lime-button mt-5 flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid={`button-open-fixture-${fixture.id}`}>
        Open JASON market <ArrowUpRight size={14} />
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
        <header className="betting-art-toolbar">
          <a href={import.meta.env.BASE_URL} className="betting-art-home" data-testid="link-betting-home" aria-label="Back to JASON home">
            <ArrowLeft size={16} />
          </a>
          <div className="relative flex items-center gap-3">
            <span className="hidden text-right sm:block"><span className="mono block text-[8px] text-[#73878b]">Wallet / {network || 'not connected'}</span><span className="text-xs text-[#d8daeb]">{account ? shortenAddress(account.address) : 'Not connected'}</span></span>
            <button type="button" onClick={() => setWalletPickerOpen((open) => !open)} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-betting-connect"><WalletCards size={14} /> {account ? 'Change wallet' : 'Connect wallet'}</button>
            <ConnectModal open={walletPickerOpen} />
          </div>
        </header>
        <div className="betting-art-panel">
          <div className="betting-art-panel-copy">
            <div className="flex flex-wrap items-center gap-2"><span className="betting-kicker"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" /> ESPN fixture intelligence</span><span className="mono text-[9px] text-[#73878b]">JASON / P2P SPORTS</span></div>
            <h1 className="display mt-3 text-4xl leading-none text-[#f7f8ff] sm:text-6xl">PICK THE <span className="text-[#ddff3f]">SIGNAL.</span></h1>
            <p className="mt-3 max-w-2xl text-xs leading-relaxed text-[#b4bdbe] sm:text-sm">Real upcoming fixtures. JASON betting stays read-only until the dedicated Sui sports rail is published and verified.</p>
            <div className="mt-4 flex flex-wrap gap-2"><a href="#fixtures" className="lime-button inline-flex items-center gap-2 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[.12em]">Open betting board <ChevronDown size={14} /></a><a href={`${import.meta.env.BASE_URL}casino`} className="outline-button inline-flex items-center gap-2 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[.12em]">JASON tables <ArrowUpRight size={14} /></a></div>
          </div>
        </div>
      </section>

      <section id="fixtures" className="section-wrap scroll-mt-24 pb-24">
        <div className="betting-section-head">
          <div><span className="mono text-[9px] text-[#ff2dbd]">01 / LIVE FIXTURES</span><h2 className="display mt-3 text-5xl text-[#f7f8ff] sm:text-7xl">THE BOARD</h2></div>
          <div className="flex items-center gap-3"><span className="hidden mono text-[9px] text-[#73878b] sm:inline">{fixtures.length} upcoming / 7 day window</span><button type="button" onClick={() => void loadFixtures(true)} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" disabled={refreshing}><RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh</button></div>
        </div>
        <div className="betting-filter-row mt-8"><Filter size={15} className="text-[#73878b]" />{sports.map((sport) => <button key={sport} type="button" onClick={() => setActiveSport(sport)} className={`betting-filter ${activeSport === sport ? 'is-active' : ''}`}>{sport}</button>)}</div>
        {feedNote && <p className="mt-5 flex items-center gap-2 text-[11px] text-[#73878b]"><Check size={13} className="text-[#ddff3f]" /> {feedNote}</p>}
        {error && <div className="betting-state betting-state-error mt-8"><CircleAlert size={20} className="text-[#ff6955]" /><div><strong>Fixture feed offline</strong><p>{error}</p></div><button type="button" onClick={() => void loadFixtures()} className="outline-button ml-auto px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]">Retry</button></div>}
        {loading && <div className="grid gap-4 pt-8 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="betting-skeleton" />)}</div>}
        {!loading && !error && visibleFixtures.length === 0 && <div className="betting-state mt-8"><CalendarDays size={22} className="text-[#67c7ff]" /><div><strong>No upcoming {activeSport === 'All sports' ? '' : activeSport.toLowerCase()} fixtures in the feed.</strong><p>Try another sport or refresh the live ESPN schedule window.</p></div></div>}
        {!loading && visibleFixtures.length > 0 && <div className="grid gap-4 pt-8 md:grid-cols-2 xl:grid-cols-3">{visibleFixtures.map((fixture) => <FixtureCard key={fixture.id} fixture={fixture} onSelect={setSelectedFixture} />)}</div>}
      </section>

      <section className="betting-market-strip border-y border-white/10">
        <div className="section-wrap grid gap-8 py-12 lg:grid-cols-[1fr_auto] lg:items-center">
          <div><span className="mono text-[9px] text-[#67c7ff]">02 / JASON P2P MARKETS</span><h2 className="display mt-3 text-5xl text-[#f7f8ff]">YOUR CALL.<br /><span className="text-[#ff2dbd]">YOUR TERMS.</span></h2><p className="mt-5 max-w-xl text-sm leading-relaxed text-[#9eadaf]">This desk is connected to the real fixture feed, but no sports offer is invented here. The separate JASON sports contract supports native SUI and JASON escrow; the wallet flow stays safely read-only until its published mainnet package is configured.</p></div>
          <div className="betting-market-status"><Sparkles size={24} className="text-[#ddff3f]" /><div><span className="mono text-[9px] text-[#ddff3f]">MARKET STATUS</span><strong className="mt-2 block text-2xl text-[#f7f8ff]">{jasonSportsConfig.enabled ? 'Mainnet rail configured' : 'Contract publish required'}</strong><span className="mt-2 block text-xs leading-relaxed text-[#9eadaf]">{jasonSportsConfig.enabled ? 'JASON sports package detected / verify ABI before signing' : '0 live sports offers / no funds at risk'}</span></div></div>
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