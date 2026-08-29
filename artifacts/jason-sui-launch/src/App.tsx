import { type ReactNode, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, CarFront, ChevronDown, ChevronLeft, ChevronRight, Check, Clock3, Copy, Disc3, Download, FileText, Gamepad2, Image as ImageIcon, LockKeyhole, Menu, Radio, RefreshCw, Send, Share2, ShieldAlert, Shuffle, Sparkles, Trophy, Users, X, Zap } from 'lucide-react';
import jasonLogo from '@assets/image_1787753128912.png';
import jasonNightDrive from '@assets/generated_images/jason-night-drive.png';
import jasonCaseFile from '@assets/generated_images/jason-case-file.png';
import jasonCrewSignal from '@assets/generated_images/jason-crew-signal.png';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';

const queryClient = new QueryClient();

const navItems = [
  { label: 'World', href: '#world' },
  { label: 'Characters', href: '#story' },
  { label: 'Token', href: '#file' },
  { label: 'News', href: '#news' },
  { label: 'Community', href: '#crew' },
  { label: 'Simulator', href: '#meme-lab' },
];

const launchTransmission = 'THE SUI DRIVER JUST PULLED UP. $JASON is live on the SuiPump bonding curve.';
const suiPumpUrl = 'https://suipump.org/token/0x278af8e56c193dde4b088466de96326882de9d970e466f62da286d195116f2f9';
const tokenAddress = '0x278af8e56c193dde4b088466de96326882de9d970e466f62da286d195116f2f9';
const marketSnapshot = {
  price: '$0.000008',
  marketCap: '$8.2k',
  volume: '$7.3k',
  tradeHistory: '182 trades',
  curveProgress: '30.5%',
  raised: '2.75k SUI',
  target: '9.00k SUI',
  venue: 'Cetus',
};
const communityMissionItems = [
  {
    label: '01 / Find your crew',
    title: 'Join the open world',
    copy: 'The community starts in public channels: share ideas, create art, help new members verify the official links, and take part in open crew challenges. You do not need an NFT to be part of the community.',
    color: '#74d5e8',
  },
  {
    label: '02 / Take a mission',
    title: 'Choose your run',
    copy: 'Missions can be creative, social, or game-connected: build a poster, complete a community challenge, discover a location, or help move the story forward. Each mission will publish its rules, deadline, and eligibility before it starts.',
    color: '#ff6955',
  },
  {
    label: '03 / Prove the run',
    title: 'Submit your evidence',
    copy: 'Complete the mission, then submit the requested proof through the official channel. A community review process checks entries against the published rules instead of relying on private DMs or vague claims.',
    color: '#ddff3f',
  },
  {
    label: '04 / Build your rep',
    title: 'Earn crew status',
    copy: 'Consistent contributors build a visible reputation through roles, badges, shout-outs, and access to new community drops. Progress is about participation and contribution—not promising a token price or financial return.',
    color: '#67c7ff',
  },
  {
    label: '05 / Unlock the game layer',
    title: 'NFT holders go deeper',
    copy: 'When the Q5 utility layer is activated, eligible JASON NFT holders can connect a Sui wallet, verify ownership, and access holder-only missions or game-linked content. Final benefits will be published before activation.',
    color: '#ff2dbd',
  },
];
type Mission = {
  id: string;
  category: string;
  status: 'OPEN' | 'SOON';
  title: string;
  description: string;
  objective: string;
  requirements: string[];
  reward: string;
  access: string;
  difficulty: string;
  due: string;
  color: string;
  icon: string;
};

const missionBoard: Mission[] = [
  {
    id: 'meme-run',
    category: 'Meme contest',
    status: 'OPEN',
    title: 'The Passenger Seat Meme Run',
    description: 'Create an original $JASON meme that captures the driver, the crew, or the chaos of the open world.',
    objective: 'Make one original meme and publish it with #JASON and #Sui.',
    requirements: ['Original work only', 'Tag the official account', 'Keep it safe for work'],
    reward: '1,000 $JASON + crew feature',
    access: 'Open to everyone',
    difficulty: 'Easy run',
    due: 'Rolling drop',
    color: '#ff2dbd',
    icon: 'meme',
  },
  {
    id: 'referral-run',
    category: 'Crew challenges',
    status: 'OPEN',
    title: 'Bring One Passenger',
    description: 'Share your personal crew link with one new person and help them find the official $JASON story, token page, and community channels.',
    objective: 'Bring one new passenger through your referral link, then submit both Sui wallet addresses as proof of the introduction.',
    requirements: ['Connect a Sui wallet to create your link', 'New passenger must use a different wallet', 'Share official links only', 'Submit the referral proof packet through Telegram'],
    reward: '3,000 $JASON + crew feature',
    access: 'Open to everyone',
    difficulty: 'Crew run',
    due: 'Rolling drop',
    color: '#ddff3f',
    icon: 'crew',
  },
  {
    id: 'wanted-poster',
    category: 'Street missions',
    status: 'OPEN',
    title: 'Wanted: The Sui Driver',
    description: 'Turn the JASON case file into a wanted poster, cover art, short video, or street-style transmission.',
    objective: 'Create a visual piece that makes someone want to join the crew.',
    requirements: ['Use the JASON identity', 'Post publicly', 'Share the proof link'],
    reward: '2,500 $JASON + creator spotlight',
    access: 'Open to everyone',
    difficulty: 'Medium run',
    due: 'Rolling drop',
    color: '#67c7ff',
    icon: 'street',
  },
  {
    id: 'crew-signal',
    category: 'Crew challenges',
    status: 'OPEN',
    title: 'Bring Three Passengers',
    description: 'Introduce three real people to the official community and help them find the verified token page and channels.',
    objective: 'Grow the crew with context, not spam. Explain what JASON is and where the official information lives.',
    requirements: ['No spam or mass DMs', 'Share official links only', 'Tell us what you improved'],
    reward: '5,000 $JASON + crew role consideration',
    access: 'Open to everyone',
    difficulty: 'Crew run',
    due: 'Rolling drop',
    color: '#ddff3f',
    icon: 'crew',
  },
  {
    id: 'city-scout',
    category: 'Street missions',
    status: 'OPEN',
    title: 'Scout the New City',
    description: 'Find a real-world location, phrase, sound, or visual that feels like it belongs in the JASON open world.',
    objective: 'Submit one location or creative reference that can inspire a future mission.',
    requirements: ['Explain the connection', 'Submit one photo, sketch, or note', 'Respect privacy and local rules'],
    reward: '1,500 $JASON + mission board credit',
    access: 'Open to everyone',
    difficulty: 'Scout run',
    due: 'Rolling drop',
    color: '#ff6955',
    icon: 'scout',
  },
  {
    id: 'starter-pack',
    category: 'Street missions',
    status: 'OPEN',
    title: 'Build the Starter Pack',
    description: 'Make a simple, useful explainer that helps a new passenger understand what $JASON is, where the official links are, and how to avoid copycats.',
    objective: 'Publish one original 3-slide graphic, short thread, or one-page guide that a new passenger can follow in under a minute.',
    requirements: ['Use the current official links', 'Explain the project in your own words', 'Include a clear scam warning', 'Share the public proof link'],
    reward: '2,000 $JASON + creator spotlight',
    access: 'Open to everyone',
    difficulty: 'Medium run',
    due: 'Rolling drop',
    color: '#74d5e8',
    icon: 'street',
  },
  {
    id: 'signal-check',
    category: 'Crew challenges',
    status: 'OPEN',
    title: 'Run the Signal Check',
    description: 'Help keep the community clean: check a public post, page, or profile against the official links and report a broken or impersonating source.',
    objective: 'Submit one useful safety check or verified-links card that makes it easier for a new passenger to find the real channels.',
    requirements: ['Check against the official X, Telegram, and token links', 'Do not accuse private individuals', 'Share the public proof link or screenshot', 'Keep the report factual'],
    reward: '1,000 $JASON + scout credit',
    access: 'Open to everyone',
    difficulty: 'Scout run',
    due: 'Rolling drop',
    color: '#67c7ff',
    icon: 'scout',
  },
  {
    id: 'q5-recon',
    category: 'NFT missions',
    status: 'SOON',
    title: 'Q5 Recon: Find the Route',
    description: 'A holder-layer mission for the future game experience. Connect an eligible JASON NFT and follow the clues.',
    objective: 'Complete a game-connected route and unlock the next piece of the story.',
    requirements: ['Eligible JASON NFT', 'Verified Sui wallet', 'Official activation'],
    reward: 'Future game-linked access',
    access: 'NFT holders when activated',
    difficulty: 'Locked run',
    due: 'Activation pending',
    color: '#ff2dbd',
    icon: 'game',
  },
  {
    id: 'holder-check',
    category: 'NFT missions',
    status: 'SOON',
    title: 'Holder Checkpoint',
    description: 'The first wallet-verification mission: prove you hold the pass and enter the holder layer.',
    objective: 'Connect your wallet, sign the ownership check, and create your crew identity.',
    requirements: ['Eligible JASON NFT', 'Sui wallet connection', 'Activation announcement'],
    reward: 'Holder mission access',
    access: 'NFT holders when activated',
    difficulty: 'Locked run',
    due: 'Activation pending',
    color: '#74d5e8',
    icon: 'wallet',
  },
];
const gameMissionBoard: Mission[] = [
  {
    id: 'game-first-ride',
    category: 'Game missions',
    status: 'OPEN',
    title: 'First Ride: Lose the Heat',
    description: 'Load into the new GTA-style mission, complete the getaway, and show the crew you can keep the car moving when the city gets loud.',
    objective: 'Finish the First Ride mission and submit a gameplay clip or end-screen screenshot with your player name visible.',
    requirements: ['Complete the mission in-game', 'Submit a clip or end-screen screenshot', 'Use the same wallet for your reward claim'],
    reward: '25,000 $JASON at launch',
    access: 'Opens with the GTA release',
    difficulty: 'Readiness gate',
    due: '6 days / GTA readiness gate',
    color: '#ddff3f',
    icon: 'game',
  },
  {
    id: 'game-clean-escape',
    category: 'Game missions',
    status: 'SOON',
    title: 'Clean Escape',
    description: 'Run the new mission without getting caught. Fast decisions, clean driving, and a screenshot that proves the job is done.',
    objective: 'Complete the mission under the target time shown in the mission brief and submit your final result screen.',
    requirements: ['Beat the published target time', 'Submit an unedited result screen', 'Link your verified Sui wallet'],
    reward: '50,000 $JASON at launch',
    access: 'Opens with the GTA release',
    difficulty: 'Readiness gate',
    due: '6 days / GTA readiness gate',
    color: '#67c7ff',
    icon: 'game',
  },
  {
    id: 'game-crew-run',
    category: 'Game missions',
    status: 'SOON',
    title: 'Crew Run: Three Seats',
    description: 'Bring three players into one coordinated run. The city is more fun when the passenger seat is full.',
    objective: 'Complete the new GTA-style mission as a three-player crew and submit one clip showing the squad finish.',
    requirements: ['Finish as a three-player crew', 'List all three player names', 'One wallet per eligible reward claim'],
    reward: '15,000 $JASON each at launch',
    access: 'Opens with the GTA release',
    difficulty: 'Readiness gate',
    due: '6 days / GTA readiness gate',
    color: '#ff2dbd',
    icon: 'crew',
  },
];
const missionFilters = ['All', 'Meme contest', 'Street missions', 'Crew challenges', 'NFT missions'];
const xUrl = 'https://x.com/jason_sui__';
const telegramUrl = 'https://t.me/jason_sui_2026';
const briefUrl = `${import.meta.env.BASE_URL}jason-investor-brief.html`;
const missionUrl = `${import.meta.env.BASE_URL}missions`;
const homeUrl = import.meta.env.BASE_URL;

const roadmapItems = [
  {
    date: 'AUG 26, 2026',
    phase: 'Pre-launch',
    milestone: 'Publish the investor brief, verified links, and risk disclosures.',
    evidence: 'This page + official X',
  },
  {
    date: 'AUG 27, 2026',
    phase: 'Launch readiness',
    milestone: 'Finalize launch parameters and contributor disclosure.',
    evidence: 'Investor brief + X announcement',
  },
  {
    date: 'AUG 28, 2026',
    phase: 'Market live',
    milestone: 'Launch $JASON on the SuiPump bonding curve.',
    evidence: 'Live SuiPump token page',
  },
  {
    date: 'AUG 29, 2026',
    phase: 'Verification',
    milestone: 'Keep the live token page and market evidence easy to verify.',
    evidence: 'SuiPump + official X',
  },
  {
    date: 'SEP 5, 2026',
    phase: 'NFT utility',
    milestone: 'Release the Q5-linked JASON NFT utility layer after the token launch.',
    evidence: 'Official X announcement + utility details',
  },
  {
    date: 'SEP 12, 2026',
    phase: 'Growth report',
    milestone: 'Publish the first traction report and next utility milestone.',
    evidence: 'Public metrics + product update',
  },
];

const newsItems = [
  {
    id: 'market-live',
    category: 'Launch',
    date: 'AUG 28, 2026',
    title: '$JASON is live on SuiPump',
    excerpt: 'The Sui driver has left the garage. The live token page, current market snapshot, and full contract identifier are now collected in the Jason File.',
    detail: 'Use the live venue as the source of truth for current values. Always verify the full identifier there before trading.',
    color: '#ddff3f',
  },
  {
    id: 'mission-control',
    category: 'Community',
    date: 'AUG 29, 2026',
    title: 'Mission Control is open',
    excerpt: 'The first community runs are ready: make a meme, bring a passenger, scout the city, or help a new contributor find the official links.',
    detail: 'Community missions are open without a wallet. Wallet connection only becomes relevant when a reviewed reward or future holder lane requires it.',
    color: '#67c7ff',
  },
  {
    id: 'q5-briefing',
    category: 'Game',
    date: 'COMING SOON',
    title: 'Q5 readiness briefing',
    excerpt: 'The NFT and game lane is being prepared as a future access layer for holder missions, game-linked content, and crew progression.',
    detail: 'This lane stays locked until the official activation announcement. No private keys, seed phrases, or advance transfers are ever required.',
    color: '#ff2dbd',
  },
  {
    id: 'crew-signal',
    category: 'Community',
    date: 'ALWAYS ON',
    title: 'The crew signal stays public',
    excerpt: 'Find the official channels, share the story with context, and keep copycats and vague promises out of the passenger seat.',
    detail: 'The official X account and Telegram channel are the public update sources. If a message asks for credentials, treat it as a scam.',
    color: '#f5efd9',
  },
];

const worldDestinations = [
  { label: 'Trailer', kicker: 'Start here', title: 'The signal', copy: 'See the world in one dispatch.', href: '#top', icon: Radio, color: '#ddff3f' },
  { label: 'Characters', kicker: 'Meet the cast', title: 'The driver', copy: 'Get to know Jason and the crew.', href: '#story', icon: Users, color: '#67c7ff' },
  { label: 'Token', kicker: 'Evidence locker', title: 'The Jason File', copy: 'Check the live Sui market facts.', href: '#file', icon: Disc3, color: '#ff2dbd' },
  { label: 'News', kicker: 'Daily dispatch', title: 'The latest', copy: 'Catch up before the next run.', href: '#news', icon: FileText, color: '#f5efd9' },
  { label: 'Community', kicker: 'Find your crew', title: 'Mission Control', copy: 'Pick a public run and join in.', href: missionUrl, icon: Sparkles, color: '#ddff3f' },
  { label: 'Simulator', kicker: 'Make something', title: 'Meme Lab', copy: 'Build a transmission worth sharing.', href: '#meme-lab', icon: Gamepad2, color: '#67c7ff' },
];

function trackConversion(event: string) {
  const params = new URLSearchParams(window.location.search);
  const campaign = params.get('utm_campaign') || params.get('campaign') || 'direct';
  window.dispatchEvent(new CustomEvent('jason:conversion', { detail: { event, campaign } }));
  const analyticsWindow = window as Window & {
    gtag?: (...args: unknown[]) => void;
  };
  analyticsWindow.gtag?.('event', event, { page_location: window.location.href, campaign });
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return true;
  }
  const textArea = document.createElement('textarea');
  textArea.value = value;
  textArea.setAttribute('readonly', '');
  textArea.style.position = 'fixed';
  textArea.style.opacity = '0';
  document.body.appendChild(textArea);
  textArea.select();
  const copied = document.execCommand('copy');
  document.body.removeChild(textArea);
  return copied;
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
           <a href={missionUrl} className="nav-link mono text-[10px] text-[#ddff3f]" data-testid="link-nav-mission-control">Mission control</a>
        </nav>
         <a href="#brief" onClick={() => trackConversion('investor_brief_view_nav')} className="lime-button hidden items-center gap-2 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[.14em] md:flex" data-testid="button-nav-join">
           Open investor brief <ArrowUpRight size={14} />
        </a>
        <button type="button" className="border border-white/20 p-2 text-[#f5efd9] md:hidden" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} data-testid="button-mobile-menu">
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>
      {menuOpen && (
        <nav className="mobile-menu section-wrap border-t border-white/10 py-5 md:hidden" aria-label="Mobile navigation">
          <div className="flex flex-col gap-5">
            {navItems.map((item) => <a key={item.href} href={item.href} onClick={closeMenu} className="nav-link mono text-xs" data-testid={`link-mobile-${item.label.replace(' ', '-')}`}>{item.label}</a>)}
             <a href={missionUrl} onClick={closeMenu} className="nav-link mono text-xs text-[#ddff3f]" data-testid="link-mobile-mission-control">Mission control</a>
             <a href="#brief" onClick={() => { closeMenu(); trackConversion('investor_brief_view_mobile'); }} className="lime-button flex w-fit items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-mobile-join">Open investor brief <ArrowUpRight size={14} /></a>
          </div>
        </nav>
      )}
    </header>
  );
}

const memeCaptions = [
  { top: 'WHEN THE CHART', bottom: 'SAYS SEND IT' },
  { top: 'NO MAP. NO PLAN.', bottom: 'JUST SUI.' },
  { top: 'POV: YOU SAID', bottom: 'ONE MORE RUN' },
  { top: 'THE PASSENGER SEAT', bottom: 'HAS A NEW DRIVER' },
  { top: 'BONDING CURVE?', bottom: 'BONDING TRIP.' },
  { top: 'HEARD THE SIGNAL.', bottom: 'TOOK THE EXIT.' },
];

const artworkDeck = [
  { title: 'Night drive', label: '01 / NIGHT SHIFT', className: 'meme-art-night', note: 'Neon, no headlights.', image: jasonNightDrive },
  { title: 'Case file', label: '02 / EVIDENCE LOCKER', className: 'meme-art-case', note: 'Archive the evidence.', image: jasonCaseFile },
  { title: 'Crew signal', label: '03 / CREW FREQUENCY', className: 'meme-art-signal', note: 'Broadcast to the passengers.', image: jasonCrewSignal },
  { title: 'Original mark', label: '04 / SOURCE FILE', className: 'meme-art-original', note: 'The passenger-seat legend.', image: jasonLogo },
];

const explicitScenePattern = /\b(having sex|sex|sexual|nude|naked|porn|pornographic|blowjob|oral sex|penetrat(?:e|ion|ing))\b/i;

function prepareScenePrompt(input: string) {
  const trimmed = input.trim();
  if (explicitScenePattern.test(trimmed)) {
    return {
      prompt: 'Jason sharing a close, fully clothed romantic moment with an adult partner in a neon open-world city, no nudity and no sexual activity',
      wasSanitized: true,
    };
  }
  return { prompt: trimmed, wasSanitized: false };
}

function MemeLab() {
  const [artworkIndex, setArtworkIndex] = useState(0);
  const [topText, setTopText] = useState(memeCaptions[0].top);
  const [bottomText, setBottomText] = useState(memeCaptions[0].bottom);
  const [scenePrompt, setScenePrompt] = useState('Jason playing darts');
  const [generatedArtwork, setGeneratedArtwork] = useState<(typeof artworkDeck)[number] | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [notice, setNotice] = useState('');

  const activeArtwork = generatedArtwork || artworkDeck[artworkIndex];
  const clearGeneratedArtwork = () => {
    setGeneratedArtwork((current) => {
      if (current?.image.startsWith('blob:')) {
        URL.revokeObjectURL(current.image);
      }
      return null;
    });
  };
  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 4200);
  };
  const cycleArtwork = (direction: 1 | -1) => {
    clearGeneratedArtwork();
    setArtworkIndex((current) => (current + direction + artworkDeck.length) % artworkDeck.length);
  };
  const randomCaption = () => {
    const available = memeCaptions.filter((caption) => caption.top !== topText || caption.bottom !== bottomText);
    const next = available[Math.floor(Math.random() * available.length)] || memeCaptions[0];
    setTopText(next.top);
    setBottomText(next.bottom);
    showNotice('Fresh transmission loaded.');
  };
  const randomArtwork = () => {
    clearGeneratedArtwork();
    setArtworkIndex((current) => {
      const next = (current + 1 + Math.floor(Math.random() * (artworkDeck.length - 1))) % artworkDeck.length;
      return next;
    });
    showNotice('New frame acquired.');
  };
  const generateRandomMeme = () => {
    const nextCaption = memeCaptions[Math.floor(Math.random() * memeCaptions.length)] || memeCaptions[0];
    const nextArtwork = Math.floor(Math.random() * artworkDeck.length);
    clearGeneratedArtwork();
    setTopText(nextCaption.top);
    setBottomText(nextCaption.bottom);
    setArtworkIndex(nextArtwork);
    trackConversion('meme_generate');
    showNotice('Fresh meme generated.');
  };
  const generateScene = async () => {
    const prepared = prepareScenePrompt(scenePrompt);
    if (!prepared.prompt) {
      showNotice('Describe a scene first — darts, driving, running, or anything open-world.');
      return;
    }

    const prompt = [
      prepared.prompt,
      'original fictional character named Jason',
      'GTA-inspired open-world crime game screenshot, cinematic third-person composition',
      'high-detail 3D game render, neon street lighting, dramatic action, square meme-ready framing',
      'no logos, no readable text, no watermark, safe for work',
    ].join(', ');

    setIsGenerating(true);
    clearGeneratedArtwork();
    showNotice(prepared.wasSanitized ? 'That prompt was changed to a non-explicit scene.' : 'Generating your open-world scene…');
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/generate-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, width: 1024, height: 1024 }),
      });
      if (!response.ok) {
        let message = 'The image service could not generate that scene.';
        try {
          const error = (await response.json()) as { error?: string };
          if (error.error) message = error.error;
        } catch {
          // Keep the user-facing fallback when the upstream response is not JSON.
        }
        throw new Error(message);
      }

      const imageUrl = URL.createObjectURL(await response.blob());
      setGeneratedArtwork({
        title: 'New scene',
        label: '05 / NEW TRANSMISSION',
        className: 'meme-art-generated',
        note: prepared.wasSanitized ? 'A safe alternative was used.' : prepared.prompt,
        image: imageUrl,
      });
      trackConversion('meme_scene_generate');
    } catch (error) {
      setIsGenerating(false);
      showNotice(error instanceof Error ? error.message : 'The image service is unavailable. Try again.');
    }
  };
  const copyMemeText = async () => {
    try {
      const copied = await copyText(`${topText} / ${bottomText}`);
      showNotice(copied ? 'Caption copied. Post it into the wild.' : 'Copy was blocked. Select the caption to copy it.');
    } catch {
      showNotice('Copy was blocked. Select the caption to copy it.');
    }
  };
  const downloadMeme = () => {
    const image = new window.Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 1200;
      const context = canvas.getContext('2d');
      if (!context) {
        showNotice('Export unavailable in this browser.');
        return;
      }
      const imageScale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
      const imageWidth = image.naturalWidth * imageScale;
      const imageHeight = image.naturalHeight * imageScale;
      context.drawImage(image, (canvas.width - imageWidth) / 2, (canvas.height - imageHeight) / 2, imageWidth, imageHeight);
      context.fillStyle = 'rgba(3, 5, 17, .34)';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.textAlign = 'center';
      context.lineJoin = 'round';
      context.font = '900 92px Impact, sans-serif';
      const drawCaption = (text: string, y: number) => {
        const words = text.toUpperCase().split(' ');
        const lines: string[] = [];
        let line = '';
        words.forEach((word) => {
          const candidate = line ? `${line} ${word}` : word;
          if (context.measureText(candidate).width > 1040 && line) {
            lines.push(line);
            line = word;
          } else {
            line = candidate;
          }
        });
        if (line) lines.push(line);
        lines.slice(0, 2).forEach((captionLine, index) => {
          const lineY = y + index * 96;
          context.strokeStyle = '#050817';
          context.lineWidth = 22;
          context.strokeText(captionLine, 600, lineY);
          context.fillStyle = '#f7f8ff';
          context.fillText(captionLine, 600, lineY);
        });
      };
      drawCaption(topText, 130);
      drawCaption(bottomText, 1000 - (bottomText.length > 18 ? 150 : 70));
      context.font = '700 24px monospace';
      context.fillStyle = '#ddff3f';
      context.textAlign = 'left';
      context.fillText('$JASON / OPEN WORLD TRANSMISSION', 42, 1155);
      const link = document.createElement('a');
      link.download = 'jason-transmission.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
      showNotice('Meme exported. Keep the signal moving.');
    };
    image.onerror = () => showNotice('The frame could not be exported. Try again.');
    image.src = activeArtwork.image;
  };

  return (
    <section id="meme-lab" className="meme-lab scroll-mt-24 border-y border-white/10 py-20 sm:py-28" data-testid="section-meme-lab">
      <div className="meme-lab-grid absolute inset-0 -z-10" />
      <div className="section-wrap">
        <div className="meme-lab-intro flex flex-col justify-between gap-8 border-b border-white/10 pb-10 lg:flex-row lg:items-end">
          <div>
            <div className="flex items-center gap-3 text-[#ddff3f]">
              <span className="status-dot h-2 w-2 rounded-full bg-[#ddff3f]" />
              <span className="mono text-[10px]">04 / Open-world meme transmission</span>
            </div>
            <h2 className="display mt-5 max-w-3xl text-7xl leading-[.78] text-[#f5efd9] sm:text-9xl">
              MAKE THE<br /><span className="text-[#ff6955]">SIGNAL</span><br /><span className="text-[#74d5e8]">SHAREABLE.</span>
            </h2>
          </div>
          <div className="max-w-sm lg:pb-1">
            <p className="text-xl leading-tight text-[#f5efd9]">A tiny meme garage for the people who never take the sensible exit.</p>
             <p className="mt-4 text-sm leading-relaxed text-[#9eadaf]">Describe a scene, generate an original open-world game frame, then throw a line over it and leave the lab with something your crew will actually repost.</p>
          </div>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1.08fr_.92fr] lg:items-start lg:gap-12">
          <div className="meme-preview-shell">
            <div className="meme-preview-meta flex items-center justify-between gap-4 border-b border-white/15 px-4 py-3 sm:px-5">
              <span className="flex items-center gap-2"><Radio size={14} className="text-[#ddff3f]" /><span className="mono text-[9px] text-[#c7cbe1]">LIVE FRAME / {activeArtwork.label}</span></span>
              <span className="mono text-[9px] text-[#73878b]">JASON_MEME_0{artworkIndex + 1}</span>
            </div>
            <div className={`meme-stage ${activeArtwork.className}`} data-testid="meme-live-preview">
               <img
                 src={activeArtwork.image}
                 alt={`${activeArtwork.title} Jason artwork`}
                 className="meme-stage-image"
                 data-testid={`img-meme-artwork-${artworkIndex}`}
                 aria-busy={isGenerating}
                 onLoad={() => {
                   if (generatedArtwork?.image === activeArtwork.image) {
                     setIsGenerating(false);
                     showNotice('Scene generated. Add a caption and export it.');
                   }
                 }}
                 onError={() => {
                   if (generatedArtwork?.image === activeArtwork.image) {
                     setGeneratedArtwork(null);
                     setIsGenerating(false);
                     showNotice('The image service is busy. Try the scene again in a moment.');
                   }
                 }}
               />
              <div className="meme-stage-vignette" />
              <span className="meme-stage-corner meme-stage-corner-top">SUI / 2026</span>
              <span className="meme-stage-corner meme-stage-corner-bottom">UNOFFICIAL COMMUNITY SIGNAL</span>
              <div className="meme-caption meme-caption-top" data-testid="text-meme-top">{topText || 'TYPE YOUR LINE'}</div>
              <div className="meme-caption meme-caption-bottom" data-testid="text-meme-bottom">{bottomText || 'THEN SEND IT'}</div>
            </div>
            <div className="flex flex-col gap-4 border-t border-white/15 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <span className="mono text-[9px] text-[#ff6955]">{activeArtwork.label}</span>
                <p className="mt-1 text-sm text-[#f5efd9]">{activeArtwork.title} <span className="text-[#73878b]">/ {activeArtwork.note}</span></p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => cycleArtwork(-1)} className="meme-icon-button" aria-label="Previous Jason artwork" data-testid="button-previous-meme-artwork"><ChevronLeft size={17} /></button>
                <div className="flex items-center gap-1.5 px-1" aria-label="Artwork selector">
                  {artworkDeck.map((artwork, index) => (
                   <button type="button" key={artwork.title} onClick={() => { clearGeneratedArtwork(); setArtworkIndex(index); }} className={`meme-dot ${!generatedArtwork && index === artworkIndex ? 'meme-dot-active' : ''}`} aria-label={`Use ${artwork.title} artwork`} data-testid={`button-meme-artwork-${index}`} />
                  ))}
                </div>
                <button type="button" onClick={() => cycleArtwork(1)} className="meme-icon-button" aria-label="Next Jason artwork" data-testid="button-next-meme-artwork"><ChevronRight size={17} /></button>
              </div>
            </div>
          </div>

          <div className="meme-controls border border-white/15 bg-[#0d1c2b] p-5 sm:p-7">
            <div className="flex items-start justify-between gap-5">
              <div>
                <span className="mono text-[9px] text-[#74d5e8]">Transmission controls</span>
                <h3 className="display mt-2 text-5xl leading-none text-[#f5efd9]">WRITE<br /><span className="text-[#ddff3f]">YOUR EXIT.</span></h3>
              </div>
              <span className="meme-control-number display text-4xl text-[#ff6955]">01</span>
            </div>
            <div className="mt-7 space-y-5">
               <label className="block">
                 <span className="mono mb-2 block text-[9px] text-[#73878b]">Scene prompt</span>
                 <textarea
                   value={scenePrompt}
                   onChange={(event) => setScenePrompt(event.target.value)}
                   maxLength={180}
                   rows={3}
                   className="meme-input resize-none"
                   placeholder="Jason playing darts"
                   aria-label="Scene prompt"
                   data-testid="input-scene-prompt"
                 />
               </label>
               <button
                 type="button"
                 onClick={generateScene}
                 disabled={isGenerating}
                 className="lime-button flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em] disabled:cursor-wait disabled:opacity-60"
                 data-testid="button-generate-scene"
               >
                 <Sparkles size={15} /> {isGenerating ? 'Generating scene…' : 'Generate scene'}
               </button>
               <div className="border-t border-white/10 pt-5">
                 <span className="mono mb-2 block text-[9px] text-[#73878b]">Meme caption</span>
               </div>
              <label className="block">
                <span className="mono mb-2 block text-[9px] text-[#73878b]">Top line</span>
                <input value={topText} onChange={(event) => setTopText(event.target.value)} maxLength={44} className="meme-input" placeholder="WHEN THE CHART" aria-label="Meme top text" data-testid="input-meme-top" />
              </label>
              <label className="block">
                <span className="mono mb-2 block text-[9px] text-[#73878b]">Bottom line</span>
                <input value={bottomText} onChange={(event) => setBottomText(event.target.value)} maxLength={44} className="meme-input" placeholder="SAYS SEND IT" aria-label="Meme bottom text" data-testid="input-meme-bottom" />
              </label>
            </div>
            <button type="button" onClick={generateRandomMeme} className="lime-button mt-5 flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-generate-random-meme"><Sparkles size={15} /> Generate random meme</button>
            <button type="button" onClick={randomCaption} className="meme-random-button mt-2 flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-random-caption"><Shuffle size={15} /> Random caption only</button>
            <div className="mt-7 border-t border-white/10 pt-6">
              <div className="flex items-center justify-between gap-4">
                <span className="mono text-[9px] text-[#73878b]">Artwork deck</span>
                <button type="button" onClick={randomArtwork} className="meme-text-button flex items-center gap-2 text-[10px] uppercase tracking-[.13em]" data-testid="button-random-artwork"><RefreshCw size={13} /> Shuffle frame</button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {artworkDeck.map((artwork, index) => (
                   <button type="button" key={artwork.title} onClick={() => { clearGeneratedArtwork(); setArtworkIndex(index); }} className={`meme-art-choice ${!generatedArtwork && index === artworkIndex ? 'meme-art-choice-active' : ''}`} data-testid={`button-artwork-choice-${index}`}>
                    <span className="mono text-[8px]">{String(index + 1).padStart(2, '0')}</span>
                    <span className="mt-2 block text-left text-xs">{artwork.title}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-7 flex flex-wrap gap-2">
              <button type="button" onClick={downloadMeme} className="lime-button inline-flex flex-1 items-center justify-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-download-meme"><Download size={15} /> Export PNG</button>
              <button type="button" onClick={copyMemeText} className="outline-button inline-flex items-center justify-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-copy-meme"><Copy size={15} /> Copy text</button>
            </div>
            {notice && <p className="mt-4 text-xs text-[#ddff3f]" role="status" data-testid="status-meme-lab">{notice}</p>}
            <p className="mt-6 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-4 text-xs leading-relaxed text-[#a8b2d0]">Built for original community edits. Keep it safe for work, tag the official account, and never use a meme to promise a token price.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function NewsFeed() {
  const [activeCategory, setActiveCategory] = useState('All');
  const [selectedStory, setSelectedStory] = useState(newsItems[0].id);
  const categories = ['All', 'Launch', 'Community', 'Game'];
  const visibleNews = activeCategory === 'All'
    ? newsItems
    : newsItems.filter((item) => item.category === activeCategory);
  const activeStory = newsItems.find((item) => item.id === selectedStory) || visibleNews[0];

  return (
    <section id="news" className="news-section scroll-mt-24 border-y border-white/10 py-20 sm:py-28" data-testid="section-news">
      <div className="section-wrap">
        <div className="grid gap-10 lg:grid-cols-[.72fr_1.28fr] lg:items-end lg:gap-20">
          <div>
            <p className="mono text-[10px] text-[#67c7ff]">04 / Daily dispatch</p>
            <h2 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">THE<br /><span className="text-[#67c7ff]">LATEST.</span></h2>
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-[#9eadaf]">News from the driver’s seat: launches, crew activity, and future game updates. No rumors, no hidden DMs.</p>
            <div className="mt-7 flex flex-wrap gap-2" role="tablist" aria-label="News categories">
              {categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === category}
                  onClick={() => {
                    setActiveCategory(category);
                    const firstStory = category === 'All' ? newsItems[0] : newsItems.find((item) => item.category === category);
                    if (firstStory) setSelectedStory(firstStory.id);
                  }}
                  className={`border px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em] transition-colors ${activeCategory === category ? 'border-[#67c7ff] bg-[#67c7ff] text-[#050817]' : 'border-white/20 text-[#a8b2d0] hover:border-[#67c7ff] hover:text-[#67c7ff]'}`}
                  data-testid={`tab-news-${category.toLowerCase()}`}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>
          <div className="news-feature border border-[#67c7ff]/35 bg-[#0b1230] p-6 sm:p-8" aria-live="polite">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-5">
              <span className="flex items-center gap-2"><span className="status-dot h-2 w-2 rounded-full" style={{ backgroundColor: activeStory?.color || '#67c7ff' }} /><span className="mono text-[9px]" style={{ color: activeStory?.color }}>{activeStory?.category} / FEATURED</span></span>
              <span className="mono text-[9px] text-[#73878b]">{activeStory?.date}</span>
            </div>
            <h3 className="display mt-7 text-5xl leading-[.88] text-[#f7f8ff] sm:text-6xl">{activeStory?.title}</h3>
            <p className="mt-5 text-base leading-relaxed text-[#d8daeb]">{activeStory?.excerpt}</p>
            <div className="mt-6 border-l-2 p-4 text-sm leading-relaxed text-[#a8b2d0]" style={{ borderColor: activeStory?.color }}>{activeStory?.detail}</div>
            <a href={activeStory?.category === 'Launch' ? '#file' : activeStory?.category === 'Community' ? missionUrl : activeStory?.category === 'Game' ? '#nft' : '#crew'} className="outline-button mt-7 inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">
              Open this lane <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {visibleNews.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedStory(item.id)}
              className={`news-card text-left ${selectedStory === item.id ? 'news-card-active' : ''}`}
              data-testid={`card-news-${item.id}`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="mono text-[8px]" style={{ color: item.color }}>{item.category}</span>
                <ArrowUpRight size={14} style={{ color: item.color }} />
              </div>
              <span className="mono mt-5 block text-[8px] text-[#73878b]">{item.date}</span>
              <h3 className="mt-3 text-lg leading-tight text-[#f7f8ff]">{item.title}</h3>
              <p className="mt-4 line-clamp-3 text-xs leading-relaxed text-[#9eadaf]">{item.excerpt}</p>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function Home() {
  const [shareNotice, setShareNotice] = useState('');
  const copyLaunchLine = async () => {
    try {
      const copied = await copyText(launchTransmission);
      setShareNotice(copied ? 'Launch line copied. Send it into the group chat.' : 'Copy was blocked — select the line above to share it.');
    } catch {
      setShareNotice('Copy was blocked — select the line above to share it.');
    }
    window.setTimeout(() => setShareNotice(''), 4800);
  };
  const shareSignal = async () => {
    const shareData = {
      title: '$JASON on Sui',
      text: launchTransmission,
      url: window.location.href,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        setShareNotice('Signal shared. Jason is on the move.');
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          setShareNotice('Share cancelled. The signal is still live.');
        } else {
          await copyLaunchLine();
          return;
        }
      }
    } else {
      await copyLaunchLine();
      return;
    }
    window.setTimeout(() => setShareNotice(''), 4800);
  };
  const xShareUrl = `https://x.com/intent/post?text=${encodeURIComponent(launchTransmission)}&url=${encodeURIComponent(window.location.href)}`;
  const telegramShareUrl = `https://t.me/share/url?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent(launchTransmission)}`;
  const campaign = new URLSearchParams(window.location.search).get('campaign') || new URLSearchParams(window.location.search).get('utm_campaign');
  const campaignNotice = campaign === 'investors' || campaign === 'investor'
    ? 'Investor dispatch / diligence path selected'
    : campaign === 'community'
      ? 'Crew dispatch / community path selected'
      : null;

  return (
    <main className="jason-page min-h-[100dvh]" data-campaign={campaign || 'direct'}>
      <Nav />
      {campaignNotice && (
        <div className="fixed inset-x-0 top-[74px] z-20 border-b border-[#67c7ff]/25 bg-[#0b1230]/95 px-4 py-2 text-center backdrop-blur-md">
          <span className="mono text-[9px] text-[#67c7ff]">{campaignNotice} / <a href="#brief" onClick={() => trackConversion('campaign_brief_view')} className="text-[#ddff3f] underline-offset-4 hover:underline">open investor brief</a></span>
        </div>
      )}

      <section className="relative isolate min-h-[780px] overflow-hidden pt-[74px]" id="top">
        <div className="grid-paper absolute inset-0 -z-10 opacity-30" />
        <div className="absolute left-[-14vw] top-[18%] -z-10 h-px w-[68vw] rotate-[-10deg] bg-[#ff6955]/40" />
        <div className="absolute right-[-12vw] top-[38%] -z-10 h-px w-[55vw] rotate-[13deg] bg-[#74d5e8]/30" />
        <div className="section-wrap relative flex min-h-[706px] flex-col justify-center py-14 lg:grid lg:grid-cols-[1.07fr_.93fr] lg:items-center lg:gap-8">
          <div className="relative z-10 max-w-[720px]">
            <div className="reveal flex items-center gap-3 text-[#ddff3f]">
              <span className="status-dot h-2 w-2 rounded-full bg-[#ddff3f]" />
               <span className="mono text-[10px]">Open world / Sui chain / dispatch 001</span>
            </div>
            <h1 className="hero-title display reveal reveal-delay-1 mt-6 max-w-[760px] text-[#f5efd9]">
               WELCOME TO<br /><span className="text-[#ddff3f]">JASON CITY.</span><br />THE DRIVER'S WORLD.
            </h1>
             <p className="reveal reveal-delay-2 mt-7 max-w-[560px] text-base leading-relaxed text-[#b4bdbe] sm:text-lg">
                GTA-style street energy meets Sui speed. Explore the story, check the live token facts, meet the crew, and take a mission when you’re ready.
            </p>
            <div className="reveal reveal-delay-3 mt-9 flex flex-wrap items-center gap-3">
               <a href={missionUrl} onClick={() => trackConversion('mission_control_view_home')} className="lime-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-hero-mission-control">
                   Enter the world <ArrowDownRight size={16} />
                </a>
               <a href="#brief" onClick={() => trackConversion('investor_brief_view')} className="outline-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-hero-utility">
                   View the token file <Disc3 size={17} />
               </a>
               <a href="#roadmap" className="outline-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-hero-story">
                  Catch the latest <ChevronDown size={16} />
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
              <span className="mono text-[9px] text-[#73878b]">Live / SuiPump bonding curve / {marketSnapshot.curveProgress} progress</span>
             <span className="hidden text-right text-[10px] text-[#73878b] sm:block">Independent community project / 2026</span>
          </div>
        </div>
      </section>

      <div className="overflow-hidden border-y border-white/10 bg-[#ddff3f] py-3 text-[#08131f]" aria-label="JASON ticker">
        <div className="ticker-track flex w-max items-center gap-10 whitespace-nowrap">
          {Array.from({ length: 8 }, (_, index) => <span key={index} className="display flex items-center gap-10 text-2xl"><span>BAD DECISIONS. FAST CARS. BIG CHARTS.</span><Zap size={17} fill="currentColor" /></span>)}
        </div>
      </div>

      <section id="world" className="world-map scroll-mt-24 border-b border-white/10 py-20 sm:py-24" data-testid="section-world-map">
        <div className="section-wrap">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="mono text-[10px] text-[#ff2dbd]">01 / Choose your destination</p>
              <h2 className="display mt-3 text-6xl leading-[.82] text-[#f5efd9] sm:text-7xl">EXPLORE<br /><span className="text-[#ff2dbd]">JASON CITY.</span></h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-[#9eadaf]">Six stops. One clear route into the $JASON world. Start with the trailer, then choose what you want to discover.</p>
          </div>
          <div className="destination-grid mt-10">
            {worldDestinations.map((destination, index) => {
              const Icon = destination.icon;
              return (
                <a key={destination.label} href={destination.href} className="destination-card" data-testid={`link-destination-${destination.label.toLowerCase()}`}>
                  <div className="flex items-start justify-between gap-4">
                    <span className="destination-number" style={{ color: destination.color }}>{String(index + 1).padStart(2, '0')}</span>
                    <Icon size={20} style={{ color: destination.color }} />
                  </div>
                  <span className="mono mt-10 block text-[9px]" style={{ color: destination.color }}>{destination.kicker}</span>
                  <h3 className="display mt-2 text-4xl leading-none text-[#f7f8ff]">{destination.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#9eadaf]">{destination.copy}</p>
                  <span className="destination-link mono mt-6 inline-flex items-center gap-2 text-[9px]" style={{ color: destination.color }}>Open {destination.label} <ArrowUpRight size={13} /></span>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      <NewsFeed />

      <section id="thesis" className="section-wrap scroll-mt-24 py-24 sm:py-32">
        <div className="grid gap-12 lg:grid-cols-[.8fr_1.2fr] lg:gap-24">
          <div>
             <p className="mono text-[10px] text-[#ff6955]">01 / Enter the open world</p>
             <h2 className="display mt-4 text-7xl leading-[.82] text-[#f5efd9] sm:text-8xl">WELCOME<br /><span className="text-[#74d5e8]">TO THE</span><br />JASON WORLD.</h2>
          </div>
          <div className="max-w-[620px]">
             <p className="text-2xl leading-tight text-[#f5efd9] sm:text-4xl">GTA energy. Sui speed. A game-ready NFT with a reason to play.</p>
             <p className="mt-7 text-sm leading-relaxed text-[#9eadaf]">$JASON brings open-world chaos, crew culture, and on-chain ownership to Sui. The JASON NFT is the game credential: a Sui-verified pass for Q5 missions, holder progression, and game-linked rewards — built to move the community from watching the story to playing a part in it.</p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                 ['The world', 'GTA-style open-world energy', '#74d5e8'],
                 ['The key', 'Sui-verified JASON NFT', '#ff6955'],
                  ['The mission', 'Community missions in a new open world', '#ddff3f'],
                 ['The reward', 'Game-linked on-chain utility', '#f5efd9'],
              ].map(([label, value, color]) => (
                <div key={label} className="border border-white/15 bg-[#0d1c2b] p-5">
                  <span className="mono text-[9px]" style={{ color }}>{label}</span>
                  <p className="mt-3 text-lg font-semibold text-[#f5efd9]">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
               <a href="#nft" className="outline-button inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]">Explore NFT utility <ArrowDownRight size={14} /></a>
               <a href="#story" className="outline-button inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]">Meet the driver <ArrowDownRight size={14} /></a>
            </div>
          </div>
        </div>
      </section>

      <section id="story" className="section-wrap scroll-mt-24 border-t border-white/10 py-24 sm:py-28">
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
              <p className="mt-7 max-w-sm text-sm leading-relaxed text-[#9eadaf]">Live market facts, publishing commitments, and direct links to the evidence. Anything not published yet is labeled clearly.</p>
            <div className="stamp mt-10 inline-block px-4 py-3 text-center"><span className="display text-3xl leading-none">CLASSIFIED</span><span className="mono block text-[8px]">SUI COMMUNITY ARCHIVE</span></div>
          </div>
          <div className="border border-white/15 bg-[#0d1c2b] p-5 sm:p-8">
            <div className="mb-7 flex items-center justify-between">
              <span className="flex items-center gap-2 text-[#f5efd9]"><FileText size={17} className="text-[#ddff3f]" /><span className="mono text-[10px]">jason_file_001.txt</span></span>
              <span className="mono text-[9px] text-[#73878b]">CONFIDENTIAL</span>
            </div>
            <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Ticker</span><strong className="text-sm text-[#ddff3f]">$JASON</strong></div>
            <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Network</span><strong className="text-sm text-[#74d5e8]">Sui</strong></div>
             <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Supply</span><strong className="text-right text-sm text-[#f5efd9]">Published before launch</strong></div>
              <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Liquidity</span><strong className="text-right text-sm text-[#74d5e8]">{marketSnapshot.venue} · {marketSnapshot.raised} raised</strong></div>
              <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Token page</span><strong className="max-w-[250px] break-all text-right text-sm text-[#f5efd9]" title={tokenAddress}>{tokenAddress.slice(0, 8)}...{tokenAddress.slice(-6)}</strong></div>
              <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Treasury</span><strong className="text-right text-sm text-[#f5efd9]">Not published on SuiPump</strong></div>
              <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Review status</span><strong className="text-right text-sm text-[#ff6955]">No public review listed</strong></div>
              <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Status</span><strong className="text-right text-sm text-[#ddff3f]">LIVE / {marketSnapshot.curveProgress} curve progress</strong></div>
             <a href={suiPumpUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('file_suipump_click')} className="lime-button mt-7 flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-open-sui-pump">
               View launch venue <ArrowUpRight size={15} />
             </a>
              <p className="mt-3 text-center text-xs text-[#73878b]" data-testid="status-contract">Snapshot source: the live SuiPump token page. Verify the full token identifier there before trading.</p>
          </div>
        </div>
      </section>

      <section id="nft" className="utility-section scroll-mt-24 relative overflow-hidden border-b border-white/10 py-24 sm:py-32">
        <div className="utility-grid absolute inset-0 -z-10 opacity-50" />
        <div className="utility-bloom utility-bloom-pink absolute -right-32 top-20 -z-10 h-80 w-80 rounded-full" />
        <div className="utility-bloom utility-bloom-blue absolute -left-40 bottom-0 -z-10 h-96 w-96 rounded-full" />
        <div className="section-wrap grid gap-12 lg:grid-cols-[.82fr_1.18fr] lg:items-center lg:gap-24">
          <div>
             <p className="mono text-[10px] text-[#ff2dbd]">03 / Coming in 7 days / Q5</p>
            <h2 className="display mt-4 text-7xl leading-[.78] text-[#f7f8ff] sm:text-8xl">NOT A<br /><span className="text-[#ff2dbd]">JPEG.</span><br /><span className="text-[#67c7ff]">YOUR KEY<br />TO Q5.</span></h2>
             <div className="mt-8 flex items-center gap-3"><span className="planned-pip h-2 w-2 rounded-full bg-[#ff2dbd]" /><span className="mono text-[10px] text-[#c7cbe1]">Coming in 6 days / Sui-powered game utility</span></div>
          </div>
             <div className="utility-pass border border-[#67c7ff]/35 bg-[#0b1230]/90 p-5 sm:p-8">
            <div className="flex items-start justify-between gap-5 border-b border-white/10 pb-6">
              <div className="flex items-center gap-4">
                <div className="utility-mini-logo h-16 w-16 shrink-0 overflow-hidden rounded-full border border-[#ff2dbd]/70">
                  <img src={jasonLogo} alt="JASON NFT utility pass mark" className="h-full w-full object-cover" data-testid="img-nft-logo" />
                </div>
                <div>
                  <span className="mono block text-[9px] text-[#67c7ff]">JASON NFT / Q5</span>
                   <span className="mt-1 block text-xs font-semibold text-[#f7f8ff]">Coming in 6 days</span>
                </div>
              </div>
                 <span className="utility-ticket-mark display hidden text-3xl text-[#ff2dbd] sm:block">PASS / 06 DAYS</span>
            </div>
             <p className="mt-7 max-w-xl text-2xl leading-[1.05] text-[#f7f8ff] sm:text-4xl">GET THE PASS READY. THE GTA RELEASE IS SIX DAYS OUT.</p>
             <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#a8b2d0]">The JASON NFT is not live yet. It is being prepared as the Sui-powered access pass for the GTA-connected mission layer. Community missions stay open now; NFT verification and holder access begin only when the official release activates.</p>
            <div className="mt-8 grid gap-3 sm:grid-cols-3">
               <div className="utility-detail border border-white/10 p-4" data-testid="card-nft-coming-soon"><span className="mono text-[9px] text-[#ff2dbd]">01 / Get ready</span><p className="mt-4 text-sm leading-snug text-[#f7f8ff]">Keep the official channels close. The pass activates with the GTA release.</p></div>
               <div className="utility-detail border border-white/10 p-4" data-testid="card-nft-upcoming"><span className="mono text-[9px] text-[#67c7ff]">02 / Verify later</span><p className="mt-4 text-sm leading-snug text-[#f7f8ff]">Connect the Sui wallet that holds the pass after activation.</p></div>
               <div className="utility-detail border border-white/10 p-4" data-testid="card-nft-details"><span className="mono text-[9px] text-[#f7f8ff]">03 / Enter Q5</span><p className="mt-4 text-sm leading-snug text-[#f7f8ff]">Unlock holder missions and game-linked access when the release is live.</p></div>
            </div>
            <div className="utility-note mt-7 border-l-2 border-[#ff2dbd] bg-[#ff2dbd]/[.06] p-4 text-xs leading-relaxed text-[#d8daeb]" data-testid="status-nft-utility">
               <strong className="text-[#ff2dbd]">Six-day readiness notice.</strong> The NFT lane is intentionally locked until the GTA-connected release. Do not send funds or approve a transaction for an NFT utility claim before the official activation announcement.
            </div>
            <a href="#utility-details" className="lime-button mt-8 inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-nft-join">
              See the utility playbook <ArrowDownRight size={17} />
            </a>
          </div>
        </div>
      </section>

      <section id="roadmap" className="scroll-mt-24 border-b border-white/10 py-24 sm:py-32">
        <div className="section-wrap">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <p className="mono text-[10px] text-[#67c7ff]">06 / Dated launch plan</p>
              <h2 className="display mt-3 text-7xl leading-[.82] text-[#f5efd9] sm:text-8xl">NO MYSTERY<br /><span className="text-[#67c7ff]">MILESTONES.</span></h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-[#9eadaf]">The token launch is live. The official X account remains the source of truth for future timing and utility releases.</p>
          </div>
          <div className="mt-12 border-y border-white/15">
            {roadmapItems.map((item) => (
              <div key={item.phase} className="grid gap-5 border-b border-white/10 py-6 last:border-b-0 md:grid-cols-[150px_170px_1fr_220px] md:items-start md:gap-8">
                <span className="mono text-[10px] text-[#ddff3f]">{item.date}</span>
                <span className="mono text-[10px] text-[#ff6955]">{item.phase}</span>
                <p className="text-base text-[#f5efd9]">{item.milestone}</p>
                <p className="text-xs leading-relaxed text-[#73878b]"><span className="mono text-[8px] text-[#67c7ff]">Evidence</span><br />{item.evidence}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="traction" className="scroll-mt-24 border-b border-white/10 bg-[#0a1724] py-20 sm:py-28">
        <div className="section-wrap">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <p className="mono text-[10px] text-[#ddff3f]">07 / Proof &amp; traction</p>
              <h2 className="display mt-3 text-7xl leading-[.82] text-[#f5efd9] sm:text-8xl">SHOW THE<br /><span className="text-[#ddff3f]">RECEIPTS.</span></h2>
            </div>
             <p className="max-w-sm text-sm leading-relaxed text-[#9eadaf]">A live snapshot from the supplied SuiPump token page. Use the source link below for the latest values.</p>
          </div>
          <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Price', marketSnapshot.price, 'Current token price shown on the SuiPump token page.'],
              ['Market cap', marketSnapshot.marketCap, 'Current market cap shown on the live market page.'],
              ['Volume', marketSnapshot.volume, 'Reported token volume on the supplied SuiPump page.'],
              ['Curve', `${marketSnapshot.curveProgress} / ${marketSnapshot.target}`, `${marketSnapshot.raised} raised · graduates to ${marketSnapshot.venue}.`],
            ].map(([title, value, copy], index) => (
              <div key={title} className="border border-white/15 bg-[#0d1c2b] p-5" data-testid={`card-traction-${index}`}>
                <span className="mono text-[9px] text-[#67c7ff]">{title}</span>
                <p className="mt-5 text-xl text-[#f5efd9]">{value}</p>
                <p className="mt-4 text-sm leading-relaxed text-[#9eadaf]">{copy}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="border border-white/15 bg-[#0d1c2b] p-5">
              <span className="mono text-[9px] text-[#67c7ff]">Trade history</span>
              <p className="mt-5 text-xl text-[#f5efd9]">{marketSnapshot.tradeHistory}</p>
              <p className="mt-4 text-sm leading-relaxed text-[#9eadaf]">Token-level trade history currently listed by SuiPump.</p>
            </div>
            <div className="border border-[#ddff3f]/40 bg-[#ddff3f]/[.04] p-5">
              <div className="flex items-center justify-between gap-4">
                <span className="mono text-[9px] text-[#ddff3f]">Bonding curve progress</span>
                <span className="mono text-[9px] text-[#f5efd9]">{marketSnapshot.curveProgress}</span>
              </div>
              <div className="mt-5 h-2 overflow-hidden bg-white/10" aria-label={`${marketSnapshot.curveProgress} bonding curve progress`}>
                <div className="h-full bg-[#ddff3f]" style={{ width: marketSnapshot.curveProgress }} />
              </div>
              <p className="mt-4 text-sm leading-relaxed text-[#9eadaf]">{marketSnapshot.raised} of {marketSnapshot.target} target.</p>
            </div>
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href={xUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('x_click_traction')} className="outline-button inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">Verify community updates <ArrowUpRight size={14} /></a>
            <a href={suiPumpUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('suipump_click_traction')} className="outline-button inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">Verify market data <ArrowUpRight size={14} /></a>
          </div>
        </div>
      </section>

      <section className="border-y border-white/10 bg-[#0a1724] py-20 sm:py-24">
        <div className="section-wrap">
             <div className="mb-8 flex items-end justify-between gap-5"><div><p className="mono text-[10px] text-[#74d5e8]">08 / Street reports</p><h2 className="display mt-3 text-6xl text-[#f5efd9] sm:text-7xl">SIGHTINGS.</h2></div><span className="mono hidden text-[9px] text-[#73878b] sm:block">Community transmissions / 04</span></div>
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

      <section id="signal" className="signal-section scroll-mt-24 border-b border-white/10 py-20 sm:py-28">
        <div className="section-wrap">
          <div className="grid gap-9 lg:grid-cols-[.7fr_1.3fr] lg:items-center lg:gap-20">
            <div>
               <p className="mono text-[10px] text-[#67c7ff]">09 / Open transmission</p>
              <h2 className="display mt-3 text-7xl leading-[.8] text-[#f7f8ff] sm:text-8xl">SHARE<br /><span className="text-[#ff2dbd]">THE SIGNAL.</span></h2>
              <p className="mt-6 max-w-sm text-sm leading-relaxed text-[#9fa9c5]">One line for the timeline. One tap for the group chat. Make some noise before the driver pulls up.</p>
            </div>
            <div className="signal-panel relative overflow-hidden border border-[#ff2dbd]/50 bg-[#0b1230] p-5 sm:p-8">
              <div className="signal-scan absolute inset-y-0 left-0 w-1/3 bg-[#67c7ff]/[.06]" />
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2"><span className="status-dot h-2 w-2 rounded-full bg-[#ff2dbd]" /><span className="mono text-[9px] text-[#ff2dbd]">Live transmission / ready to send</span></span>
                  <span className="mono text-[9px] text-[#5f6d96]">TX-ON-SUI</span>
                </div>
                <button type="button" onClick={copyLaunchLine} className="signal-line mt-8 flex w-full items-start justify-between gap-6 text-left" data-testid="button-copy-launch-line" aria-label="Copy launch line">
                  <span className="display text-4xl leading-[.92] text-[#f7f8ff] sm:text-6xl">THE SUI DRIVER<br /><span className="text-[#67c7ff]">JUST PULLED UP.</span></span>
                  <Copy className="mt-1 shrink-0 text-[#ff2dbd]" size={20} />
                </button>
                <p className="mt-4 max-w-xl text-xs leading-relaxed text-[#8e9aba]">$JASON is on the Sui chain. The signal is live.</p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <button type="button" onClick={shareSignal} className="lime-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-share-signal">
                    Share the signal <Share2 size={16} />
                  </button>
                  <button type="button" onClick={copyLaunchLine} className="outline-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-copy-line">
                    Copy launch line <Copy size={15} />
                  </button>
                </div>
                {shareNotice && <p className="mt-4 flex items-center gap-2 text-xs text-[#67c7ff]" role="status" data-testid="status-share-signal"><Check size={14} />{shareNotice}</p>}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="governance" className="scroll-mt-24 border-b border-white/10 bg-[#06101a] py-24 sm:py-32">
        <div className="section-wrap">
          <div className="grid gap-12 lg:grid-cols-[.7fr_1.3fr] lg:items-start lg:gap-20">
            <div>
              <p className="mono text-[10px] text-[#ff6955]">10 / Contributors &amp; governance</p>
              <h2 className="display mt-4 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">WHO IS<br /><span className="text-[#ff6955]">DRIVING?</span></h2>
              <p className="mt-6 max-w-sm text-sm leading-relaxed text-[#9eadaf]">JASON is an independent community project. Contributor disclosures and treasury policy belong in the launch record, not in vague promises.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ['Contributors', 'Independent / community-led', 'Named contributor information is published in the official launch materials.'],
                ['Treasury', 'Policy before launch', 'Wallets, controls, and any allocation policy are disclosed before funds move.'],
                ['Review', 'Status before launch', 'Audit or contract-review claims only appear with a public source.'],
              ].map(([title, value, copy], index) => (
                <div key={title} className="border border-white/15 bg-[#0d1c2b] p-6" data-testid={`card-governance-${index}`}>
                  <span className="mono text-[9px] text-[#67c7ff]">{title}</span>
                  <p className="mt-5 text-xl text-[#f5efd9]">{value}</p>
                  <p className="mt-4 text-sm leading-relaxed text-[#9eadaf]">{copy}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="risks" className="scroll-mt-24 border-b border-white/10 py-24 sm:py-32">
        <div className="section-wrap grid gap-12 lg:grid-cols-[.85fr_1.15fr] lg:gap-24">
          <div>
            <p className="mono text-[10px] text-[#ddff3f]">11 / Risks &amp; documentation</p>
            <h2 className="display mt-4 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">READ THE<br /><span className="text-[#ddff3f]">FINE PRINT.</span></h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ['Market risk', 'Crypto assets can be extremely volatile. There is no guarantee of liquidity, demand, or price.'],
              ['Launch risk', 'The target date, bonding-curve parameters, and availability may change before the official announcement.'],
              ['Contract risk', 'Only use the contract address published through the official X account and linked explorer.'],
              ['Information risk', 'Do your own research. Treat unofficial screenshots, DMs, and promises as potential scams.'],
            ].map(([title, copy]) => (
              <div key={title} className="border-l-2 border-[#ff6955] bg-[#0d1c2b] p-5">
                <strong className="block text-sm text-[#f5efd9]">{title}</strong>
                <p className="mt-3 text-sm leading-relaxed text-[#9eadaf]">{copy}</p>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <a href={briefUrl} download onClick={() => trackConversion('investor_brief_download')} className="lime-button inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-download-brief"><Download size={15} /> Download investor brief</a>
              <a href={xUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('x_click_risks')} className="outline-button inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">Official X <ArrowUpRight size={14} /></a>
              <a href={suiPumpUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('suipump_click_risks')} className="outline-button inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">SuiPump <ArrowUpRight size={14} /></a>
            </div>
          </div>
        </div>
      </section>

      <section id="brief" className="scroll-mt-24 border-b border-white/10 bg-[#0a1724] py-24 sm:py-32">
        <div className="section-wrap">
          <div className="mx-auto max-w-4xl border border-[#67c7ff]/30 bg-[#0d1c2b] p-6 sm:p-10">
            <div className="flex flex-col justify-between gap-5 border-b border-white/10 pb-7 sm:flex-row sm:items-start">
              <div>
             <p className="mono text-[10px] text-[#67c7ff]">12 / Live investor brief</p>
                <h2 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">THE DATA<br /><span className="text-[#67c7ff]">ROOM STARTS</span><br />HERE.</h2>
              </div>
               <span className="stamp inline-block self-start px-4 py-3 text-center"><span className="display text-2xl leading-none">MARKET LIVE</span><span className="mono block text-[8px]">AUG 2026</span></span>
            </div>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
               <div><span className="mono text-[9px] text-[#ddff3f]">Market</span><p className="mt-3 text-sm leading-relaxed text-[#f5efd9]">{marketSnapshot.price} price · {marketSnapshot.marketCap} mcap · {marketSnapshot.volume} volume.</p></div>
               <div><span className="mono text-[9px] text-[#ddff3f]">Evidence</span><p className="mt-3 text-sm leading-relaxed text-[#f5efd9]">{marketSnapshot.curveProgress} bonding curve progress with {marketSnapshot.raised} raised toward {marketSnapshot.target}.</p></div>
              <div><span className="mono text-[9px] text-[#ddff3f]">Updates</span><p className="mt-3 text-sm leading-relaxed text-[#f5efd9]">Official X account is the source of truth for timing.</p></div>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={briefUrl} download onClick={() => trackConversion('investor_brief_download_card')} className="lime-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]"><Download size={16} /> Download the brief</a>
              <a href={xUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('x_click_brief')} className="outline-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]">Follow launch updates <ArrowUpRight size={16} /></a>
            </div>
          </div>
        </div>
      </section>

      <section id="crew" className="scroll-mt-24 relative py-24 sm:py-32">
        <div className="section-wrap">
          <div className="mx-auto max-w-3xl text-center">
            <Sparkles className="mx-auto text-[#ddff3f]" size={24} />
            <h2 className="display mt-5 text-7xl leading-[.82] text-[#f5efd9] sm:text-9xl">WELCOME TO<br /><span className="text-[#ddff3f]">THE JASON CREW.</span></h2>
             <p className="mx-auto mt-7 max-w-lg text-sm leading-relaxed text-[#9eadaf]">No roadmap cosplay. No promises dressed as facts. Just a community, a character, and a public launch sequence you can verify.</p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
               <a href="#brief" onClick={() => trackConversion('investor_brief_view_crew')} className="lime-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-crew-file">Read the brief <FileText size={16} /></a>
              <a href="#top" className="outline-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-crew-top">Back to the top <ArrowUpRight size={16} /></a>
            </div>
          </div>
          <div className="mt-20 hairline" />
          <div className="mt-7 grid gap-7 text-xs text-[#73878b] md:grid-cols-[1fr_auto_1fr] md:items-end">
            <p className="max-w-sm leading-relaxed"><ShieldAlert className="mb-3 text-[#ff6955]" size={19} /><strong className="block font-semibold text-[#c5cdca]">Independent / unofficial community project.</strong> Not affiliated with any game studio, publisher, or existing fictional character franchise.</p>
            <p className="mono text-[9px] text-[#ddff3f] md:text-center">SUI / 2026 / JASON</p>
             <p className="max-w-sm leading-relaxed md:text-right"><strong className="block font-semibold text-[#c5cdca]">Speculative crypto warning.</strong> $JASON is a pre-launch community project. Do your own research. Never risk what you cannot afford to lose.</p>
          </div>
        </div>
      </section>

       <section id="utility-details" className="scroll-mt-24 border-y border-white/10 bg-[#0a1724] py-24 sm:py-32">
         <div className="section-wrap">
           <div className="grid gap-12 lg:grid-cols-[.72fr_1.28fr] lg:items-start lg:gap-20">
             <div>
               <p className="mono text-[10px] text-[#ff2dbd]">13 / NFT utility playbook</p>
               <h2 className="display mt-4 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">THE<br /><span className="text-[#67c7ff]">GAME KEY</span><br />EXPLAINED.</h2>
             </div>
             <div>
               <p className="max-w-2xl text-2xl leading-tight text-[#f5efd9] sm:text-4xl">Own the pass. Prove it on Sui. Play the mission. Claim what you unlock.</p>
               <p className="mt-6 max-w-2xl text-sm leading-relaxed text-[#9eadaf]">The JASON NFT is designed to connect ownership with the Q5 game layer. Sui handles the verifiable wallet credential; Q5 handles the mission experience; the holder stays in control of the wallet and the assets attached to it.</p>
             </div>
           </div>
           <div className="mt-12 grid gap-3 md:grid-cols-2">
             {[
               ['01 / Benefits', 'What holders get', 'NFT-gated access to Q5 missions, holder-only game content, crew progression, and eligible game-linked rewards. Your NFT is the pass that unlocks the holder layer instead of sitting as a static profile image.'],
               ['02 / Mechanics', 'How Sui connects to the game', 'Connect a Sui wallet and sign a verification message. Q5 checks the JASON NFT object on-chain, unlocks the correct missions, and records eligible completions against the connected player account. Rewards and access claims are delivered back through that wallet.'],
               ['03 / Eligibility', 'Who can use the utility', 'Any wallet holding an eligible JASON NFT can enter the holder layer after verification. The wallet must remain connected for access and claims; transfers update eligibility because the NFT itself is the game credential.'],
               ['04 / Activation', 'How to start playing', 'Connect the Sui wallet that holds your JASON NFT, sign the ownership check, link or create your Q5 player profile, and enter the unlocked mission hub. Complete an eligible mission, then claim the resulting reward or access item from the same wallet.'],
             ].map(([label, title, copy], index) => (
               <div key={label} className="border border-white/15 bg-[#0d1c2b] p-6 sm:p-7" data-testid={`card-utility-detail-${index}`}>
                 <span className="mono text-[9px] text-[#ff2dbd]">{label}</span>
                 <h3 className="mt-5 text-2xl text-[#f5efd9]">{title}</h3>
                 <p className="mt-4 text-sm leading-relaxed text-[#a8b2d0]">{copy}</p>
               </div>
             ))}
           </div>
           <div className="mt-7 border-l-2 border-[#ddff3f] bg-[#ddff3f]/[.06] p-5 text-sm leading-relaxed text-[#d8daeb]" data-testid="utility-details-note">
             <strong className="text-[#ddff3f]">Sui is the ownership layer.</strong> The NFT stays verifiable and portable on-chain, while the game turns that ownership into missions, progression, access, and rewards. Final collection addresses and live activation links will be added to the official channels when the utility goes live.
           </div>
         </div>
       </section>

      <footer className="border-t border-white/10 bg-[#06101a] py-6">
        <div className="section-wrap flex flex-col items-center justify-between gap-4 sm:flex-row">
          <span className="display text-2xl text-[#f5efd9]">$JASON <span className="text-[#ddff3f]">/</span> NO BRAKES</span>
          <div className="flex items-center gap-4" aria-label="Social links">
            <a
               href={telegramUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 text-[#74d5e8] transition-colors hover:text-[#ddff3f]"
              aria-label="Join Jason on Telegram"
              data-testid="link-social-telegram"
            >
              <Send size={14} />
              <span className="mono text-[9px]">Telegram</span>
            </a>
            <a
               href={xUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 text-[#74d5e8] transition-colors hover:text-[#ddff3f]"
              aria-label="Follow Jason on X"
              data-testid="link-social-x"
            >
              <X size={14} />
              <span className="mono text-[9px]">X</span>
            </a>
          </div>
           <div className="flex items-center gap-3">
             <a href={xShareUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('share_x')} className="text-[#74d5e8] transition-colors hover:text-[#ddff3f]" aria-label="Share Jason on X"><span className="mono text-[9px]">Share on X</span></a>
             <a href={telegramShareUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('share_telegram')} className="text-[#74d5e8] transition-colors hover:text-[#ddff3f]" aria-label="Share Jason on Telegram"><span className="mono text-[9px]">Share on Telegram</span></a>
           </div>
           <span className="mono text-[9px] text-[#536b70]">Built for the passenger seat.</span>
          <a href="#top" className="flex items-center gap-2 text-[#74d5e8] transition-colors hover:text-[#ddff3f]" data-testid="link-footer-top"><span className="mono text-[9px]">Back up</span><ArrowUpRight size={14} /></a>
        </div>
      </footer>
    </main>
  );
}

function MissionIcon({ type }: { type: string }) {
  if (type === 'meme') return <ImageIcon size={18} />;
  if (type === 'crew') return <Users size={18} />;
  if (type === 'game') return <Gamepad2 size={18} />;
  if (type === 'wallet') return <LockKeyhole size={18} />;
  if (type === 'scout') return <Radio size={18} />;
  return <Trophy size={18} />;
}

type SuiWalletAccount = { address: string };
type SuiWallet = {
  name?: string;
  accounts?: SuiWalletAccount[];
  connect?: () => Promise<{ accounts?: SuiWalletAccount[] } | void>;
  features?: Record<string, { connect?: () => Promise<{ accounts?: SuiWalletAccount[] } | void> } | undefined>;
};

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

function buildReferralLink(address: string) {
  return `${window.location.origin}${missionUrl}?ref=${encodeURIComponent(address)}`;
}

function MissionHQ() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Mission Control | $JASON on Sui';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  const [activeFilter, setActiveFilter] = useState('All');
  const [selectedMission, setSelectedMission] = useState<(typeof missionBoard)[number] | null>(null);
  const [startedMissions, setStartedMissions] = useState<string[]>(() => {
    try {
      return JSON.parse(window.localStorage.getItem('jason-started-missions') || '[]') as string[];
    } catch {
      return [];
    }
  });
  const [missionNotice, setMissionNotice] = useState('');
  const [walletAddress, setWalletAddress] = useState('');
  const [walletName, setWalletName] = useState('');
  const [walletNotice, setWalletNotice] = useState('');
  const [referralGuestWallet, setReferralGuestWallet] = useState('');
  const openCommunityMissions = missionBoard.filter((mission) => mission.status === 'OPEN').length;
  const referralSource = new URLSearchParams(window.location.search).get('ref') || '';
  const visibleMissions = activeFilter === 'All'
    ? missionBoard
    : missionBoard.filter((mission) => mission.category === activeFilter);

  useEffect(() => {
    if (referralSource) {
      setMissionNotice('Referral invite detected. Open the passenger run to create your proof packet.');
    }
  }, [referralSource]);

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
        setWalletNotice('Wallet opened, but no account was shared. Approve access in your wallet and try again.');
        return;
      }
      setWalletAddress(account.address);
      setWalletName(wallet.name || 'Sui wallet');
      setWalletNotice('Wallet connected. Eligible rewards route to this address after review.');
      trackConversion('mission_wallet_connected');
    } catch {
      setWalletNotice('Wallet connection was cancelled. No transaction was sent.');
    }
  };

  const startMission = (missionId: string) => {
    setStartedMissions((current) => {
      if (current.includes(missionId)) return current;
      const next = [...current, missionId];
      window.localStorage.setItem('jason-started-missions', JSON.stringify(next));
      return next;
    });
    setMissionNotice('Mission logged. Complete the run, then submit your proof through the official channel.');
  };

  const copyMissionBrief = async () => {
    if (!selectedMission) return;
    try {
      const copied = await copyText(`${selectedMission.title}: ${selectedMission.objective}`);
      setMissionNotice(copied ? 'Mission brief copied for the crew.' : 'Copy was blocked. Select the brief manually.');
    } catch {
      setMissionNotice('Copy was blocked. Select the brief manually.');
    }
  };

  const referralLink = walletAddress ? buildReferralLink(walletAddress) : '';
  const copyReferralLink = async () => {
    if (!walletAddress) {
      setMissionNotice('Connect your Sui wallet first to create a personal referral link.');
      return;
    }
    try {
      const copied = await copyText(referralLink);
      setMissionNotice(copied ? 'Referral link copied. Send it to one real passenger.' : 'Copy was blocked. Select the referral link manually.');
    } catch {
      setMissionNotice('Copy was blocked. Select the referral link manually.');
    }
  };

  const shareReferral = async () => {
    if (!walletAddress) {
      setMissionNotice('Connect your Sui wallet first to create a personal referral link.');
      return;
    }
    const shareData = {
      title: '$JASON / Bring One Passenger',
      text: 'Join the $JASON crew on Sui. Use this invite to open Mission Control:',
      url: referralLink,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        setMissionNotice('Invite shared. The passenger can open the referral mission now.');
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          setMissionNotice('Share cancelled. Your referral link is still ready.');
        } else {
          await copyReferralLink();
        }
      }
    } else {
      await copyReferralLink();
    }
  };

  const copyReferralProofPacket = async () => {
    const guestWallet = referralGuestWallet.trim();
    if (!walletAddress) {
      setMissionNotice('Connect your Sui wallet first to create the proof packet.');
      return;
    }
    if (!guestWallet) {
      setMissionNotice('Add the new passenger wallet address to complete the proof packet.');
      return;
    }
    if (guestWallet.toLowerCase() === walletAddress.toLowerCase()) {
      setMissionNotice('The passenger must use a different Sui wallet address.');
      return;
    }
    const packet = [
      '$JASON / REFERRAL PROOF PACKET',
      'Mission: Bring One Passenger',
      `Referrer wallet: ${walletAddress}`,
      `Passenger wallet: ${guestWallet}`,
      `Referral link: ${referralLink}`,
      `Official token page: ${suiPumpUrl}`,
      `Official X: ${xUrl}`,
      `Official Telegram: ${telegramUrl}`,
      '',
      'Community proof only. This packet does not claim an automatic payout or replace review.',
    ].join('\n');
    try {
      const copied = await copyText(packet);
      setMissionNotice(copied ? 'Proof packet copied. Submit it through the official Telegram channel for review.' : 'Copy was blocked. Select the proof packet manually.');
    } catch {
      setMissionNotice('Copy was blocked. Select the proof packet manually.');
    }
  };

  const renderMissionCard = (mission: Mission) => {
    const started = startedMissions.includes(mission.id);
    return (
      <article key={mission.id} className={`mission-card flex flex-col border bg-[#0b1230] p-5 ${mission.status === 'SOON' ? 'border-white/10 opacity-80' : 'border-white/15'}`} data-testid={`card-mission-${mission.id}`}>
        <div className="flex items-start justify-between gap-4">
          <span className="grid h-10 w-10 place-items-center border border-white/15 bg-white/[.03]" style={{ color: mission.color }}><MissionIcon type={mission.icon} /></span>
          <span className="mono text-[9px]" style={{ color: mission.status === 'OPEN' ? '#ddff3f' : '#73878b' }}>{mission.status === 'OPEN' ? 'OPEN RUN' : 'LOCKED / SOON'}</span>
        </div>
        <span className="mono mt-7 text-[9px]" style={{ color: mission.color }}>{mission.category}</span>
        <h3 className="mt-3 text-2xl leading-tight text-[#f7f8ff]">{mission.title}</h3>
        <p className="mt-4 min-h-[88px] text-sm leading-relaxed text-[#a8b2d0]">{mission.description}</p>
        <div className="mt-6 grid grid-cols-2 gap-3 border-y border-white/10 py-4">
          <div><span className="mono text-[8px] text-[#73878b]">Reward</span><p className="mt-1 text-xs font-semibold text-[#ddff3f]">{mission.reward}</p></div>
          <div><span className="mono text-[8px] text-[#73878b]">Difficulty</span><p className="mt-1 text-xs text-[#f7f8ff]">{mission.difficulty}</p></div>
        </div>
        <div className="mt-auto pt-5">
          <button type="button" onClick={() => { setSelectedMission(mission); setMissionNotice(''); }} className="outline-button flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.13em]" data-testid={`button-open-mission-${mission.id}`}>
            {mission.status === 'OPEN' ? (started ? 'Mission started' : 'Open mission brief') : 'View activation plan'} <ArrowUpRight size={14} />
          </button>
        </div>
      </article>
    );
  };

  return (
    <main className="missions-page min-h-[100dvh] bg-[#050817] text-[#f7f8ff]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050817]/90 backdrop-blur-md">
        <div className="section-wrap flex h-[74px] items-center justify-between gap-4">
          <a href={import.meta.env.BASE_URL} className="group flex items-center gap-3" data-testid="link-mission-home">
            <span className="grid h-9 w-9 place-items-center rounded-full border border-[#ddff3f] text-[#ddff3f] transition-transform group-hover:rotate-[-18deg]"><CarFront size={18} strokeWidth={2.5} /></span>
            <span className="display text-3xl tracking-wide text-[#f5efd9]">$JASON</span>
          </a>
          <div className="hidden items-center gap-3 sm:flex">
            <span className="status-dot h-2 w-2 rounded-full bg-[#ddff3f]" />
            <span className="mono text-[9px] text-[#73878b]">Mission control / public board</span>
          </div>
          <a href={telegramUrl} target="_blank" rel="noreferrer" className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.14em]" data-testid="button-join-telegram">
            Join the crew <ArrowUpRight size={14} />
          </a>
        </div>
      </header>

      <section className="relative isolate overflow-hidden border-b border-white/10 py-16 sm:py-24">
        <div className="grid-paper absolute inset-0 -z-10 opacity-25" />
        <div className="absolute left-[-12vw] top-24 -z-10 h-px w-[62vw] rotate-[-9deg] bg-[#ff6955]/45" />
        <div className="absolute right-[-14vw] top-52 -z-10 h-px w-[56vw] rotate-[12deg] bg-[#67c7ff]/35" />
        <div className="section-wrap grid gap-12 lg:grid-cols-[1fr_.86fr] lg:items-center lg:gap-20">
          <div>
            <p className="mono text-[10px] text-[#ddff3f]">JASON / COMMUNITY OPERATIONS / 001</p>
            <h1 className="display mt-5 text-8xl leading-[.76] text-[#f5efd9] sm:text-[9.5rem]">MISSION<br /><span className="text-[#ff2dbd]">CONTROL.</span></h1>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-[#a8b2d0]">This is where the crew turns the new open-world story into action. Pick a run, make something, bring in a passenger, and build a reputation that can carry into the future game layer.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#mission-board" className="lime-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-enter-board">Enter the mission board <ArrowDownRight size={17} /></a>
              <a href="#how-it-works" className="outline-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-how-it-works">How it works <ChevronDown size={16} /></a>
            </div>
          </div>

          <div className="mission-pass relative overflow-hidden border border-[#67c7ff]/45 bg-[#0b1230] p-5 sm:p-7">
            <div className="mission-pass-glow absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#ff2dbd]/25 blur-3xl" />
            <div className="relative">
              <div className="flex items-start justify-between gap-5 border-b border-white/10 pb-6">
                 <div>
                   <span className="mono block text-[9px] text-[#ddff3f]">COMMUNITY GATE / LIVE NOW</span>
                   <h2 className="display mt-3 text-5xl leading-none text-[#f7f8ff]">THE CREW<br /><span className="text-[#ddff3f]">IS ACTIVE.</span></h2>
                 </div>
                 <Users className="text-[#ddff3f]" size={23} />
              </div>
              <div className="mt-7 grid grid-cols-2 gap-3">
                <div className="border border-white/10 bg-white/[.03] p-4">
                   <span className="mono text-[9px] text-[#ddff3f]">Community live</span>
                   <p className="display mt-2 text-4xl text-[#f7f8ff]">{openCommunityMissions}</p>
                </div>
                 <div className="border border-white/10 bg-white/[.03] p-4">
                    <span className="mono text-[9px] text-[#67c7ff]">GTA readiness</span>
                    <p className="display mt-2 text-4xl text-[#f7f8ff]">06</p>
                </div>
              </div>
                <p className="mt-6 text-sm leading-relaxed text-[#a8b2d0]">Community runs are live now. The GTA-style game lane is a six-day readiness gate. Start a community brief free, then submit proof for review; no automatic payout contract is implied.</p>
              <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-5">
                 <span className="mono text-[9px] text-[#73878b]">COMMUNITY / SEASON 01</span>
                 <span className="mono text-[9px] text-[#ddff3f]">ACTIVATED</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="overflow-hidden border-y border-white/10 bg-[#ddff3f] py-3 text-[#050817]" aria-label="Mission ticker">
        <div className="ticker-track flex w-max items-center gap-10 whitespace-nowrap">
          {Array.from({ length: 6 }, (_, index) => <span key={index} className="display flex items-center gap-10 text-2xl"><span>TAKE THE RUN. MAKE THE SIGNAL. BUILD THE CREW.</span><Zap size={17} fill="currentColor" /></span>)}
        </div>
      </div>

      <section id="mission-board" className="scroll-mt-24 border-b border-white/10 py-20 sm:py-28">
        <div className="section-wrap">
          <div className="flex flex-col justify-between gap-7 sm:flex-row sm:items-end">
            <div>
              <p className="mono text-[10px] text-[#67c7ff]">01 / Public mission board</p>
              <h2 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">PICK YOUR<br /><span className="text-[#67c7ff]">NEXT RUN.</span></h2>
            </div>
             <p className="max-w-sm text-sm leading-relaxed text-[#9eadaf]">The community lane is activated. No NFT or wallet is needed to start; connect a Sui wallet only when you are ready to receive a reviewed $JASON reward.</p>
          </div>

          <div className="mt-9 flex gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Mission categories">
            {missionFilters.map((filter) => (
              <button
                key={filter}
                type="button"
                role="tab"
                aria-selected={activeFilter === filter}
                onClick={() => setActiveFilter(filter)}
                className={`whitespace-nowrap border px-4 py-2.5 text-[10px] font-bold uppercase tracking-[.12em] transition-colors ${activeFilter === filter ? 'border-[#ddff3f] bg-[#ddff3f] text-[#050817]' : 'border-white/20 text-[#a8b2d0] hover:border-[#67c7ff] hover:text-[#67c7ff]'}`}
                data-testid={`tab-mission-${filter.toLowerCase().replaceAll(' ', '-')}`}
              >
                {filter}
              </button>
            ))}
          </div>

           <div className="mt-7 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
             {visibleMissions.map(renderMissionCard)}
           </div>
           <div className="mt-8 grid gap-3 border border-[#ddff3f]/35 bg-[#ddff3f]/[.05] p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-5">
             <span className="grid h-11 w-11 place-items-center rounded-full border border-[#ddff3f]/50 text-[#ddff3f]"><Check size={20} /></span>
             <div>
               <p className="mono text-[9px] text-[#ddff3f]">COMMUNITY LANE / ACTIVATED</p>
               <p className="mt-2 text-sm leading-relaxed text-[#d8daeb]">Choose any OPEN RUN, start it, complete the brief, and submit proof. Everyone can participate today.</p>
             </div>
             <a href="#game-missions" className="outline-button inline-flex items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.13em]">Play for $JASON <ArrowDownRight size={14} /></a>
           </div>
        </div>
      </section>

       <section id="game-missions" className="scroll-mt-24 border-b border-white/10 bg-[#06101a] py-20 sm:py-28">
         <div className="section-wrap">
           <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
             <div>
               <div className="flex items-center gap-3">
                  <span className="h-2 w-2 rounded-full bg-[#73878b]" />
                  <p className="mono text-[10px] text-[#67c7ff]">02 / GTA mission lane / LOCKED</p>
               </div>
                <h2 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">GET READY<br /><span className="text-[#67c7ff]">FOR THE GAME.</span></h2>
             </div>
              <p className="max-w-lg text-sm leading-relaxed text-[#9eadaf]">The new GTA-style runs are not live yet. Use the next six days to get your crew, wallet, and proof workflow ready; the official activation announcement opens this lane.</p>
           </div>

           <div className="mt-10 grid gap-3 border border-[#67c7ff]/35 bg-[#0b1230] p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
             <div className="flex items-start gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center border border-[#67c7ff]/50 text-[#67c7ff]"><Clock3 size={20} /></span>
               <div>
                  <p className="mono text-[9px] text-[#67c7ff]">SIX-DAY READINESS GATE</p>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#d8daeb]">These cards are previews, not live missions. Review the future objectives now, then wait for the official GTA release before playing or approving any reward transaction.</p>
               </div>
             </div>
             {walletAddress ? (
               <div className="border border-[#ddff3f]/40 bg-[#ddff3f]/[.06] px-4 py-3 text-left sm:text-right" data-testid="status-wallet-connected">
                  <span className="mono block text-[8px] text-[#ddff3f]">{walletName} / WALLET READY</span>
                 <span className="mt-1 block text-xs text-[#f7f8ff]">{shortenAddress(walletAddress)}</span>
               </div>
             ) : (
               <button type="button" onClick={connectWallet} className="lime-button inline-flex items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-connect-wallet">
                  Get wallet-ready <ArrowUpRight size={14} />
               </button>
             )}
           </div>
           {walletNotice && <p className="mt-4 text-xs text-[#67c7ff]" role="status" data-testid="status-wallet-notice">{walletNotice}</p>}

           <div className="mt-7 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
             {gameMissionBoard.map(renderMissionCard)}
           </div>

           <div className="mt-10 grid gap-3 md:grid-cols-3">
             {[
                ['01 / PREPARE', 'Read the future brief', 'Know the objective and proof requirements before the GTA release goes live.'],
                ['02 / WAIT', 'Watch the official channels', 'The official activation announcement is the only signal that unlocks these runs.'],
                ['03 / PLAY LATER', 'Submit after activation', 'Complete an eligible run, then follow the published review and claim instructions.'],
             ].map(([label, title, copy]) => (
               <div key={label} className="border border-white/15 bg-[#0b1230] p-5" data-testid={`card-game-step-${label.slice(0, 2)}`}>
                 <span className="mono text-[9px] text-[#ddff3f]">{label}</span>
                 <h3 className="mt-4 text-xl text-[#f7f8ff]">{title}</h3>
                 <p className="mt-3 text-sm leading-relaxed text-[#a8b2d0]">{copy}</p>
               </div>
             ))}
           </div>

           <div className="mt-7 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-5 text-xs leading-relaxed text-[#d8daeb]" data-testid="status-game-reward-disclosure">
              <strong className="text-[#ff6955]">Readiness disclosure.</strong> This GTA/NFT lane is intentionally locked for six days. Reward amounts shown on preview cards are planned mission targets, subject to final rules, proof review, and a published on-chain payout contract. This page never requests seed phrases, private keys, or a transfer from you.
           </div>
         </div>
       </section>

      <section id="how-it-works" className="scroll-mt-24 border-b border-white/10 bg-[#080d24] py-20 sm:py-28">
        <div className="section-wrap">
          <div className="grid gap-12 lg:grid-cols-[.7fr_1.3fr] lg:gap-20">
            <div>
              <p className="mono text-[10px] text-[#ff2dbd]">02 / How the world moves</p>
              <h2 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">FROM<br /><span className="text-[#ff2dbd]">PASSENGER</span><br />TO PLAYER.</h2>
            </div>
            <div>
              <p className="max-w-2xl text-2xl leading-tight text-[#f5efd9] sm:text-4xl">The community makes the signal. The missions turn it into a story.</p>
              <div className="mt-9 grid gap-3 sm:grid-cols-2">
                {communityMissionItems.map((item) => (
                  <div key={item.label} className="border border-white/15 bg-[#0b1230] p-5">
                    <span className="mono text-[9px]" style={{ color: item.color }}>{item.label}</span>
                    <h3 className="mt-4 text-xl text-[#f7f8ff]">{item.title}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#a8b2d0]">{item.copy}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-white/10 py-20 sm:py-28">
        <div className="section-wrap grid gap-8 lg:grid-cols-[1.1fr_.9fr] lg:items-center">
          <div>
            <p className="mono text-[10px] text-[#ddff3f]">03 / Crew activity</p>
            <h2 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">KEEP THE<br /><span className="text-[#ddff3f]">CITY MOVING.</span></h2>
            <p className="mt-6 max-w-xl text-sm leading-relaxed text-[#9eadaf]">The board is built for repeatable community activity: weekly drops, creative contests, scouting runs, crew challenges, and a future holder layer tied to the game.</p>
          </div>
          <div className="border border-white/15 bg-[#0b1230] p-5 sm:p-7">
            <div className="flex items-center justify-between border-b border-white/10 pb-5">
              <span className="flex items-center gap-2"><span className="status-dot h-2 w-2 rounded-full bg-[#ddff3f]" /><span className="mono text-[9px] text-[#ddff3f]">Board signals</span></span>
              <span className="mono text-[9px] text-[#73878b]">START HERE</span>
            </div>
            <div className="divide-y divide-white/10">
              {[
                ['NOW', 'Meme contest', 'Make the driver impossible to ignore.'],
                ['NEXT', 'Street art drop', 'Turn the case file into a city signal.'],
                ['NEXT', 'Crew challenge', 'Bring people in with context, not spam.'],
                ['LOCKED', 'NFT mission lane', 'Wallet-verified game access after activation.'],
              ].map(([status, title, copy]) => (
                <div key={title} className="flex gap-4 py-5">
                  <span className={`mono w-12 shrink-0 text-[9px] ${status === 'NOW' ? 'text-[#ddff3f]' : status === 'LOCKED' ? 'text-[#73878b]' : 'text-[#67c7ff]'}`}>{status}</span>
                  <div><p className="text-sm font-semibold text-[#f7f8ff]">{title}</p><p className="mt-1 text-xs leading-relaxed text-[#9eadaf]">{copy}</p></div>
                </div>
              ))}
            </div>
            <a href="#mission-board" className="lime-button mt-3 flex items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">Choose a mission <ArrowDownRight size={15} /></a>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[#030511] py-8">
        <div className="section-wrap flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <div><span className="display text-3xl text-[#f5efd9]">$JASON <span className="text-[#ddff3f]">/</span> MISSION CONTROL</span><p className="mono mt-2 text-[8px] text-[#73878b]">Independent community project / Sui chain</p></div>
          <div className="flex flex-wrap gap-4">
            <a href={telegramUrl} target="_blank" rel="noreferrer" className="mono text-[9px] text-[#67c7ff] hover:text-[#ddff3f]">Telegram</a>
            <a href={xUrl} target="_blank" rel="noreferrer" className="mono text-[9px] text-[#67c7ff] hover:text-[#ddff3f]">Official X</a>
            <a href={suiPumpUrl} target="_blank" rel="noreferrer" className="mono text-[9px] text-[#67c7ff] hover:text-[#ddff3f]">Token page</a>
          </div>
        </div>
      </footer>

      {selectedMission && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#030511]/85 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="mission-dialog-title">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border border-[#67c7ff]/45 bg-[#0b1230] p-6 shadow-2xl shadow-[#ff2dbd]/10 sm:p-8">
            <div className="flex items-start justify-between gap-5 border-b border-white/10 pb-6">
              <div>
                <span className="mono text-[9px]" style={{ color: selectedMission.color }}>{selectedMission.category} / {selectedMission.status}</span>
                <h2 id="mission-dialog-title" className="display mt-3 text-5xl leading-none text-[#f7f8ff]">{selectedMission.title}</h2>
              </div>
              <button type="button" onClick={() => setSelectedMission(null)} className="border border-white/20 p-2 text-[#f7f8ff] hover:border-[#ddff3f] hover:text-[#ddff3f]" aria-label="Close mission brief"><X size={18} /></button>
            </div>
            <p className="mt-7 text-lg leading-relaxed text-[#f7f8ff]">{selectedMission.objective}</p>
            <div className="mt-7 grid gap-3 sm:grid-cols-3">
              <div className="border border-white/10 p-4"><span className="mono text-[8px] text-[#73878b]">Access</span><p className="mt-2 text-sm text-[#f7f8ff]">{selectedMission.access}</p></div>
              <div className="border border-white/10 p-4"><span className="mono text-[8px] text-[#73878b]">Mission reward</span><p className="mt-2 text-sm text-[#f7f8ff]">{selectedMission.reward}</p></div>
              <div className="border border-white/10 p-4"><span className="mono text-[8px] text-[#73878b]">Timing</span><p className="mt-2 text-sm text-[#f7f8ff]">{selectedMission.due}</p></div>
            </div>
            <div className="mt-7 border-l-2 border-[#67c7ff] bg-[#67c7ff]/[.06] p-5">
              <span className="mono text-[9px] text-[#67c7ff]">Mission rules</span>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[#a8b2d0]">{selectedMission.requirements.map((requirement) => <li key={requirement} className="flex gap-2"><Check className="mt-0.5 shrink-0 text-[#ddff3f]" size={15} />{requirement}</li>)}</ul>
            </div>
             {selectedMission.category === 'Game missions' && (
                <div className="mt-6 border border-[#67c7ff]/35 bg-[#67c7ff]/[.05] p-5" data-testid="panel-game-mission-readiness">
                 <div className="flex items-start gap-3">
                    <Clock3 className="mt-0.5 shrink-0 text-[#67c7ff]" size={18} />
                   <div>
                      <span className="mono text-[9px] text-[#67c7ff]">GTA RUN / ACTIVATION PENDING</span>
                      <p className="mt-2 text-sm leading-relaxed text-[#d8daeb]">This future run is locked for six days. Read the brief now, keep your crew and wallet ready, and only play or submit after the official GTA activation announcement.</p>
                   </div>
                 </div>
                  {!walletAddress && <button type="button" onClick={connectWallet} className="outline-button mt-4 inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-connect-wallet-modal">Get wallet-ready <ArrowUpRight size={14} /></button>}
               </div>
             )}
              {selectedMission.id === 'referral-run' && (
                <div className="mt-6 border border-[#ddff3f]/35 bg-[#ddff3f]/[.05] p-5" data-testid="panel-referral-flow">
                  <div className="flex items-start gap-3">
                    <Share2 className="mt-0.5 shrink-0 text-[#ddff3f]" size={18} />
                    <div>
                      <span className="mono text-[9px] text-[#ddff3f]">REFERRAL FLOW / WALLET-LINKED PROOF</span>
                      <p className="mt-2 text-sm leading-relaxed text-[#d8daeb]">Connect your Sui wallet to create a shareable invite. After your passenger joins, add their public wallet address and copy the proof packet for review.</p>
                    </div>
                  </div>
                  {!walletAddress ? (
                    <button type="button" onClick={connectWallet} className="lime-button mt-4 inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-referral-connect-wallet">Connect wallet to start <ArrowUpRight size={14} /></button>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#ddff3f]/25 bg-[#050817]/40 px-3 py-2.5">
                        <span className="mono text-[8px] text-[#73878b]">Your referrer wallet</span>
                        <span className="text-xs text-[#f7f8ff]" data-testid="text-referral-wallet">{shortenAddress(walletAddress)}</span>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input value={referralLink} readOnly className="meme-input min-w-0 flex-1 text-xs" aria-label="Personal referral link" data-testid="input-referral-link" />
                        <button type="button" onClick={copyReferralLink} className="outline-button inline-flex items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]" data-testid="button-copy-referral-link"><Copy size={14} /> Copy link</button>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <button type="button" onClick={shareReferral} className="outline-button inline-flex flex-1 items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]" data-testid="button-share-referral"><Share2 size={14} /> Share invite</button>
                        <input value={referralGuestWallet} onChange={(event) => setReferralGuestWallet(event.target.value)} className="meme-input min-w-0 flex-1 text-xs" placeholder="Passenger wallet address" aria-label="Passenger wallet address" data-testid="input-referral-passenger-wallet" />
                      </div>
                      <button type="button" onClick={copyReferralProofPacket} className="lime-button flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]" data-testid="button-copy-referral-proof"><FileText size={14} /> Copy proof packet</button>
                      <p className="text-[11px] leading-relaxed text-[#73878b]">Wallet addresses are public identifiers. This is a shareable community proof packet, not an on-chain payout or automatic reward claim.</p>
                    </div>
                  )}
                  {walletNotice && <p className="mt-3 text-xs text-[#67c7ff]" role="status" data-testid="status-referral-wallet-notice">{walletNotice}</p>}
                </div>
              )}
              {selectedMission.id === 'meme-run' && (
                <div className="mt-6 border border-[#ff2dbd]/35 bg-[#ff2dbd]/[.05] p-5" data-testid="panel-meme-lab-link">
                  <div className="flex items-start gap-3">
                    <ImageIcon className="mt-0.5 shrink-0 text-[#ff2dbd]" size={18} />
                    <div>
                      <span className="mono text-[9px] text-[#ff2dbd]">CREATIVE RUN / MEME LAB READY</span>
                      <p className="mt-2 text-sm leading-relaxed text-[#d8daeb]">Build the meme in the live generator, export a PNG, then publish your original post with the mission tags.</p>
                    </div>
                  </div>
                  <a href={`${homeUrl}#meme-lab`} className="lime-button mt-4 inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-open-meme-lab">Open Meme Lab <ArrowUpRight size={14} /></a>
                </div>
              )}
             {selectedMission.status === 'SOON' && <p className="mt-6 flex items-center gap-2 text-xs text-[#73878b]"><Clock3 size={14} />This lane is locked for six days and opens only after the official GTA/NFT activation announcement.</p>}
            {missionNotice && <p className="mt-5 text-xs text-[#ddff3f]" role="status">{missionNotice}</p>}
            <div className="mt-7 flex flex-wrap gap-3">
              {selectedMission.status === 'OPEN' && <button type="button" onClick={() => startMission(selectedMission.id)} className="lime-button inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">{startedMissions.includes(selectedMission.id) ? 'Mission started' : 'Start this mission'} <ArrowDownRight size={15} /></button>}
              <button type="button" onClick={copyMissionBrief} className="outline-button inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]"><Copy size={14} /> Copy brief</button>
              <a href={telegramUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('mission_submit_telegram')} className="outline-button inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">Submit through Telegram <ArrowUpRight size={14} /></a>
            </div>
             <p className="mt-5 text-[11px] leading-relaxed text-[#73878b]">Complete the run first, then submit your proof through the official channel. Never send wallet credentials or private keys to anyone. A real payout will only come from a published on-chain reward contract.</p>
          </div>
        </div>
      )}
    </main>
  );
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/missions" component={MissionHQ} />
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