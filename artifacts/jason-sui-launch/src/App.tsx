import { type ReactNode, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, CarFront, ChevronDown, Copy, Disc3, FileText, Menu, Radio, ShieldAlert, Sparkles, X, Zap } from 'lucide-react';
import jasonLogo from '@assets/image_1787753128912.png';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';

const queryClient = new QueryClient();

const navItems = [
  { label: 'The story', href: '#story' },
  { label: 'Jason file', href: '#file' },
  { label: 'Launch', href: '#launch' },
  { label: 'Crew', href: '#crew' },
];

function Countdown() {
  const target = new Date('2026-08-27T20:00:00-04:00').getTime();
  const calculate = () => {
    const difference = Math.max(0, target - Date.now());
    return {
      days: Math.floor(difference / 86400000),
      hours: Math.floor((difference / 3600000) % 24),
      minutes: Math.floor((difference / 60000) % 60),
      seconds: Math.floor((difference / 1000) % 60),
    };
  };
  const [time, setTime] = useState(calculate);
  useEffect(() => {
    const timer = window.setInterval(() => setTime(calculate()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const units = [
    ['days', time.days],
    ['hours', time.hours],
    ['minutes', time.minutes],
    ['seconds', time.seconds],
  ] as const;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="countdown-launch">
      {units.map(([label, value]) => (
        <div key={label} className="count-box px-4 py-4 sm:px-5 sm:py-5">
          <strong className="display block text-5xl leading-none text-[#f5efd9] sm:text-6xl" data-testid={`countdown-${label}`}>{String(value).padStart(2, '0')}</strong>
          <span className="mono mt-2 block text-[9px] text-[#74d5e8]">{label}</span>
        </div>
      ))}
    </div>
  );
}

function Nav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  return (
    <header className="fixed inset-x-0 top-0 z-30 border-b border-white/10 bg-[#08131f]/85 backdrop-blur-md">
      <div className="section-wrap flex h-[74px] items-center justify-between">
        <a href="#" onClick={closeMenu} className="group flex items-center gap-3" data-testid="link-brand-home">
          <span className="grid h-9 w-9 place-items-center rounded-full border border-[#ddff3f] text-[#ddff3f] transition-transform group-hover:rotate-[-18deg]"><CarFront size={18} strokeWidth={2.5} /></span>
          <span className="display text-3xl tracking-wide text-[#f5efd9]">$JASON</span>
        </a>
        <nav className="hidden items-center gap-8 md:flex" aria-label="Main navigation">
          {navItems.map((item) => <a key={item.href} href={item.href} className="nav-link mono text-[10px]" data-testid={`link-nav-${item.label.replace(' ', '-')}`}>{item.label}</a>)}
        </nav>
        <a href="#crew" className="lime-button hidden items-center gap-2 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[.14em] md:flex" data-testid="button-nav-join">
          Join the crew <ArrowUpRight size={14} />
        </a>
        <button type="button" className="border border-white/20 p-2 text-[#f5efd9] md:hidden" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} data-testid="button-mobile-menu">
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>
      {menuOpen && (
        <nav className="mobile-menu section-wrap border-t border-white/10 py-5 md:hidden" aria-label="Mobile navigation">
          <div className="flex flex-col gap-5">
            {navItems.map((item) => <a key={item.href} href={item.href} onClick={closeMenu} className="nav-link mono text-xs" data-testid={`link-mobile-${item.label.replace(' ', '-')}`}>{item.label}</a>)}
            <a href="#crew" onClick={closeMenu} className="lime-button flex w-fit items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-mobile-join">Join the crew <ArrowUpRight size={14} /></a>
          </div>
        </nav>
      )}
    </header>
  );
}

function Home() {
  const [copyNotice, setCopyNotice] = useState('');
  const copyContract = async () => {
    const contract = 'TBA';
    if (contract === 'TBA') {
      setCopyNotice('Contract is still TBA — check back on launch night.');
      window.setTimeout(() => setCopyNotice(''), 4200);
      return;
    }
    await navigator.clipboard.writeText(contract);
    setCopyNotice('Contract copied.');
  };

  return (
    <main className="jason-page min-h-[100dvh]">
      <Nav />

      <section className="relative isolate min-h-[780px] overflow-hidden pt-[74px]" id="top">
        <div className="grid-paper absolute inset-0 -z-10 opacity-30" />
        <div className="absolute left-[-14vw] top-[18%] -z-10 h-px w-[68vw] rotate-[-10deg] bg-[#ff6955]/40" />
        <div className="absolute right-[-12vw] top-[38%] -z-10 h-px w-[55vw] rotate-[13deg] bg-[#74d5e8]/30" />
        <div className="section-wrap relative flex min-h-[706px] flex-col justify-center py-14 lg:grid lg:grid-cols-[1.07fr_.93fr] lg:items-center lg:gap-8">
          <div className="relative z-10 max-w-[720px]">
            <div className="reveal flex items-center gap-3 text-[#ddff3f]">
              <span className="status-dot h-2 w-2 rounded-full bg-[#ddff3f]" />
              <span className="mono text-[10px]">Sui chain / dispatch 001</span>
            </div>
            <h1 className="hero-title display reveal reveal-delay-1 mt-6 max-w-[760px] text-[#f5efd9]">
              THE SUI<br /><span className="text-[#ddff3f]">DRIVER</span><br />JUST PULLED UP.
            </h1>
            <p className="reveal reveal-delay-2 mt-7 max-w-[500px] text-base leading-relaxed text-[#b4bdbe] sm:text-lg">
              From Vice City to the Sui chain. No permission. No brakes. Just JASON.
            </p>
            <div className="reveal reveal-delay-3 mt-9 flex flex-wrap items-center gap-3">
              <a href="#launch" className="lime-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-hero-launch">
                Enter launch night <ArrowDownRight size={17} />
              </a>
              <a href="#story" className="outline-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-hero-story">
                Meet Jason <ChevronDown size={16} />
              </a>
            </div>
          </div>
          <div className="hero-visual relative mt-8 flex items-center justify-center lg:mt-0">
            <div className="absolute left-1/2 top-1/2 h-[min(77vw,450px)] w-[min(77vw,450px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#74d5e8]/25" />
            <div className="absolute left-1/2 top-1/2 h-[min(62vw,360px)] w-[min(62vw,360px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#ff6955]/40" />
            <div className="absolute right-[5%] top-[8%] z-20 rotate-[8deg] bg-[#ddff3f] px-3 py-2 text-[10px] font-bold uppercase tracking-[.16em] text-[#08131f]">Wanted on Sui</div>
            <div className="logo-orbit reveal reveal-delay-2">
              <img src={jasonLogo} alt="Jason — the Sui driver" data-testid="img-jason-logo" />
            </div>
            <div className="logo-caption absolute bottom-[4%] left-[1%] z-20 max-w-[175px] rotate-[-5deg] p-3 text-[10px] leading-relaxed text-[#f7f8ff]">
              <span className="mono mb-1 block text-[8px] text-[#74d5e8]">Case file</span>
              The original passenger-seat legend.
            </div>
          </div>
        </div>
        <div className="road-light absolute bottom-[38px] left-0 h-[3px] w-1/3 bg-[#ddff3f]/70 blur-[1px]" />
        <div className="absolute bottom-0 left-0 right-0 h-[76px] border-t border-white/10 bg-[#091723]/80">
          <div className="section-wrap flex h-full items-center justify-between gap-5">
            <span className="mono text-[9px] text-[#73878b]">Independent community meme project</span>
            <span className="hidden text-right text-[10px] text-[#73878b] sm:block">Late night / Florida / Sui</span>
          </div>
        </div>
      </section>

      <div className="overflow-hidden border-y border-white/10 bg-[#ddff3f] py-3 text-[#08131f]" aria-label="JASON ticker">
        <div className="ticker-track flex w-max items-center gap-10 whitespace-nowrap">
          {Array.from({ length: 8 }, (_, index) => <span key={index} className="display flex items-center gap-10 text-2xl"><span>BAD DECISIONS. FAST CARS. BIG CHARTS.</span><Zap size={17} fill="currentColor" /></span>)}
        </div>
      </div>

      <section id="story" className="section-wrap scroll-mt-24 py-24 sm:py-32">
        <div className="grid gap-12 lg:grid-cols-[.8fr_1.2fr] lg:gap-24">
          <div>
            <p className="mono text-[10px] text-[#ff6955]">01 / The driver</p>
            <h2 className="display mt-4 text-7xl leading-[.82] text-[#f5efd9] sm:text-8xl">MEET<br /><span className="text-[#74d5e8]">JASON.</span></h2>
          </div>
          <div className="max-w-[620px]">
            <p className="text-2xl leading-tight text-[#f5efd9] sm:text-4xl">A reckless, charismatic driver with one setting: full send.</p>
            <div className="mt-8 grid gap-7 border-t border-white/15 pt-7 sm:grid-cols-2">
              <p className="text-sm leading-relaxed text-[#9eadaf]">He knows every shortcut, never checks the map, and somehow always arrives exactly when the chart starts moving. This is an unofficial community project built for the people in the passenger seat.</p>
              <div className="border-l-2 border-[#ff6955] pl-5">
                <p className="display text-3xl leading-none text-[#ff6955]">No permission.<br />No brakes.</p>
                <p className="mono mt-4 text-[9px] text-[#73878b]">— Jason, probably</p>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-20 grid gap-3 sm:grid-cols-3">
          <div className="clip border border-[#74d5e8]/30 bg-[#0d1c2b] p-6 sm:translate-y-6">
            <Radio className="text-[#74d5e8]" size={22} /><p className="mono mt-10 text-[10px] text-[#74d5e8]">Origin</p><p className="display mt-2 text-4xl text-[#f5efd9]">Vice City energy</p>
          </div>
          <div className="clip border border-[#ff6955]/30 bg-[#0d1c2b] p-6">
            <CarFront className="text-[#ff6955]" size={22} /><p className="mono mt-10 text-[10px] text-[#ff6955]">Method</p><p className="display mt-2 text-4xl text-[#f5efd9]">Drive first. Ask never.</p>
          </div>
          <div className="clip border border-[#ddff3f]/30 bg-[#0d1c2b] p-6 sm:translate-y-12">
            <Disc3 className="text-[#ddff3f]" size={22} /><p className="mono mt-10 text-[10px] text-[#ddff3f]">Destination</p><p className="display mt-2 text-4xl text-[#f5efd9]">The Sui chain</p>
          </div>
        </div>
      </section>

      <section id="file" className="scroll-mt-24 border-y border-white/10 bg-[#0a1724] py-24 sm:py-32">
        <div className="section-wrap grid gap-12 lg:grid-cols-[.92fr_1.08fr] lg:gap-20">
          <div>
            <p className="mono text-[10px] text-[#74d5e8]">02 / Evidence locker</p>
            <h2 className="display mt-4 text-7xl leading-[.82] text-[#f5efd9] sm:text-8xl">THE<br /><span className="text-[#ff6955]">JASON</span><br />FILE.</h2>
            <p className="mt-7 max-w-sm text-sm leading-relaxed text-[#9eadaf]">Everything you need to know. Nothing made up. The blanks stay blank until launch night.</p>
            <div className="stamp mt-10 inline-block px-4 py-3 text-center"><span className="display text-3xl leading-none">CLASSIFIED</span><span className="mono block text-[8px]">SUI COMMUNITY ARCHIVE</span></div>
          </div>
          <div className="border border-white/15 bg-[#0d1c2b] p-5 sm:p-8">
            <div className="mb-7 flex items-center justify-between">
              <span className="flex items-center gap-2 text-[#f5efd9]"><FileText size={17} className="text-[#ddff3f]" /><span className="mono text-[10px]">jason_file_001.txt</span></span>
              <span className="mono text-[9px] text-[#73878b]">CONFIDENTIAL</span>
            </div>
            <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Ticker</span><strong className="text-sm text-[#ddff3f]">$JASON</strong></div>
            <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Network</span><strong className="text-sm text-[#74d5e8]">Sui</strong></div>
            <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Supply</span><strong className="text-sm text-[#f5efd9]">TBA</strong></div>
            <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Liquidity</span><strong className="text-sm text-[#f5efd9]">TBA</strong></div>
            <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Contract</span><strong className="text-sm text-[#f5efd9]">TBA</strong></div>
            <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Launch</span><strong className="text-sm text-[#ff6955]">27.08.26 / TBA</strong></div>
            <button type="button" onClick={copyContract} className="outline-button mt-7 flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-copy-contract">
              <Copy size={15} /> Copy contract address
            </button>
            {copyNotice && <p className="mt-3 text-center text-xs text-[#ddff3f]" role="status" data-testid="status-contract">{copyNotice}</p>}
          </div>
        </div>
      </section>

      <section id="launch" className="scroll-mt-24 relative overflow-hidden py-24 sm:py-32">
        <div className="absolute right-[-8%] top-[12%] -z-0 h-64 w-64 rounded-full border border-[#ff6955]/25 sm:h-96 sm:w-96" />
        <div className="absolute left-[-7%] bottom-[-12%] -z-0 h-72 w-72 rounded-full border border-[#ddff3f]/20 sm:h-[28rem] sm:w-[28rem]" />
        <div className="section-wrap relative z-10">
          <div className="max-w-3xl">
            <p className="mono text-[10px] text-[#ff6955]">03 / Launch night</p>
            <h2 className="display mt-4 text-8xl leading-[.8] text-[#f5efd9] sm:text-[10rem]">JASON'S<br /><span className="text-[#ddff3f]">COMING.</span></h2>
            <div className="mt-9 flex items-center gap-3"><span className="status-dot h-2 w-2 rounded-full bg-[#ff6955]" /><span className="mono text-[10px] text-[#ffb0a4]">Mark the date. Tell the group chat.</span></div>
          </div>
          <div className="mt-14 grid gap-8 lg:grid-cols-[1.2fr_.8fr] lg:items-end">
            <div>
              <p className="display mb-5 text-5xl text-[#74d5e8] sm:text-6xl">27.08.26</p>
              <Countdown />
            </div>
            <div className="border-l-2 border-[#ddff3f] pl-6 text-sm leading-relaxed text-[#a9b4b4]">
              <p className="text-lg text-[#f5efd9]">JASON DOESN'T CHASE TRENDS.<br /><span className="text-[#ddff3f]">JASON IS THE TREND.</span></p>
              <p className="mt-5">The route is set. The details unlock when the driver pulls up.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-white/10 bg-[#0a1724] py-20 sm:py-24">
        <div className="section-wrap">
          <div className="mb-8 flex items-end justify-between gap-5"><div><p className="mono text-[10px] text-[#74d5e8]">04 / Street reports</p><h2 className="display mt-3 text-6xl text-[#f5efd9] sm:text-7xl">SIGHTINGS.</h2></div><span className="mono hidden text-[9px] text-[#73878b] sm:block">Community transmissions / 04</span></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['WANTED', 'for excessive chart presence.', '#ff2dbd'],
              ['WASTED', 'no — just taking a victory lap.', '#67c7ff'],
              ['BROKE', 'the internet, not the bank.', '#ff2dbd'],
              ['SUI', 'said he would be here.', '#f7f8ff'],
            ].map(([title, copy, color], index) => (
              <div key={title} className="meme-tile border border-white/15 bg-[#0d1c2b] p-5" data-testid={`card-sighting-${index}`}>
                <div className="flex items-start justify-between"><span className="display text-4xl" style={{ color }}>{title}</span><ArrowUpRight size={17} style={{ color }} /></div>
                <p className="mt-16 text-sm leading-relaxed text-[#9eadaf]">{copy}</p>
                <div className="mt-6 h-1 w-12" style={{ backgroundColor: color }} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="crew" className="scroll-mt-24 relative py-24 sm:py-32">
        <div className="section-wrap">
          <div className="mx-auto max-w-3xl text-center">
            <Sparkles className="mx-auto text-[#ddff3f]" size={24} />
            <h2 className="display mt-5 text-7xl leading-[.82] text-[#f5efd9] sm:text-9xl">WELCOME TO<br /><span className="text-[#ddff3f]">THE JASON CREW.</span></h2>
            <p className="mx-auto mt-7 max-w-lg text-sm leading-relaxed text-[#9eadaf]">No roadmap cosplay. No promises dressed as facts. Just a community, a character, and one very loud arrival on Sui.</p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <a href="#file" className="lime-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-crew-file">Read the file <FileText size={16} /></a>
              <a href="#top" className="outline-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-crew-top">Back to the top <ArrowUpRight size={16} /></a>
            </div>
          </div>
          <div className="mt-20 hairline" />
          <div className="mt-7 grid gap-7 text-xs text-[#73878b] md:grid-cols-[1fr_auto_1fr] md:items-end">
            <p className="max-w-sm leading-relaxed"><ShieldAlert className="mb-3 text-[#ff6955]" size={19} /><strong className="block font-semibold text-[#c5cdca]">Independent / unofficial community project.</strong> Not affiliated with any game studio, publisher, or existing fictional character franchise.</p>
            <p className="mono text-[9px] text-[#ddff3f] md:text-center">SUI / 2026 / JASON</p>
            <p className="max-w-sm leading-relaxed md:text-right"><strong className="block font-semibold text-[#c5cdca]">Speculative crypto warning.</strong> $JASON is a meme project. Do your own research. Never risk what you cannot afford to lose.</p>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[#06101a] py-6">
        <div className="section-wrap flex flex-col items-center justify-between gap-4 sm:flex-row">
          <span className="display text-2xl text-[#f5efd9]">$JASON <span className="text-[#ddff3f]">/</span> NO BRAKES</span>
          <span className="mono text-[9px] text-[#536b70]">Built for the passenger seat.</span>
          <a href="#top" className="flex items-center gap-2 text-[#74d5e8] transition-colors hover:text-[#ddff3f]" data-testid="link-footer-top"><span className="mono text-[9px]">Back up</span><ArrowUpRight size={14} /></a>
        </div>
      </footer>
    </main>
  );
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Home} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;