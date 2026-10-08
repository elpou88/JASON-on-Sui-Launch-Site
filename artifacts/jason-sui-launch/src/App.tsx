import { type ClipboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ArrowDownRight, ArrowLeft, ArrowUpRight, CarFront, Check, ChevronDown, Clock3, Copy, Disc3, FileText, Gamepad2, Image as ImageIcon, LockKeyhole, LogOut, Menu, Pencil, Plus, Radio, RefreshCw, Save, Send, Share2, ShieldAlert, Sparkles, Trash2, Trophy, Users, X, Zap } from 'lucide-react';
import jasonLogo from '@assets/image_1787753128912.png';
import jasonLabsBackground from '@assets/image_1788186485926.png';
import nftAfterglow from '@/assets/nft-characters/nft-afterglow.jpg';
import nftBlueShift from '@/assets/nft-characters/nft-blue-shift.jpg';
import nftChromeGhost from '@/assets/nft-characters/nft-chrome-ghost.jpg';
import nftLunarJason from '@/assets/nft-characters/nft-lunar-jason.jpg';
import nftNeonOracle from '@/assets/nft-characters/nft-neon-oracle.jpg';
import nftNightCircuit from '@/assets/nft-characters/nft-night-circuit.jpg';
import nftPlasmaBorn from '@/assets/nft-characters/nft-plasma-born.jpg';
import nftRedline from '@/assets/nft-characters/nft-redline.jpg';
import nftStarlet9 from '@/assets/nft-characters/nft-starlet-9.jpg';
import nftVoidRunner from '@/assets/nft-characters/nft-void-runner.jpg';
import { ErrorBoundary } from '@/components/error-boundary';
import { JasonHouseAdminControl } from '@/components/JasonHouseAdminControl';
import { JasonSlotsHouseAdminControl } from '@/components/JasonSlotsHouseAdminControl';
import { SuiHouseAdminControl } from '@/components/SuiHouseAdminControl';
import JasonCasino from '@/components/JasonCasino';
import JasonSlotsArcade from '@/components/slots/JasonSlotsArcade';
import JasonBetting from '@/components/JasonBetting';
import FairnessExplorer from '@/pages/FairnessExplorer';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Link, Route, Switch, Router as WouterRouter, useLocation } from 'wouter';

const queryClient = new QueryClient();

const navItems = [
  { label: 'Token', href: `${import.meta.env.BASE_URL}token` },
  { label: 'News', href: `${import.meta.env.BASE_URL}news` },
  { label: 'NFT', href: `${import.meta.env.BASE_URL}nft` },
  { label: 'Community', href: `${import.meta.env.BASE_URL}missions` },
  { label: 'Casino', href: `${import.meta.env.BASE_URL}casino` },
  { label: 'Betting', href: `${import.meta.env.BASE_URL}betting` },
  { label: 'Fairness', href: `${import.meta.env.BASE_URL}fairness` },
];

const launchTransmission = 'THE SUI DRIVER JUST PULLED UP. $JASON is live on the SuiPump bonding curve.';
const suiPumpUrl = 'https://suipump.org/token/0x278af8e56c193dde4b088466de96326882de9d970e466f62da286d195116f2f9';
const tokenAddress = '0x278af8e56c193dde4b088466de96326882de9d970e466f62da286d195116f2f9';
const contractAddress = '0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP';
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
const tokenEvidence = [
  {
    label: 'Dev sold',
    status: 'NOT PROVEN',
    copy: 'No verified dev-sale event is returned by the public data shown here. Wallet activity alone is not enough to label a sale.',
    color: '#ff6955',
  },
  {
    label: 'Bundled transactions',
    status: 'NOT CLASSIFIED',
    copy: 'The app can inspect commands and object changes, but it does not claim bundled trading without a verified transaction pattern.',
    color: '#67c7ff',
  },
  {
    label: 'Locked tokens',
    status: 'NOT RETURNED',
    copy: 'No vesting contract, lock object, or allocation schedule is surfaced in this public snapshot. Treat the lock state as unknown.',
    color: '#ff2dbd',
  },
];
const communityMissionItems = [
  {
    label: 'Find your crew',
    title: 'Join the open world',
    copy: 'The community starts in public channels: share ideas, create art, help new members verify the official links, and take part in open crew challenges. You do not need an NFT to be part of the community.',
    color: '#74d5e8',
  },
  {
    label: 'Take a mission',
    title: 'Choose your run',
    copy: 'Missions can be creative, social, or game-connected: build a poster, complete a community challenge, discover a location, or help move the story forward. Each mission will publish its rules, deadline, and eligibility before it starts.',
    color: '#ff6955',
  },
  {
    label: 'Prove the run',
    title: 'Submit your evidence',
    copy: 'Complete the mission, then submit the requested proof through the official channel. A community review process checks entries against the published rules instead of relying on private DMs or vague claims.',
    color: '#ddff3f',
  },
  {
    label: 'Build your rep',
    title: 'Earn crew status',
    copy: 'Consistent contributors build a visible reputation through roles, badges, shout-outs, and access to new community drops. Progress is about participation and contribution—not promising a token price or financial return.',
    color: '#67c7ff',
  },
  {
    label: 'Unlock the game layer',
    title: 'NFT holders go deeper',
    copy: 'When the Q5 utility layer is activated, eligible JASON NFT holders can connect a Sui wallet, verify ownership, and access holder-only missions or game-linked content. Final benefits will be published before activation.',
    color: '#ff2dbd',
  },
];
const labBriefs = {
  crime: {
    index: '01',
    title: 'Execution map',
    reads: 'Transaction digest, sender, effects, commands, gas, objects, events, and balance deltas.',
    returns: 'A normalized evidence packet linked back to Sui Vision.',
    boundary: 'Shows what executed; it does not explain intent or identify a developer.',
  },
  autopsy: {
    index: '02',
    title: 'State history',
    reads: 'Current object content, owner, version, previous transaction, and prior object versions.',
    returns: 'A version-by-version chain trail with the returned JSON state.',
    boundary: 'Shows state transitions; it does not recover fields the API did not return.',
  },
  museum: {
    index: '03',
    title: 'Consumed state',
    reads: 'Deleted, wrapped, and other terminal object changes from the loaded transaction.',
    returns: 'An exhibit list with last known versions, types, and source checkpoint.',
    boundary: 'A consumed object is not automatically destroyed, stolen, or suspicious.',
  },
  capability: {
    index: '04',
    title: 'Published bytecode',
    reads: 'A published Move package ID, module metadata, functions, structs, friends, and disassembly.',
    returns: 'A package structure map that can be inspected before any wallet action.',
    boundary: 'Readable bytecode is not a safety audit and does not authorize a call.',
  },
  trace: {
    index: '05',
    title: 'Public provenance',
    reads: 'Wallet, token type, object, or package address activity and creator evidence.',
    returns: 'Sampled balances, sent/affected transactions, creator attribution, and review signals.',
    boundary: 'Activity signals are not a verdict about a person, team, or project.',
  },
  signals: {
    index: '06',
    title: 'Token risk signals',
    reads: 'The loaded transaction response plus the public token evidence states shown in this app.',
    returns: 'Explicit dev-sale, bundle, and lock/vesting statuses with the reason for each.',
    boundary: 'No label is upgraded to proven without a verifiable on-chain role or contract.',
  },
} as const;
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
    due: 'GTA 6 release / activation gate',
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
    due: 'GTA 6 release / activation gate',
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
    due: 'GTA 6 release / activation gate',
    color: '#ff2dbd',
    icon: 'crew',
  },
];
const missionFilters = ['All', 'Meme contest', 'Street missions', 'Crew challenges', 'NFT missions'];
const xUrl = 'https://x.com/jason_sui__';
const telegramUrl = 'https://t.me/jason_sui_2026';
const briefUrl = `${import.meta.env.BASE_URL}jason-investor-brief.html`;
const missionUrl = `${import.meta.env.BASE_URL}missions`;
const labsUrl = `${import.meta.env.BASE_URL}labs`;
const homeUrl = import.meta.env.BASE_URL;
const casinoUrl = `${import.meta.env.BASE_URL}casino`;
const bettingUrl = `${import.meta.env.BASE_URL}betting`;
const newsUrl = `${import.meta.env.BASE_URL}news`;
const nftUrl = `${import.meta.env.BASE_URL}nft`;
const tokenUrl = `${import.meta.env.BASE_URL}token`;
const nftCharacterImages: Record<string, string> = {
  'afterglow': nftAfterglow,
  'blue-shift': nftBlueShift,
  'chrome-ghost': nftChromeGhost,
  'lunar-jason': nftLunarJason,
  'neon-oracle': nftNeonOracle,
  'night-circuit': nftNightCircuit,
  'plasma-born': nftPlasmaBorn,
  'redline': nftRedline,
  'starlet-9': nftStarlet9,
  'void-runner': nftVoidRunner,
};
const jasonCurveId = '0x278af8e56c193dde4b088466de96326882de9d970e466f62da286d195116f2f9';
const suiGraphqlUrl = 'https://graphql.mainnet.sui.io/graphql';
const suiVisionTxUrl = 'https://suivision.xyz/txblock/';
const suiVisionObjectUrl = 'https://suivision.xyz/object/';

type SuiGraphqlResponse<T> = {
  data?: T;
  errors?: Array<{ message?: string }>;
};

type SuiObjectChange = {
  type?: string;
  objectId?: string;
  objectType?: string;
  sender?: string;
  version?: string;
  digest?: string;
  packageId?: string;
};

type SuiTransactionResult = {
  digest?: string;
  sender?: string;
  kind?: string;
  expirationEpoch?: string;
  checkpoint?: string;
  timestampMs?: string;
  version?: string;
  lamportVersion?: string;
  effectsDigest?: string;
  gasInput?: {
    price?: string;
    budget?: string;
    sponsor?: string;
    payment?: Array<{ objectId?: string; version?: string; digest?: string }>;
  };
  gasSummary?: {
    computationCost?: string;
    storageCost?: string;
    storageRebate?: string;
    nonRefundableStorageFee?: string;
  };
  dependencies?: string[];
  commands?: Array<{
    kind?: string;
    moveCall?: {
      name?: string;
      fullyQualifiedName?: string;
      module?: string;
      visibility?: string;
      isEntry?: boolean;
      parameters?: string[];
      returns?: string[];
    };
    modules?: number;
    dependencies?: number;
    type?: string;
  }>;
  effects?: {
    status?: { status?: string; error?: string };
    created?: Array<{ reference?: { objectId?: string; version?: string; digest?: string } }>;
    mutated?: Array<{ reference?: { objectId?: string; version?: string; digest?: string } }>;
    deleted?: Array<{ objectId?: string; version?: string; digest?: string }>;
    wrapped?: Array<{ objectId?: string; version?: string; digest?: string }>;
    unwrapped?: Array<{ reference?: { objectId?: string; version?: string; digest?: string } }>;
    unwrapped_then_deleted?: Array<{ objectId?: string; version?: string; digest?: string }>;
    gasUsed?: { computationCost?: string; storageCost?: string; storageRebate?: string };
  };
  objectChanges?: SuiObjectChange[];
  balanceChanges?: Array<{ owner?: unknown; coinType?: string; amount?: string }>;
  events?: Array<{ type?: string; packageId?: string; transactionModule?: string; sender?: string; parsedJson?: unknown }>;
};

type SuiObjectResult = {
  data?: {
    objectId?: string;
    version?: string;
    digest?: string;
    type?: string;
    owner?: unknown;
    previousTransaction?: string;
    content?: { dataType?: string; type?: string; fields?: Record<string, unknown> };
    display?: { data?: Record<string, string | null> };
  };
  error?: { code?: string; object_id?: string; version?: string };
};

type SuiTransactionQuery = {
  data?: Array<{
    digest?: string;
    checkpoint?: string;
    timestampMs?: string;
    version?: string;
    objectType?: string;
    owner?: string;
    content?: unknown;
  }>;
  nextCursor?: unknown;
  hasNextPage?: boolean;
};

type SuiBalance = {
  coinType?: string;
  totalBalance?: string;
};

type SuiAddressReport = {
  address: string;
  balances: SuiBalance[];
  outgoing: SuiTransactionQuery;
  affected: SuiTransactionQuery;
  target?: {
    address: string;
    kind: 'object' | 'package';
    type?: string;
    creator?: string;
    creatorSource?: string;
    previousTransaction?: string;
  };
  signals: Array<{
    label: string;
    status: 'REVIEW' | 'OBSERVED' | 'NOT PROVEN';
    detail: string;
  }>;
};

type SavedScamCase = {
  id: string;
  crewId?: string | null;
  crewName?: string | null;
  address: string;
  targetAddress?: string | null;
  targetKind?: 'object' | 'package' | null;
  targetType?: string | null;
  creatorAddress?: string | null;
  creatorSource?: string | null;
  previousTransaction?: string | null;
  signals: Array<{ label: string; status: 'REVIEW' | 'OBSERVED' | 'NOT PROVEN'; detail: string }>;
  balanceCount: number;
  outgoingCount: number;
  affectedCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  scanCount: number;
};

type CrewSummary = {
  id: string;
  name: string;
  points: number;
  proofCount: number;
  joinedAt: string;
};

type GraphqlObjectState = {
  address?: string;
  version?: number;
  digest?: string;
  owner?: {
    address?: { address?: string };
    initialSharedVersion?: number;
    startVersion?: number;
  } | null;
  previousTransaction?: { digest?: string; sender?: { address?: string } | null } | null;
  asMoveObject?: { contents?: { type?: { repr?: string }; json?: unknown } | null } | null;
  asMovePackage?: { modules?: { nodes?: Array<{ name?: string; fullyQualifiedName?: string; disassembly?: string }> } } | null;
};

type GraphqlObjectChange = {
  address?: string;
  inputState?: GraphqlObjectState | null;
  outputState?: GraphqlObjectState | null;
  idCreated?: boolean;
  idDeleted?: boolean;
};

type GraphqlTransaction = {
  digest?: string;
  sender?: { address?: string } | null;
  expiration?: { epochId?: number } | null;
  gasInput?: {
    gasPrice?: string;
    gasBudget?: string;
    gasSponsor?: { address?: string } | null;
    gasPayment?: { nodes?: Array<{ address?: string; version?: number; digest?: string }> } | null;
  } | null;
  transactionJson?: string | null;
  kind?: {
    __typename?: string;
    commands?: { nodes?: GraphqlCommand[] } | null;
  } | null;
  effects?: {
    checkpoint?: { sequenceNumber?: number } | null;
    version?: number;
    lamportVersion?: number;
    effectsDigest?: string;
    status?: string;
    executionError?: { message?: string } | null;
    timestamp?: string | null;
    gasEffects?: { gasSummary?: GraphqlGasSummary | null } | null;
    objectChanges?: { nodes?: GraphqlObjectChange[] } | null;
    events?: { nodes?: Array<{ sender?: { address?: string } | null; contents?: { type?: { repr?: string }; json?: unknown } | null }> } | null;
    balanceChanges?: { nodes?: Array<{ owner?: { address?: string } | null; coinType?: { repr?: string } | null; amount?: string }> } | null;
    dependencies?: { nodes?: Array<{ digest?: string }> } | null;
  } | null;
};

type GraphqlGasSummary = {
  computationCost?: string;
  storageCost?: string;
  storageRebate?: string;
  nonRefundableStorageFee?: string;
};

type GraphqlCommand = {
  __typename?: string;
  function?: {
    name?: string;
    fullyQualifiedName?: string;
    visibility?: string;
    isEntry?: boolean;
    module?: { name?: string; fullyQualifiedName?: string } | null;
    parameters?: Array<{ repr?: string }>;
    return?: Array<{ repr?: string }>;
  } | null;
  modules?: string[] | null;
  dependencies?: string[] | null;
  type?: { repr?: string } | null;
};

type GraphqlObjectQuery = {
  object?: (GraphqlObjectState & {
    asMoveObject?: { contents?: { type?: { repr?: string }; json?: unknown } | null } | null;
    objectVersionsBefore?: { nodes?: Array<GraphqlObjectState> } | null;
  }) | null;
};

type GraphqlPackageQuery = {
  package?: {
    address?: string;
    version?: number;
    digest?: string;
    modules?: { nodes?: GraphqlMoveModule[] } | null;
  } | null;
};

type GraphqlMoveModule = {
  name?: string;
  fullyQualifiedName?: string;
  disassembly?: string;
  fileFormatVersion?: number;
  friends?: { nodes?: Array<{ name?: string; fullyQualifiedName?: string }> } | null;
  functions?: { nodes?: GraphqlMoveFunction[] } | null;
  structs?: { nodes?: GraphqlMoveStruct[] } | null;
};

type GraphqlMoveFunction = {
  name?: string;
  fullyQualifiedName?: string;
  isEntry?: boolean;
  visibility?: string;
  parameters?: Array<{ repr?: string }>;
  return?: Array<{ repr?: string }>;
};

type GraphqlMoveStruct = {
  name?: string;
  fullyQualifiedName?: string;
  abilities?: string[];
  fields?: Array<{ name?: string; type?: { repr?: string } | null }>;
};

type GraphqlCurveQuery = {
  object?: { asMoveObject?: { contents?: { json?: unknown } | null } | null } | null;
};

type GraphqlAddressQuery = {
  address?: {
    balances?: { nodes?: Array<{ coinType?: { repr?: string } | null; totalBalance?: string }> } | null;
    outgoing?: { nodes?: GraphqlAddressTransaction[] } | null;
    affected?: { nodes?: GraphqlAddressTransaction[] } | null;
  } | null;
};

type GraphqlAddressTransaction = {
  digest?: string;
  effects?: { checkpoint?: { sequenceNumber?: number } | null; timestamp?: string | null } | null;
};

type GraphqlLatestTransactionQuery = {
  transactions?: { nodes?: Array<{ digest?: string }> } | null;
};

type GraphqlScamTraceQuery = {
  address?: GraphqlAddressQuery['address'];
  object?: (GraphqlObjectState & {
    objectVersionsBefore?: { nodes?: GraphqlObjectState[] } | null;
  }) | null;
  package?: {
    address?: string;
    previousTransaction?: { digest?: string; sender?: { address?: string } | null } | null;
    packageVersionsBefore?: { nodes?: GraphqlObjectState[] } | null;
  } | null;
};

async function callSuiGraphql<T>(query: string, variables: Record<string, unknown> = {}) {
  const response = await fetch(suiGraphqlUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const payload = await response.json() as SuiGraphqlResponse<T>;
  if (!response.ok || payload.errors?.length) {
    const message = payload.errors?.map((error) => error.message).filter(Boolean).join('; ');
    throw new Error(message || `Sui GraphQL returned ${response.status}`);
  }
  if (!payload.data) throw new Error('Sui GraphQL returned an empty result.');
  return payload.data;
}

function graphqlNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizeObjectChange(change: GraphqlObjectChange): SuiObjectChange {
  const inputState = change.inputState;
  const outputState = change.outputState;
  const type = change.idDeleted || (!outputState && inputState)
    ? 'deleted'
    : change.idCreated || (!inputState && outputState)
      ? 'created'
      : 'mutated';
  const state = outputState || inputState;
  return {
    type,
    objectId: change.address,
    objectType: state?.asMoveObject?.contents?.type?.repr,
    version: state?.version === undefined ? undefined : String(state.version),
    digest: state?.digest,
  };
}

function normalizeGraphqlTransaction(transaction: GraphqlTransaction | null): SuiTransactionResult {
  if (!transaction?.digest) throw new Error('Sui GraphQL returned no transaction for that digest.');
  const effects = transaction.effects;
  const timestamp = effects?.timestamp ? Date.parse(effects.timestamp) : Number.NaN;
  return {
    digest: transaction.digest,
    sender: transaction.sender?.address,
    kind: transaction.kind?.__typename,
    expirationEpoch: transaction.expiration?.epochId === undefined ? undefined : String(transaction.expiration.epochId),
    checkpoint: effects?.checkpoint?.sequenceNumber === undefined ? undefined : String(effects.checkpoint.sequenceNumber),
    timestampMs: Number.isNaN(timestamp) ? undefined : String(timestamp),
    version: effects?.version === undefined ? undefined : String(effects.version),
    lamportVersion: effects?.lamportVersion === undefined ? undefined : String(effects.lamportVersion),
    effectsDigest: effects?.effectsDigest,
    gasInput: transaction.gasInput ? {
      price: transaction.gasInput.gasPrice,
      budget: transaction.gasInput.gasBudget,
      sponsor: transaction.gasInput.gasSponsor?.address,
      payment: transaction.gasInput.gasPayment?.nodes?.map((payment) => ({
        objectId: payment.address,
        version: payment.version === undefined ? undefined : String(payment.version),
        digest: payment.digest,
      })),
    } : undefined,
    gasSummary: effects?.gasEffects?.gasSummary || undefined,
    dependencies: effects?.dependencies?.nodes?.map((dependency) => dependency.digest).filter((digest): digest is string => Boolean(digest)),
    commands: transaction.kind?.commands?.nodes?.map((command) => ({
      kind: command.__typename,
      moveCall: command.function ? {
        name: command.function.name,
        fullyQualifiedName: command.function.fullyQualifiedName,
        module: command.function.module?.fullyQualifiedName || command.function.module?.name,
        visibility: command.function.visibility,
        isEntry: command.function.isEntry,
        parameters: command.function.parameters?.map((parameter) => parameter.repr || 'unknown') || [],
        returns: command.function.return?.map((item) => item.repr || 'unknown') || [],
      } : undefined,
      modules: command.modules?.length,
      dependencies: command.dependencies?.length,
      type: command.type?.repr,
    })),
    effects: {
      status: { status: effects?.status, error: effects?.executionError?.message },
    },
    objectChanges: effects?.objectChanges?.nodes?.map(normalizeObjectChange),
    events: effects?.events?.nodes?.map((event) => ({
      type: event.contents?.type?.repr,
      sender: event.sender?.address,
      parsedJson: event.contents?.json,
    })),
    balanceChanges: effects?.balanceChanges?.nodes?.map((change) => ({
      owner: change.owner?.address,
      coinType: change.coinType?.repr,
      amount: change.amount,
    })),
  };
}

function normalizeGraphqlOwner(owner: GraphqlObjectState['owner']) {
  if (!owner) return undefined;
  if (owner.address?.address) return { AddressOwner: owner.address.address };
  if (owner.initialSharedVersion !== undefined) return { Shared: owner.initialSharedVersion };
  if (owner.startVersion !== undefined) return { ConsensusAddressOwner: owner.startVersion };
  return undefined;
}

function normalizeGraphqlObject(object: GraphqlObjectQuery['object']): SuiObjectResult {
  if (!object?.address) throw new Error('Sui GraphQL returned no current object state. It may be historical or consumed.');
  const contents = object.asMoveObject?.contents;
  return {
    data: {
      objectId: object.address,
      version: object.version === undefined ? undefined : String(object.version),
      digest: object.digest,
      type: contents?.type?.repr,
      owner: normalizeGraphqlOwner(object.owner),
      previousTransaction: object.previousTransaction?.digest,
      content: contents ? {
        dataType: 'moveObject',
        type: contents.type?.repr,
        fields: contents.json && typeof contents.json === 'object' ? contents.json as Record<string, unknown> : undefined,
      } : undefined,
    },
  };
}

function normalizeGraphqlHistory(nodes: GraphqlObjectState[] | undefined): SuiTransactionQuery {
  return {
    data: nodes?.map((entry) => ({
      digest: entry.previousTransaction?.digest,
      version: entry.version === undefined ? undefined : String(entry.version),
      objectType: entry.asMoveObject?.contents?.type?.repr,
      owner: formatOwner(normalizeGraphqlOwner(entry.owner)),
      content: entry.asMoveObject?.contents?.json,
    })),
  };
}

function findCreatorAddress(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const creator = findCreatorAddress(entry);
      if (creator) return creator;
    }
    return undefined;
  }
  const record = value as Record<string, unknown>;
  for (const key of ['creator', 'creator_address', 'creatorAddress', 'created_by', 'createdBy']) {
    const candidate = record[key];
    if (typeof candidate === 'string' && /^0x[0-9a-fA-F]{1,64}$/.test(candidate)) return candidate;
  }
  return undefined;
}

function parseTraceInput(value: string) {
  const normalized = value.trim().replace(/\s+/g, '');
  if (/^0x[0-9a-fA-F]{1,64}$/.test(normalized)) {
    return { address: normalized, moveType: undefined as string | undefined };
  }
  const moveTypeMatch = normalized.match(/^(0x[0-9a-fA-F]{1,64})::[A-Za-z_][A-Za-z0-9_]*::[A-Za-z_][A-Za-z0-9_<>:,]*$/);
  if (moveTypeMatch) {
    return { address: moveTypeMatch[1], moveType: normalized };
  }
  return undefined;
}

function buildScamSignals(target: SuiAddressReport['target'], balances: SuiBalance[], outgoing: SuiTransactionQuery, affected: SuiTransactionQuery) {
  const signals: SuiAddressReport['signals'] = [];
  const type = target?.type || '';
  if (type && /(TreasuryCap|UpgradeCap|AdminCap|Publisher|Witness|Cap<)/i.test(type)) {
    signals.push({
      label: 'Control capability language',
      status: 'REVIEW',
      detail: 'The object type contains a capability pattern. Verify the published package and entry points before signing anything.',
    });
  }
  if (target?.creatorSource === 'creation transaction sender') {
    signals.push({
      label: 'Creator was inferred',
      status: 'REVIEW',
      detail: 'The object did not expose a creator field; the creator shown is the sender of its first recorded transaction.',
    });
  }
  if (target?.kind === 'object' && !target.creator) {
    signals.push({
      label: 'Creator not exposed',
      status: 'REVIEW',
      detail: 'This object did not expose a creator field or a usable creation sender, so no creator wallet was attributed.',
    });
  }
  if (balances.length > 3) {
    signals.push({
      label: 'Multiple asset types',
      status: 'REVIEW',
      detail: `${balances.length} coin types are visible on the traced wallet. This is a review cue, not proof of malicious behavior.`,
    });
  }
  if (outgoing.data?.length) {
    signals.push({
      label: target?.creator ? 'Creator wallet has outgoing activity' : 'Wallet has outgoing activity',
      status: 'OBSERVED',
      detail: `${outgoing.data.length} recent SENT transactions were returned by Sui GraphQL.`,
    });
  }
  if (affected.data?.length) {
    signals.push({
      label: target?.creator ? 'Creator wallet is chain-active' : 'Wallet is chain-active',
      status: 'OBSERVED',
      detail: `${affected.data.length} recent AFFECTED transactions were returned by Sui GraphQL.`,
    });
  }
  if (!signals.length) {
    signals.push({
      label: 'No automatic red flag',
      status: 'NOT PROVEN',
      detail: 'The available public data does not prove a scam or a clean project. Review the package, sources, and transaction intent yourself.',
    });
  }
  return signals;
}

function txObjectId(change: { objectId?: string; reference?: { objectId?: string } }) {
  return change.objectId || change.reference?.objectId || '';
}

function formatChainTime(timestampMs?: string) {
  if (!timestampMs) return 'TIME NOT RETURNED';
  const date = new Date(Number(timestampMs));
  return Number.isNaN(date.getTime()) ? 'TIME NOT RETURNED' : date.toLocaleString();
}

function formatOwner(owner: unknown) {
  if (!owner) return 'OWNER NOT RETURNED';
  if (typeof owner === 'string') return owner;
  if (typeof owner === 'object') {
    const record = owner as Record<string, unknown>;
    const address = record.AddressOwner || record.ObjectOwner || record.Shared || record.Immutable;
    if (typeof address === 'string') return address;
    if (address && typeof address === 'object') return JSON.stringify(address);
    return JSON.stringify(owner);
  }
  return String(owner);
}

function formatEvidenceJson(value: unknown, maxLength = 900) {
  if (value === undefined || value === null) return 'Not returned';
  try {
    const serialized = JSON.stringify(value, null, 2);
    if (!serialized) return 'Not returned';
    return serialized.length > maxLength ? `${serialized.slice(0, maxLength)}\n…` : serialized;
  } catch {
    return 'Value could not be rendered';
  }
}

function formatGasValue(value?: string) {
  return value ? `${value} MIST` : 'Not returned';
}

function formatList(values: string[] | undefined, empty = 'None returned') {
  return values?.length ? values.join(', ') : empty;
}

type NewsItem = {
  id: string;
  category: 'Official' | 'Community';
  date: string;
  title: string;
  excerpt: string;
  detail: string;
  source: string;
  sourceUrl: string;
  imageUrl?: string;
  color: string;
  createdAt?: string;
  engagement?: number;
};

const newsUrlPattern = /((?:https?:\/\/|www\.)[^\s<]+|(?:x\.com|www\.x\.com|twitter\.com|www\.twitter\.com|pic\.twitter\.com)\/[^\s<]+)/gi;
const newsUrlStartPattern = /^(?:https?:\/\/|www\.|x\.com\/|www\.x\.com\/|twitter\.com\/|www\.twitter\.com\/|pic\.twitter\.com\/)/i;

function LinkedNewsText({ text }: { text: string }) {
  return (
    <>
      {text.split(newsUrlPattern).map((part, index) => {
        if (!part) return null;
        if (!newsUrlStartPattern.test(part)) return <span key={`${part}-${index}`}>{part}</span>;
        const trailingMatch = part.match(/[.,!?;:)\]}]+$/);
        const trailing = trailingMatch?.[0] || '';
        const linkText = trailing ? part.slice(0, -trailing.length) : part;
        const href = /^https?:\/\//i.test(linkText) ? linkText : `https://${linkText}`;
        return (
          <span key={`${part}-${index}`}>
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="news-inline-link"
              onClick={(event) => event.stopPropagation()}
            >
              {linkText}
            </a>
            {trailing}
          </span>
        );
      })}
    </>
  );
}

type AdminDraft = {
  title: string;
  category: 'Official' | 'Community';
  excerpt: string;
  detail: string;
  source: string;
  sourceUrl: string;
  imageUrl: string;
};

const emptyAdminDraft: AdminDraft = {
  title: '',
  category: 'Official',
  excerpt: '',
  detail: '',
  source: 'Manual dispatch',
  sourceUrl: '',
  imageUrl: '',
};

const newsItems: NewsItem[] = [
  {
    id: 'x-sync-pending',
    category: 'Official',
    date: 'AWAITING SYNC',
    title: 'THE X DISPATCH IS LOADING.',
    excerpt: 'Verified Jason/GTA posts will appear here when the X source responds.',
    detail: 'The feed only displays public posts returned by the connected X source. No placeholder, rumor, or private message is presented as news.',
    source: 'Connected X feed',
    sourceUrl: xUrl,
    color: '#ddff3f',
  },
];

const worldDestinations = [
  { label: 'Trailer', kicker: 'Start here', title: 'The signal', copy: 'See the world in one dispatch.', href: '#top', icon: Radio, color: '#ddff3f' },
  { label: 'Characters', kicker: 'Meet the cast', title: 'The driver', copy: 'Get to know Jason and the crew.', href: '#story', icon: Users, color: '#67c7ff' },
  { label: 'Token', kicker: 'Evidence locker', title: 'The Jason File', copy: 'Check the live Sui market facts.', href: '#file', icon: Disc3, color: '#ff2dbd' },
  { label: 'News', kicker: 'Daily dispatch', title: 'The latest', copy: 'Catch up before the next run.', href: '#news', icon: FileText, color: '#f5efd9' },
  { label: 'Community', kicker: 'Find your crew', title: 'Mission Control', copy: 'Pick a public run and join in.', href: missionUrl, icon: Sparkles, color: '#ddff3f' },
  { label: 'Generator', kicker: 'Make something', title: 'Signal Generator', copy: 'Generate a transmission worth sharing.', href: '#generator', icon: Gamepad2, color: '#67c7ff' },
  { label: 'Casino', kicker: 'Sui on-chain', title: '$JASON Casino', copy: 'Sign a real testnet round.', href: casinoUrl, icon: Gamepad2, color: '#ff2dbd' },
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
             <a href={labsUrl} className="nav-link mono text-[10px] text-[#ddff3f]" data-testid="link-nav-jasons-labs">Labs</a>
             <Link href="/admin" className="nav-link mono text-[10px]" data-testid="link-nav-admin">Admin</Link>
        </nav>
         <a href={briefUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('investor_brief_view_nav')} className="lime-button hidden items-center gap-2 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[.14em] md:flex" data-testid="button-nav-join">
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
              <a href={labsUrl} onClick={closeMenu} className="nav-link mono text-xs text-[#ddff3f]" data-testid="link-mobile-jasons-labs">Labs</a>
              <Link href="/admin" onClick={closeMenu} className="nav-link mono text-xs" data-testid="link-mobile-admin">Admin</Link>
             <a href={briefUrl} target="_blank" rel="noreferrer" onClick={() => { closeMenu(); trackConversion('investor_brief_view_mobile'); }} className="lime-button flex w-fit items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-mobile-join">Open investor brief <ArrowUpRight size={14} /></a>
          </div>
        </nav>
      )}
    </header>
  );
}

const storyBeginnings = [
  'At 2:17 a.m., Jason parked beneath the pink glow of the Vice City overpass and checked the Sui wallet on his burner phone.',
  'Jason found a dusty payphone ringing behind a closed Little Haiti laundromat; the caller ID was a SuiNS name nobody had registered.',
  'The rain had just started when Jason pulled into the last open gas station and saw a Move object glowing in the puddle.',
  'Jason noticed a hand-drawn route taped to the windshield, marked with three validator icons and one warning: do not bridge alone.',
  'A stranger left Jason a silver key at the night market, along with a hardware wallet sealed in a fake candy wrapper.',
  'Jason was halfway across the bridge when every radio in the car went silent and his wallet flashed a new object from an unknown sender.',
  'Outside the club, Jason spotted his own car idling with nobody behind the wheel and a DeepBook order ticking down on the dashboard.',
  'Jason took the long route home and saw a green flare burning by the marina, the exact color of the crew’s encrypted Sui signal.',
  'The crew texted Jason one sentence: “Do not trust the next turn.” Then a zkLogin alert appeared from a phone he had never used.',
  'Jason opened the glove box and found a photograph dated ten years in the future, stamped with a Walrus archive reference.',
 ];

const storyMiddles = [
  'He followed the clue through neon streets while a motorcycle kept exactly three car lengths behind him and a fresh Sui transaction followed every turn.',
  'Inside was a map of the city with one location circled in blue ink, three exits crossed out, and a Move call that would expire before sunrise.',
  'The message pointed toward an empty warehouse, but the lights inside were already moving; someone was indexing the crew’s stolen objects in real time.',
  'He called the crew, but the only answer was a lighter clicking twice and a voice telling him to verify the collection before signing anything.',
  'A small boat waited at the dock with the engine warm and a single envelope on the seat, its contents backed up to a Walrus blob nobody could delete.',
  'He recognized the handwriting immediately: it belonged to someone who disappeared after the last run and left behind a wallet full of impossible provenance.',
  'The street cameras turned toward him one by one as a validator outage made the whole city feel half a second behind reality.',
  'The clue made no sense until Jason noticed the same SuiNS symbol scratched into the curb beside him, pointing toward a hidden Cetus liquidity route.',
  'He had five minutes to decide whether the signal was a trap or the cleanest lead they had ever seen; the crew’s multisig was already waiting for one final approval.',
  'The crew arrived from three different directions, each carrying a different version of the same story and the same unclaimed object from the chain.',
];

const storyEndings = [
  'Jason smiled, started the engine, and chose the exit nobody else had noticed before locking the object safely to his wallet.',
  'He pocketed the key and told the crew to keep the lights off until the city blinked first; the Move call could wait for a safer block.',
  'By dawn, the story was already moving through every back room in Vice City, copied across the crew’s encrypted archive.',
  'Jason left the envelope unopened; some secrets were more useful when they stayed dangerous and permanently verifiable.',
  'The crew disappeared before the sirens arrived, leaving tire marks, a clean transaction trail, and a fresh route on the map.',
  'He made the call, took the risk, and turned a quiet night into the beginning of a new mission for every passenger in the crew.',
  'Jason looked at the skyline and realized the next chapter had been waiting on-chain all along, hidden in an object nobody thought to inspect.',
  'The signal cut out, but not before it gave Jason one final instruction: keep driving and never sign a blind transaction.',
  'Nobody got the whole truth that night, but everybody knew Jason had found something real—and the chain remembered who found it first.',
  'He drove into the sunrise with the crew behind him, the open world ahead, and one last Sui confirmation glowing on the dash.',
];

const storyVariants = storyBeginnings.flatMap((beginning, beginningIndex) =>
  storyMiddles.flatMap((middle, middleIndex) =>
    storyEndings.map((ending, endingIndex) => ({
      key: `${beginningIndex}-${middleIndex}-${endingIndex}`,
      text: `${beginning} ${middle} ${ending}`,
    })),
  ),
);

function MemeLab() {
  const [notice, setNotice] = useState('');
  const [story, setStory] = useState(storyVariants[0].text);
  const usedStoryKeys = useRef(new Set<string>([storyVariants[0].key]));

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 4200);
  };
  const generateStory = () => {
    let availableStories = storyVariants.filter((variant) => !usedStoryKeys.current.has(variant.key));
    if (!availableStories.length) {
      usedStoryKeys.current.clear();
      availableStories = storyVariants;
    }
    const nextStory = availableStories[Math.floor(Math.random() * availableStories.length)] || storyVariants[0];
    usedStoryKeys.current.add(nextStory.key);
    setStory(nextStory.text);
    trackConversion('generator_story_generate');
    showNotice('Fresh Jason story generated.');
  };
  const copyStory = async () => {
    try {
      const copied = await copyText(story);
      showNotice(copied ? 'Story copied to your clipboard.' : 'Copy was blocked. Select the story to copy it.');
    } catch {
      showNotice('Copy was blocked. Select the story to copy it.');
    }
  };
  return (
    <section id="generator" className="meme-lab scroll-mt-24 border-y border-white/10 py-20 sm:py-28" data-testid="section-generator">
      <div className="meme-lab-grid absolute inset-0 -z-10" />
      <div className="section-wrap">
        <div className="meme-lab-intro flex flex-col justify-between gap-8 border-b border-white/10 pb-10 lg:flex-row lg:items-end">
          <div>
            <div className="flex items-center gap-3 text-[#ddff3f]">
              <span className="status-dot h-2 w-2 rounded-full bg-[#ddff3f]" />
              <span className="mono text-[10px]">Open-world meme transmission</span>
            </div>
            <h2 className="display mt-5 max-w-3xl text-7xl leading-[.78] text-[#f5efd9] sm:text-9xl">
              MAKE THE<br /><span className="text-[#ff6955]">SIGNAL</span><br /><span className="text-[#74d5e8]">SHAREABLE.</span>
            </h2>
          </div>
           <div className="max-w-sm lg:pb-1">
             <p className="text-xl leading-tight text-[#f5efd9]">A late-night story room for the people who never take the sensible exit.</p>
              <p className="mt-4 text-sm leading-relaxed text-[#9eadaf]">Spin up a fresh Vice City transmission with Sui objects, crew signals, and enough neon trouble to keep the route moving.</p>
           </div>
        </div>

         <div className="story-generator mt-12 border border-white/15 p-5 sm:p-8" data-testid="story-generator">
            <div className="story-console-topline flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3 text-[#ff6955]">
                <span className="status-dot h-2 w-2 rounded-full bg-[#ff6955]" />
                <span className="mono text-[10px]">Words-only story generator</span>
              </div>
              <div className="story-console-route mono flex items-center gap-3 text-[8px] text-[#73878b]">
                <span>Vice City / Sui chain</span>
                <span className="story-console-pip" />
                <span>Open channel</span>
              </div>
            </div>
            <div className="mt-6 flex flex-col justify-between gap-6 md:flex-row md:items-end">
             <div className="max-w-2xl">
               <h3 className="display mt-4 text-5xl leading-[.85] text-[#f5efd9] sm:text-7xl">JASON<br /><span className="text-[#74d5e8]">AFTER DARK.</span></h3>
               <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#9eadaf]">Generate a short Vice City transmission with Sui objects, wallets, validators, and crew missions woven into the plot. Stories are built from 1,000 combinations and do not repeat until the full pool has been used.</p>
             </div>
             <div className="flex w-full flex-col gap-2 md:max-w-xs">
               <button type="button" onClick={generateStory} className="lime-button flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-generate-story"><Sparkles size={15} /> Generate another story</button>
               <button type="button" onClick={copyStory} className="outline-button flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-copy-story"><Copy size={15} /> Copy story</button>
             </div>
           </div>
            <div className="story-signal-tags mt-7 flex flex-wrap gap-2">
              <span className="story-signal-tag mono text-[8px]">Sui objects</span>
              <span className="story-signal-tag mono text-[8px]">Night routes</span>
              <span className="story-signal-tag mono text-[8px]">Crew signals</span>
            </div>
            <div className="story-card mt-5 border border-[#74d5e8]/30 p-6 sm:p-8">
              <div className="story-card-scan" aria-hidden="true" />
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                <span className="mono text-[9px] text-[#ddff3f]">Jason / field note</span>
                <span className="mono text-[8px] text-[#74d5e8]">Open channel / verified signal</span>
              </div>
              <div className="relative z-10 mt-6 flex gap-4 sm:gap-6">
                <span className="story-quote-mark" aria-hidden="true">“</span>
                <p className="max-w-4xl pt-1 text-xl leading-relaxed text-[#f5efd9] sm:text-2xl" data-testid="text-generated-story">{story}</p>
              </div>
              <div className="story-card-footer relative z-10 mt-8 flex items-center gap-3">
                <span className="story-footer-line" />
                <span className="mono text-[8px] text-[#73878b]">Signal archived to the crew</span>
                <span className="ml-auto mono text-[8px] text-[#ff2dbd]">Sui / Vice City</span>
              </div>
           </div>
         </div>
      </div>
    </section>
  );
}

type JasonCurveSnapshot = {
  name?: string;
  symbol?: string;
  reserve_sui?: number;
  grad_threshold_sui?: number;
  graduated?: boolean;
};

type BatchPackResult = {
  commandCount: number;
  totalSui: number;
  payloadBytes: number;
  elapsedMs: number;
};

function BatchTransactionLab() {
  const [tradeCount, setTradeCount] = useState('1000');
  const [suiPerTrade, setSuiPerTrade] = useState('0.005');
  const [snapshot, setSnapshot] = useState<JasonCurveSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [snapshotError, setSnapshotError] = useState('');
  const [packResult, setPackResult] = useState<BatchPackResult | null>(null);
  const [testError, setTestError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    callSuiGraphql<GraphqlCurveQuery>(`
      query JasonCurveSnapshot($address: SuiAddress!) {
        object(address: $address) {
          asMoveObject {
            contents {
              json
            }
          }
        }
      }
    `, { address: jasonCurveId })
      .then((data) => {
        if (controller.signal.aborted) return;
        const json = data.object?.asMoveObject?.contents?.json;
        if (!json || typeof json !== 'object') throw new Error('The JASON curve object did not return readable state.');
        const state = json as Record<string, unknown>;
        const snapshot: JasonCurveSnapshot = {
          name: typeof state.name === 'string' ? state.name : undefined,
          symbol: typeof state.symbol === 'string' ? state.symbol : undefined,
          reserve_sui: graphqlNumber(state.sui_reserve) / 1_000_000_000,
          grad_threshold_sui: graphqlNumber(state.current_grad_threshold || state.graduation_target) / 1_000_000_000,
          graduated: state.graduated === true,
        };
        return snapshot;
      })
      .then((data) => {
        if (!data || controller.signal.aborted) return;
        setSnapshot(data);
        setSnapshotError('');
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        if (controller.signal.aborted) return;
        setSnapshotError(error instanceof Error ? error.message : 'Could not read the live curve through Sui GraphQL.');
      })
      .finally(() => setIsLoading(false));
    return () => controller.abort();
  }, []);

  const runPackingTest = () => {
    const count = Math.floor(Number(tradeCount));
    const amount = Number(suiPerTrade);
    if (!Number.isInteger(count) || count < 1 || count > 1000) {
      setTestError('Use between 1 and 1,000 inner trades.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setTestError('Enter a positive SUI amount per trade.');
      return;
    }

    setTestError('');
    const startedAt = performance.now();
    const commands = Array.from({ length: count }, (_, index) => ({
      index: index + 1,
      target: 'bonding_curve::buy',
      curve: jasonCurveId,
      amountMist: Math.round(amount * 1_000_000_000),
    }));
    const payloadBytes = new TextEncoder().encode(JSON.stringify(commands)).byteLength;
    setPackResult({
      commandCount: count,
      totalSui: count * amount,
      payloadBytes,
      elapsedMs: performance.now() - startedAt,
    });
    trackConversion('batch_transaction_lab_test');
  };

  const currentReserve = snapshot?.reserve_sui || 0;
  const graduationTarget = snapshot?.grad_threshold_sui || 9000;
  const availableBeforeGraduation = Math.max(0, graduationTarget - currentReserve);
  const plannedTotal = (Number(tradeCount) || 0) * (Number(suiPerTrade) || 0);

  return (
    <section id="batch-lab" className="scroll-mt-24 border-y border-white/10 bg-[#080d24] py-20 sm:py-28" data-testid="section-batch-lab">
      <div className="section-wrap">
        <div className="grid gap-10 lg:grid-cols-[.84fr_1.16fr] lg:items-start lg:gap-20">
          <div>
            <div className="flex items-center gap-3">
              <span className="status-dot h-2 w-2 rounded-full bg-[#ff2dbd]" />
              <p className="mono text-[10px] text-[#ff2dbd]">Experimental / local PTB packing test</p>
            </div>
            <h2 className="display mt-4 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">1,000 TRADES.<br /><span className="text-[#ff2dbd]">ONE BLOCK?</span></h2>
            <p className="mt-7 max-w-lg text-sm leading-relaxed text-[#a8b2d0]">
              Test the meme against the live JASON bonding curve. This builds a local batch plan and measures packing time; it does not connect a wallet, send a transaction, or spend SUI.
            </p>
            <div className="mt-7 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-4 text-xs leading-relaxed text-[#d8daeb]" data-testid="status-batch-lab-disclosure">
              <strong className="text-[#ff6955]">Important:</strong> all commands target one shared bonding curve, so they are not truly independent parallel trades. Sui can batch them, but the curve state still creates contention and price impact.
            </div>
             <div className="mt-3 grid gap-3 sm:grid-cols-2">
               <div className="border border-[#67c7ff]/25 bg-[#67c7ff]/[.04] p-4" data-testid="status-batch-bundle">
                 <span className="mono text-[8px] text-[#67c7ff]">BUNDLE CLASSIFICATION</span>
                 <p className="mt-2 text-sm text-[#f7f8ff]">NOT PROVEN</p>
                 <p className="mt-2 text-[10px] leading-relaxed text-[#9eadaf]">This is a local packed plan, not evidence that live trades were bundled or executed.</p>
               </div>
               <div className="border border-[#ff2dbd]/25 bg-[#ff2dbd]/[.04] p-4" data-testid="status-batch-chain">
                 <span className="mono text-[8px] text-[#ff2dbd]">ON-CHAIN STATUS</span>
                 <p className="mt-2 text-sm text-[#f7f8ff]">NOT SENT</p>
                 <p className="mt-2 text-[10px] leading-relaxed text-[#9eadaf]">No wallet, signature, gas payment, or transaction digest is created by this experiment.</p>
               </div>
             </div>
          </div>

          <div className="border border-[#ff2dbd]/35 bg-[#0b1230] p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-start">
              <div>
                <span className="mono text-[9px] text-[#ddff3f]">LIVE TARGET / {snapshot?.symbol || 'JASON'}</span>
                <h3 className="mt-2 text-2xl text-[#f7f8ff]">{snapshot?.name || 'Jason bonding curve'}</h3>
              </div>
              <a href={`https://suipump.org/token/${jasonCurveId}`} target="_blank" rel="noreferrer" className="mono text-[9px] text-[#67c7ff] underline-offset-4 hover:underline" data-testid="link-batch-lab-token">Open token page <ArrowUpRight size={13} className="inline" /></a>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <label className="border border-white/10 bg-white/[.03] p-4">
                <span className="mono text-[9px] text-[#73878b]">Inner trades</span>
                <input value={tradeCount} onChange={(event) => setTradeCount(event.target.value)} type="number" min="1" max="1000" step="1" className="meme-input mt-3 w-full text-lg" aria-label="Number of inner trades" data-testid="input-batch-trade-count" />
              </label>
              <label className="border border-white/10 bg-white/[.03] p-4">
                <span className="mono text-[9px] text-[#73878b]">SUI per trade</span>
                <input value={suiPerTrade} onChange={(event) => setSuiPerTrade(event.target.value)} type="number" min="0.000001" step="0.001" className="meme-input mt-3 w-full text-lg" aria-label="SUI amount per trade" data-testid="input-batch-sui-per-trade" />
              </label>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 border-y border-white/10 py-5 sm:grid-cols-3">
              <div><span className="mono text-[8px] text-[#73878b]">Capital required</span><p className="mt-2 text-xl text-[#ddff3f]">{plannedTotal.toLocaleString('en-US', { maximumFractionDigits: 4 })} SUI</p></div>
              <div><span className="mono text-[8px] text-[#73878b]">Live reserve</span><p className="mt-2 text-xl text-[#f7f8ff]">{isLoading ? '…' : `${currentReserve.toFixed(2)} SUI`}</p></div>
              <div><span className="mono text-[8px] text-[#73878b]">Curve headroom</span><p className="mt-2 text-xl text-[#67c7ff]">{isLoading ? '…' : `${availableBeforeGraduation.toFixed(2)} SUI`}</p></div>
            </div>

            <button type="button" onClick={runPackingTest} className="lime-button mt-6 inline-flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-run-batch-test">
              Pack local batch test <Zap size={15} />
            </button>
            {testError && <p className="mt-3 text-xs text-[#ff6955]" role="alert" data-testid="status-batch-test-error">{testError}</p>}
            {snapshotError && <p className="mt-3 text-xs text-[#ff6955]" role="alert" data-testid="status-batch-snapshot-error">Live curve unavailable: {snapshotError}</p>}
            {packResult && (
              <div className="mt-5 grid gap-3 border border-[#ddff3f]/35 bg-[#ddff3f]/[.05] p-4 sm:grid-cols-3" data-testid="status-batch-test-result">
                <div><span className="mono text-[8px] text-[#ddff3f]">Commands packed</span><p className="mt-2 text-2xl text-[#f7f8ff]">{packResult.commandCount.toLocaleString()}</p></div>
                <div><span className="mono text-[8px] text-[#ddff3f]">Plan size</span><p className="mt-2 text-2xl text-[#f7f8ff]">{(packResult.payloadBytes / 1024).toFixed(1)} KB</p></div>
                <div><span className="mono text-[8px] text-[#ddff3f]">Local pack time</span><p className="mt-2 text-2xl text-[#f7f8ff]">{packResult.elapsedMs.toFixed(2)} ms</p></div>
                <p className="sm:col-span-3 text-xs leading-relaxed text-[#a8b2d0]">Result: one local PTB-shaped plan was created. This is not an on-chain dry run and excludes gas, slippage, and the bonding-curve buy quote.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function JasonsLabs() {
  const [activeLab, setActiveLab] = useState<keyof typeof labBriefs>('crime');
  const [digest, setDigest] = useState('');
  const [objectId, setObjectId] = useState(jasonCurveId);
  const [packageId, setPackageId] = useState('');
  const [traceAddress, setTraceAddress] = useState('');
  const [crimeScene, setCrimeScene] = useState<SuiTransactionResult | null>(null);
  const [autopsy, setAutopsy] = useState<{ object: SuiObjectResult; history: SuiTransactionQuery | null } | null>(null);
  const [packageModules, setPackageModules] = useState<GraphqlMoveModule[] | null>(null);
  const [packageMeta, setPackageMeta] = useState<{ address?: string; version?: number; digest?: string } | null>(null);
  const [addressReport, setAddressReport] = useState<SuiAddressReport | null>(null);
  const [savedCases, setSavedCases] = useState<SavedScamCase[]>([]);
  const [crew, setCrew] = useState<CrewSummary | null>(null);
  const [leaderboard, setLeaderboard] = useState<CrewSummary[]>([]);
  const [crewName, setCrewName] = useState('');
  const [crewJoinState, setCrewJoinState] = useState('');
  const [crewJoinBusy, setCrewJoinBusy] = useState(false);
  const [caseSaveState, setCaseSaveState] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const scamCasesApiUrl = `${import.meta.env.BASE_URL}api/scam-cases`;
  const crewApiUrl = `${import.meta.env.BASE_URL}api/crew`;

  useEffect(() => {
    const loadCrewData = async () => {
      const [profileResponse, leaderboardResponse] = await Promise.all([
        fetch(`${crewApiUrl}/me`, { credentials: 'same-origin', cache: 'no-store' }),
        fetch(`${crewApiUrl}/leaderboard`, { cache: 'no-store' }),
      ]);
      if (profileResponse.ok) {
        const profilePayload = await profileResponse.json() as { crew?: CrewSummary | null; cases?: SavedScamCase[] };
        setCrew(profilePayload.crew || null);
        setSavedCases(Array.isArray(profilePayload.cases) ? profilePayload.cases : []);
      }
      if (leaderboardResponse.ok) {
        const leaderboardPayload = await leaderboardResponse.json() as { crews?: CrewSummary[] };
        setLeaderboard(Array.isArray(leaderboardPayload.crews) ? leaderboardPayload.crews : []);
      }
    };
    void loadCrewData().catch(() => undefined);
  }, [crewApiUrl]);

  const joinCrew = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!crewName.trim()) {
      setCrewJoinState('Add a crew name first.');
      return;
    }
    setCrewJoinBusy(true);
    setCrewJoinState('');
    try {
      const response = await fetch(`${crewApiUrl}/join`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: crewName }),
      });
      const payload = await response.json().catch(() => ({})) as { crew?: CrewSummary; error?: string };
      if (!response.ok || !payload.crew) throw new Error(payload.error || 'Could not join the crew.');
      setCrew(payload.crew);
      setCrewName('');
      setCrewJoinState(`Crew joined. ${payload.crew.name} is now your saved identity.`);
      setLeaderboard((current) => [payload.crew!, ...current.filter((entry) => entry.id !== payload.crew!.id)].sort((left, right) => right.points - left.points));
      trackConversion('jasons_labs_crew_joined');
    } catch (joinError) {
      setCrewJoinState(joinError instanceof Error ? joinError.message : 'Could not join the crew.');
    } finally {
      setCrewJoinBusy(false);
    }
  };

  const saveFlaggedCase = async (report: SuiAddressReport) => {
    if (!report.signals.some((signal) => signal.status === 'REVIEW')) return false;
    if (!crew) {
      setCaseSaveState('Join a crew above before saving this trace as proof.');
      return false;
    }
    setCaseSaveState('Saving flagged case…');
    try {
      const response = await fetch(scamCasesApiUrl, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: report.address,
          targetAddress: report.target?.address,
          targetKind: report.target?.kind,
          targetType: report.target?.type,
          creatorAddress: report.target?.creator,
          creatorSource: report.target?.creatorSource,
          previousTransaction: report.target?.previousTransaction,
          signals: report.signals,
          balanceCount: report.balances.length,
          outgoingCount: report.outgoing.data?.length || 0,
          affectedCount: report.affected.data?.length || 0,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { caseFile?: SavedScamCase; error?: string };
      if (!response.ok || !payload.caseFile) throw new Error(payload.error || 'The case archive could not save this result.');
      setSavedCases((current) => [payload.caseFile!, ...current.filter((entry) => entry.id !== payload.caseFile!.id)]);
      const profileResponse = await fetch(`${crewApiUrl}/me`, { credentials: 'same-origin', cache: 'no-store' });
      if (profileResponse.ok) {
        const profilePayload = await profileResponse.json() as { crew?: CrewSummary | null; cases?: SavedScamCase[] };
        setCrew(profilePayload.crew || crew);
        setSavedCases(Array.isArray(profilePayload.cases) ? profilePayload.cases : [payload.caseFile]);
      }
      const leaderboardResponse = await fetch(`${crewApiUrl}/leaderboard`, { cache: 'no-store' });
      if (leaderboardResponse.ok) {
        const leaderboardPayload = await leaderboardResponse.json() as { crews?: CrewSummary[] };
        setLeaderboard(Array.isArray(leaderboardPayload.crews) ? leaderboardPayload.crews : []);
      }
      setCaseSaveState(`Saved case ${payload.caseFile.id}.`);
      return true;
    } catch (saveError) {
      setCaseSaveState(saveError instanceof Error ? saveError.message : 'The case archive is unavailable.');
      return false;
    }
  };

  const runCrimeScene = async (nextDigest = digest.trim()) => {
    if (!nextDigest) {
      setError('Paste a Sui transaction digest first.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const data = await callSuiGraphql<{ transaction?: GraphqlTransaction | null }>(`
        query JasonTransactionEvidence($digest: String!) {
          transaction(digest: $digest) {
            digest
            sender { address }
            expiration { epochId }
            gasInput {
              gasPrice
              gasBudget
              gasSponsor { address }
              gasPayment(first: 20) {
                nodes { address version digest }
              }
            }
            kind {
              __typename
              ... on ProgrammableTransaction {
                commands(first: 50) {
                  nodes {
                    __typename
                    ... on MoveCallCommand {
                      function {
                        name
                        fullyQualifiedName
                        visibility
                        isEntry
                        module { name fullyQualifiedName }
                        parameters { repr }
                        return { repr }
                      }
                    }
                    ... on PublishCommand { modules dependencies }
                    ... on UpgradeCommand { modules dependencies }
                    ... on MakeMoveVecCommand { type { repr } }
                  }
                }
              }
              ... on ProgrammableSystemTransaction {
                commands(first: 50) {
                  nodes {
                    __typename
                    ... on MoveCallCommand {
                      function {
                        name
                        fullyQualifiedName
                        visibility
                        isEntry
                        module { name fullyQualifiedName }
                        parameters { repr }
                        return { repr }
                      }
                    }
                    ... on PublishCommand { modules dependencies }
                    ... on UpgradeCommand { modules dependencies }
                    ... on MakeMoveVecCommand { type { repr } }
                  }
                }
              }
            }
            effects {
              checkpoint { sequenceNumber }
              version
              lamportVersion
              effectsDigest
              status
              executionError { message }
              timestamp
              gasEffects {
                gasSummary {
                  computationCost
                  storageCost
                  storageRebate
                  nonRefundableStorageFee
                }
              }
              dependencies(first: 50) { nodes { digest } }
              objectChanges(first: 50) {
                nodes {
                  address
                  idCreated
                  idDeleted
                  inputState {
                    version
                    digest
                    asMoveObject { contents { type { repr } } }
                  }
                  outputState {
                    version
                    digest
                    asMoveObject { contents { type { repr } } }
                  }
                }
              }
              events(first: 50) {
                nodes {
                  contents { type { repr } json }
                  sender { address }
                }
              }
              balanceChanges(first: 50) {
                nodes {
                  amount
                  coinType { repr }
                  owner { address }
                }
              }
            }
          }
        }
      `, { digest: nextDigest });
      const result = normalizeGraphqlTransaction(data.transaction || null);
      setDigest(nextDigest);
      setCrimeScene(result);
      setActiveLab('crime');
      setNotice('Transaction evidence loaded from Sui mainnet through GraphQL.');
      trackConversion('jasons_labs_crime_scene');
    } catch (graphqlError) {
      setCrimeScene(null);
      setError(graphqlError instanceof Error ? graphqlError.message : 'Could not read that transaction from Sui GraphQL.');
    } finally {
      setLoading(false);
    }
  };

  const loadLatestJasonTransaction = async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const data = await callSuiGraphql<GraphqlLatestTransactionQuery>(`
        query LatestJasonTransaction($object: SuiAddress!) {
          transactions(first: 1, filter: { affectedObject: $object }) {
            nodes { digest }
          }
        }
      `, { object: jasonCurveId });
      const latestDigest = data.transactions?.nodes?.[0]?.digest;
      if (!latestDigest) throw new Error('No recent JASON curve transaction was returned.');
      await runCrimeScene(latestDigest);
    } catch (graphqlError) {
      setError(graphqlError instanceof Error ? graphqlError.message : 'Could not find a recent JASON transaction through GraphQL.');
      setLoading(false);
    }
  };

  const runAutopsy = async () => {
    const nextObjectId = objectId.trim();
    if (!nextObjectId) {
      setError('Paste a Sui object ID first.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const data = await callSuiGraphql<GraphqlObjectQuery>(`
        query JasonObjectAutopsy($address: SuiAddress!) {
          object(address: $address) {
            address
            version
            digest
            owner {
              ... on AddressOwner { address { address } }
              ... on Shared { initialSharedVersion }
              ... on ConsensusAddressOwner { startVersion address { address } }
              ... on Immutable { _ }
            }
            previousTransaction { digest }
            asMoveObject {
              contents { type { repr } json }
            }
            objectVersionsBefore(first: 20) {
              nodes {
                version
                digest
                previousTransaction { digest }
                  owner {
                    ... on AddressOwner { address { address } }
                    ... on Shared { initialSharedVersion }
                    ... on ConsensusAddressOwner { startVersion address { address } }
                    ... on Immutable { _ }
                  }
                  asMoveObject {
                    contents { type { repr } json }
                  }
              }
            }
          }
        }
      `, { address: nextObjectId });
      const objectResult = normalizeGraphqlObject(data.object || null);
      const historyResult = normalizeGraphqlHistory(data.object?.objectVersionsBefore?.nodes);
      setAutopsy({ object: objectResult, history: historyResult });
      setActiveLab('autopsy');
      setNotice('Current object state and historical versions loaded from Sui GraphQL.');
      trackConversion('jasons_labs_object_autopsy');
    } catch (graphqlError) {
      setAutopsy(null);
      setError(graphqlError instanceof Error ? graphqlError.message : 'Could not read that object from Sui GraphQL.');
    } finally {
      setLoading(false);
    }
  };

  const inspectPackage = async () => {
    const nextPackageId = packageId.trim();
    if (!nextPackageId) {
      setError('Paste the published Move package ID to inspect it.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const data = await callSuiGraphql<GraphqlPackageQuery>(`
        query JasonMovePackage($address: SuiAddress!) {
          package(address: $address) {
            address
            version
            digest
            modules(first: 50) {
              nodes {
                name
                fullyQualifiedName
                disassembly
                fileFormatVersion
                friends(first: 50) {
                  nodes { name fullyQualifiedName }
                }
                functions(first: 100) {
                  nodes {
                    name
                    fullyQualifiedName
                    isEntry
                    visibility
                    parameters { repr }
                    return { repr }
                  }
                }
                structs(first: 100) {
                  nodes {
                    name
                    fullyQualifiedName
                    abilities
                    fields { name type { repr } }
                  }
                }
              }
            }
          }
        }
      `, { address: nextPackageId });
      const modules = data.package?.modules?.nodes || [];
      if (!modules.length) throw new Error('Sui GraphQL returned no modules for that package.');
      setPackageModules(modules);
      setPackageMeta(data.package ? { address: data.package.address, version: data.package.version, digest: data.package.digest } : null);
      setActiveLab('capability');
      setNotice('Published Move package inspected from Sui mainnet through GraphQL.');
      trackConversion('jasons_labs_capability_inspector');
    } catch (graphqlError) {
      setPackageModules(null);
      setPackageMeta(null);
      setError(graphqlError instanceof Error ? graphqlError.message : 'Could not inspect that Move package through Sui GraphQL.');
    } finally {
      setLoading(false);
    }
  };

  const runScamTrace = async () => {
    const parsedTraceInput = parseTraceInput(traceAddress);
    if (!parsedTraceInput) {
      setError('Paste a wallet, token type, contract object, package ID, or full Move type.');
      return;
    }
    const nextAddress = parsedTraceInput.address;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const data = await callSuiGraphql<GraphqlScamTraceQuery>(`
        query JasonScamTraceTarget($address: SuiAddress!) {
          address(address: $address) {
            balances(first: 50) {
              nodes { coinType { repr } totalBalance }
            }
            outgoing: transactions(first: 20, relation: SENT) {
              nodes {
                digest
                effects { checkpoint { sequenceNumber } timestamp }
              }
            }
            affected: transactions(first: 20, relation: AFFECTED) {
              nodes {
                digest
                effects { checkpoint { sequenceNumber } timestamp }
              }
            }
          }
          object(address: $address) {
            address
            owner {
              ... on AddressOwner { address { address } }
              ... on Shared { initialSharedVersion }
              ... on ConsensusAddressOwner { startVersion address { address } }
              ... on Immutable { _ }
            }
            previousTransaction { digest sender { address } }
            asMoveObject {
              contents { type { repr } json }
            }
            objectVersionsBefore(first: 1) {
              nodes {
                version
                previousTransaction { digest sender { address } }
              }
            }
          }
          package(address: $address) {
            address
            previousTransaction { digest sender { address } }
            packageVersionsBefore(first: 1) {
              nodes {
                version
                previousTransaction { digest sender { address } }
              }
            }
          }
        }
      `, { address: nextAddress });

      const objectTarget = data.object;
      const packageTarget = data.package;
      const target = objectTarget
        ? {
            address: objectTarget.address || nextAddress,
            kind: 'object' as const,
            type: objectTarget.asMoveObject?.contents?.type?.repr,
            creator: findCreatorAddress(objectTarget.asMoveObject?.contents?.json),
            creatorSource: undefined as string | undefined,
            previousTransaction: objectTarget.previousTransaction?.digest,
          }
        : packageTarget
          ? {
              address: packageTarget.address || nextAddress,
              kind: 'package' as const,
              type: parsedTraceInput.moveType || 'Published Move package',
              creator: undefined as string | undefined,
              creatorSource: undefined as string | undefined,
              previousTransaction: packageTarget.previousTransaction?.digest,
            }
          : undefined;
      if (target) {
        const firstRecordedVersion = objectTarget?.objectVersionsBefore?.nodes?.[0] || packageTarget?.packageVersionsBefore?.nodes?.[0];
        const creationSender = firstRecordedVersion?.previousTransaction?.sender?.address
          || objectTarget?.previousTransaction?.sender?.address
          || packageTarget?.previousTransaction?.sender?.address;
        if (!target.creator && creationSender) {
          target.creator = creationSender;
          target.creatorSource = firstRecordedVersion ? 'first recorded version sender' : 'latest transaction sender';
        } else if (target.creator) {
          target.creatorSource = 'object creator field';
        }
      }
      const walletAddress = target?.creator || nextAddress;
      const walletData = target?.creator && target.creator !== nextAddress
        ? await callSuiGraphql<GraphqlAddressQuery>(`
            query JasonCreatorWalletTrace($address: SuiAddress!) {
              address(address: $address) {
                balances(first: 50) {
                  nodes { coinType { repr } totalBalance }
                }
                outgoing: transactions(first: 20, relation: SENT) {
                  nodes { digest effects { checkpoint { sequenceNumber } timestamp } }
                }
                affected: transactions(first: 20, relation: AFFECTED) {
                  nodes { digest effects { checkpoint { sequenceNumber } timestamp } }
                }
              }
            }
          `, { address: walletAddress })
        : data;
      if (!walletData.address && !target) throw new Error('Sui GraphQL returned no public address, object, or package record.');
      const toTransactionQuery = (nodes: GraphqlAddressTransaction[] | undefined): SuiTransactionQuery => ({
        data: nodes?.map((entry) => ({
          digest: entry.digest,
          checkpoint: entry.effects?.checkpoint?.sequenceNumber === undefined ? undefined : String(entry.effects.checkpoint.sequenceNumber),
          timestampMs: entry.effects?.timestamp ? String(Date.parse(entry.effects.timestamp)) : undefined,
        })),
      });
      const balances = walletData.address?.balances?.nodes?.map((balance) => ({
        coinType: balance.coinType?.repr,
        totalBalance: balance.totalBalance,
      })) || [];
      const outgoing = toTransactionQuery(walletData.address?.outgoing?.nodes);
      const affected = toTransactionQuery(walletData.address?.affected?.nodes);
      const reportTarget = target
        ? { ...target, creator: target.creator || undefined }
        : undefined;
      const report: SuiAddressReport = {
        address: walletAddress,
        balances,
        outgoing,
        affected,
        target: reportTarget,
        signals: buildScamSignals(reportTarget, balances, outgoing, affected),
      };
      setAddressReport(report);
      setActiveLab('trace');
      const saved = await saveFlaggedCase(report);
      setNotice(target
        ? reportTarget?.creator
          ? `${parsedTraceInput.moveType ? 'Token/contract type' : `Contract ${target.kind}`} resolved. Creator wallet evidence loaded through Sui GraphQL.${saved ? ' Flagged case saved to the archive.' : ''}`
          : `${parsedTraceInput.moveType ? 'Token/contract type' : `Contract ${target.kind}`} loaded, but no creator wallet could be attributed from public GraphQL data.${saved ? ' Flagged case saved to the archive.' : ''}`
        : `Public wallet evidence loaded from Sui mainnet through GraphQL. Activity is grouped as SENT and AFFECTED by the API.${saved ? ' Flagged case saved to the archive.' : ''}`);
      trackConversion('jasons_labs_scam_trace');
    } catch (graphqlError) {
      setAddressReport(null);
      setError(graphqlError instanceof Error ? graphqlError.message : 'Could not read that public Sui address or Move type from GraphQL.');
    } finally {
      setLoading(false);
    }
  };

  const objectChanges = crimeScene?.objectChanges || [];
  const deadObjects = objectChanges.filter((change) => ['deleted', 'wrapped', 'wrapped_then_deleted', 'unwrapped_then_deleted'].includes(change.type || ''));
  const changeCounts = objectChanges.reduce<Record<string, number>>((counts, change) => {
    const key = change.type || 'unknown';
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
  const moduleNames = packageModules?.map((module) => module.name || module.fullyQualifiedName || 'unnamed module') || [];
  const packageModuleList = packageModules || [];
  const museumTypeCounts = deadObjects.reduce<Record<string, number>>((counts, change) => {
    const type = change.objectType || 'Type not returned';
    counts[type] = (counts[type] || 0) + 1;
    return counts;
  }, {});
  const returnedSignalText = [
    ...objectChanges.map((change) => `${change.objectType || ''} ${change.objectId || ''}`),
    ...(crimeScene?.commands || []).map((command) => `${command.kind || ''} ${command.moveCall?.fullyQualifiedName || ''}`),
  ].join(' ');
  const lockSignalHits = (returnedSignalText.match(/\b(lock|locked|vesting|cliff|linear|unlock)\b/gi) || []).length;
  const activeBrief = labBriefs[activeLab];
  return (
    <section id="jasons-labs" className="labs-desk labs-console-page scroll-mt-24 border-y border-white/10 py-16 sm:py-24" data-testid="section-jasons-labs">
      <div className="labs-background" style={{ backgroundImage: `url(${jasonLabsBackground})` }} aria-hidden="true" />
      <div className="section-wrap">
        <header className="labs-console-header" data-testid="panel-labs-console-header">
          <div className="labs-console-heading">
            <div className="labs-console-kicker"><span className="labs-console-signal" /> JASON / FIELD OPERATIONS / 06</div>
            <h1 className="labs-console-title">FORENSIC<br /><span>CONTROL.</span></h1>
            <p className="labs-console-lede">A read-only evidence desk for the Sui mainnet. Inspect execution, object history, consumed state, published modules, and public address signals without guessing past the chain response.</p>
          </div>
          <div className="labs-console-status" aria-label="Labs console status">
            <div className="labs-console-status-top"><span className="labs-console-status-dot" /> CONSOLE READY</div>
            <div className="labs-console-status-grid">
              <div><span>NETWORK</span><strong>SUI / MAINNET</strong></div>
              <div><span>SOURCE</span><strong>GRAPHQL</strong></div>
              <div><span>MODE</span><strong>READ ONLY</strong></div>
              <div><span>SIGNATURE</span><strong>NOT REQUIRED</strong></div>
            </div>
            <div className="labs-console-status-foot"><span>PUBLIC DATA ONLY</span><span className="labs-console-status-rule" /><span>NO WALLET CONNECT</span></div>
          </div>
          <div className="labs-console-rail" aria-hidden="true"><span>CASEWORK / LIVE SURFACE</span><span>OBJECTS · EFFECTS · PROVENANCE</span><span>JASON.SUI / LABS</span></div>
        </header>

        <div className="crew-ledger labs-crew-ledger mb-12 border border-[#ddff3f]/35 bg-[#0b1230]/95 p-5 sm:p-7" data-testid="panel-crew-ledger">
          <div className="flex flex-col justify-between gap-6 border-b border-white/10 pb-6 lg:flex-row lg:items-end">
            <div>
              <div className="flex items-center gap-3">
                <span className="status-dot h-2 w-2 rounded-full bg-[#ddff3f]" />
                <span className="mono text-[10px] text-[#ddff3f]">Crew ledger / best trackers</span>
              </div>
              <h2 className="display mt-3 text-5xl leading-[.82] text-[#f7f8ff] sm:text-7xl">CLAIM YOUR<br /><span className="text-[#ddff3f]">CREW NAME.</span></h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#a8b2d0]">Join once and keep your name, points, and trace proof attached to your crew. The leaderboard shows the score; your saved case files stay under your crew identity.</p>
            </div>
            <div className="max-w-sm border-l-2 border-[#67c7ff] bg-[#67c7ff]/[.05] p-4 text-[11px] leading-relaxed text-[#c7cbe1]">
              <strong className="text-[#67c7ff]">Score rules.</strong> Joining starts your crew at 100 points. Each new flagged trace saved as proof adds 250 points. Re-scanning the same target does not farm points.
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[.9fr_1.1fr]">
            <div>
              {crew ? (
                <div className="border border-[#ddff3f]/40 bg-[#ddff3f]/[.06] p-5" data-testid="panel-active-crew">
                  <span className="mono text-[9px] text-[#ddff3f]">YOUR CREW / SAVED FOREVER</span>
                  <p className="display mt-3 break-words text-4xl leading-none text-[#f7f8ff]">{crew.name}</p>
                  <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#ddff3f]/20 pt-4">
                    <div><span className="mono text-[8px] text-[#73878b]">Points</span><p className="mt-1 text-2xl text-[#ddff3f]">{crew.points.toLocaleString()}</p></div>
                    <div><span className="mono text-[8px] text-[#73878b]">Proof files</span><p className="mt-1 text-2xl text-[#67c7ff]">{crew.proofCount}</p></div>
                  </div>
                  <p className="mt-4 text-[11px] leading-relaxed text-[#9eadaf]">Only this crew session can add trace proof to this name. No wallet, seed phrase, or private key is needed.</p>
                  {crewJoinState && <p className="mt-3 text-xs text-[#ddff3f]" role="status" data-testid="status-crew-join">{crewJoinState}</p>}
                </div>
              ) : (
                <form onSubmit={joinCrew} className="border border-[#67c7ff]/35 bg-[#050817]/60 p-5" data-testid="form-join-crew">
                  <span className="mono text-[9px] text-[#67c7ff]">NEW CREW / CREATE IDENTITY</span>
                  <h3 className="mt-3 text-2xl text-[#f7f8ff]">What should the city call you?</h3>
                  <label className="mono mt-5 block text-[9px] text-[#73878b]" htmlFor="crew-name">Crew name</label>
                  <input id="crew-name" value={crewName} onChange={(event) => setCrewName(event.target.value)} className="meme-input mt-2" placeholder="e.g. Neon Drivers" maxLength={24} autoComplete="nickname" data-testid="input-crew-name" />
                  <button type="submit" disabled={crewJoinBusy} className="lime-button mt-4 inline-flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-join-crew">
                    <Users size={14} /> {crewJoinBusy ? 'Saving crew' : 'Join the crew'}
                  </button>
                  {crewJoinState && <p className="mt-3 text-xs leading-relaxed text-[#ffb6a8]" role="alert" data-testid="status-crew-join">{crewJoinState}</p>}
                  <p className="mt-4 text-[10px] leading-relaxed text-[#73878b]">Use a public nickname only. Crew names are permanent in the leaderboard and cannot be used to identify a real person.</p>
                </form>
              )}
            </div>

            <div className="border border-white/10 bg-[#050817]/55 p-5" data-testid="panel-crew-leaderboard">
              <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div><span className="mono text-[9px] text-[#ff2dbd]">LIVE RANKINGS / POINTS</span><h3 className="mt-2 text-2xl text-[#f7f8ff]">Best trackers</h3></div>
                <Trophy className="text-[#ddff3f]" size={21} />
              </div>
              {leaderboard.length ? (
                <div className="mt-2 divide-y divide-white/10">
                  {leaderboard.slice(0, 5).map((entry, index) => (
                    <div key={entry.id} className={`flex items-center gap-3 py-3 ${entry.id === crew?.id ? 'text-[#ddff3f]' : ''}`} data-testid={`row-crew-${entry.id}`}>
                      <span className="display w-8 text-2xl text-[#73878b]">{String(index + 1).padStart(2, '0')}</span>
                      <div className="min-w-0 flex-1"><p className="truncate text-sm text-[#f7f8ff]">{entry.name} {entry.id === crew?.id && <span className="mono text-[8px] text-[#ddff3f]">/ YOU</span>}</p><p className="mt-1 text-[10px] text-[#73878b]">{entry.proofCount} proof file{entry.proofCount === 1 ? '' : 's'}</p></div>
                      <span className="text-right"><strong className="block text-sm text-[#ddff3f]">{entry.points.toLocaleString()}</strong><span className="mono text-[8px] text-[#73878b]">PTS</span></span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="labs-empty mt-4"><span className="labs-empty-label">No crews on the board</span><p className="labs-empty-copy">Be the first tracker to claim a name and start the score.</p></div>
              )}
            </div>
          </div>
        </div>
        <div className="labs-intro-grid grid gap-10 lg:grid-cols-[.78fr_1.22fr] lg:items-start lg:gap-20">
          <div className="labs-intro">
            <div className="flex items-center gap-3">
              <span className="status-dot h-2 w-2 rounded-full bg-[#ddff3f]" />
               <p className="mono text-[10px] text-[#ddff3f]">JASON'S LABS / SUI GRAPHQL READS</p>
            </div>
            <h2 className="display mt-4 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">THE CHAIN<br /><span className="text-[#ddff3f]">LEAVES</span><br />CLUES.</h2>
            <p className="mt-7 max-w-lg text-sm leading-relaxed text-[#a8b2d0]">
              Paste a real Sui digest or object ID. The lab reads mainnet evidence and turns Move execution into something you can actually see.
            </p>
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                ['01', 'Crime scene', 'Transaction effects'],
                ['02', 'Autopsy', 'Object history'],
                ['03', 'Museum', 'Consumed objects'],
                 ['04', 'Capability', 'Published Move'],
                 ['05', 'Trace', 'Public evidence'],
                  ['06', 'Token signals', 'Risk boundaries'],
              ].map(([number, title, copy]) => (
                <div key={number} className="border border-white/10 bg-white/[.03] p-4">
                  <span className="mono text-[8px] text-[#67c7ff]">{number}</span>
                  <p className="mt-3 text-sm text-[#f7f8ff]">{title}</p>
                  <p className="mt-1 text-[10px] text-[#73878b]">{copy}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="labs-shell">
            <div className="labs-tabs" role="tablist" aria-label="JASON Labs">
              {([
                ['crime', 'Move Crime Scene'],
                ['autopsy', 'Object Autopsy'],
                ['museum', 'Resurrection Museum'],
                ['capability', 'Capability Exchange'],
                ['trace', 'Scam Trace'],
                ['signals', 'Token Signals'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activeLab === key}
                  onClick={() => { setActiveLab(key); setError(''); setNotice(''); }}
                  className={`labs-tab ${activeLab === key ? 'labs-tab-active' : ''}`}
                  data-testid={`tab-labs-${key}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="labs-panel">
            <div className="labs-section-brief" data-testid="panel-labs-section-brief">
                <div>
                  <span className="mono text-[8px] text-[#ddff3f]">OPERATOR BRIEF / {activeBrief.index} / {activeBrief.title}</span>
                  <p className="mt-2 text-xs leading-relaxed text-[#d8daeb]">{activeBrief.reads}</p>
                </div>
                <div className="labs-section-brief-grid">
                  <div><span>RETURNS</span><strong>{activeBrief.returns}</strong></div>
                  <div><span>BOUNDARY</span><strong>{activeBrief.boundary}</strong></div>
                </div>
            </div>
            {loading && (
              <div className="labs-loading" role="status" aria-live="polite" data-testid="status-labs-loading">
                <span className="labs-loading-line" /><span className="labs-loading-line" /><span className="labs-loading-line" />
                <span className="mono text-[8px] text-[#67c7ff]">QUERYING SUI GRAPHQL / READ-ONLY EVIDENCE</span>
              </div>
            )}

            {activeLab === 'crime' && (
              <div className="lab-active-panel mt-6">
                <span className="mono text-[9px] text-[#ddff3f]">01 / TRANSACTION FORENSICS</span>
                <h3 className="mt-2 text-2xl text-[#f7f8ff]">Every Sui transaction leaves evidence.</h3>
                <div className="labs-form-row mt-5 flex flex-col gap-3 sm:flex-row">
                  <input value={digest} onChange={(event) => setDigest(event.target.value)} className="meme-input min-w-0 flex-1 text-xs" placeholder="Paste a transaction digest" aria-label="Sui transaction digest" data-testid="input-labs-digest" />
                  <button type="button" onClick={() => runCrimeScene()} disabled={loading} className="labs-action lime-button inline-flex items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em] disabled:cursor-wait disabled:opacity-60" data-testid="button-labs-crime-scene">
                    {loading ? 'Reading…' : 'Dissect transaction'} <Zap size={14} />
                  </button>
                </div>
                <button type="button" onClick={loadLatestJasonTransaction} disabled={loading} className="mt-3 text-left text-[10px] uppercase tracking-[.1em] text-[#67c7ff] hover:text-[#ddff3f] disabled:opacity-60" data-testid="button-labs-latest-jason">
                  Use latest transaction touching the JASON curve <ArrowUpRight size={13} className="inline" />
                </button>
                {crimeScene && (
                  <div className="mt-6 border border-[#67c7ff]/35 bg-[#67c7ff]/[.04] p-4" data-testid="panel-labs-crime-result">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div><span className="mono text-[8px] text-[#67c7ff]">DIGEST / VERIFIED EVIDENCE</span><p className="mt-2 break-all text-sm text-[#f7f8ff]">{crimeScene.digest || digest}</p></div>
                      {crimeScene.digest && <a href={`${suiVisionTxUrl}${crimeScene.digest}`} target="_blank" rel="noreferrer" className="mono shrink-0 text-[9px] text-[#ddff3f] hover:underline">Open explorer <ArrowUpRight size={12} className="inline" /></a>}
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {[
                        ['Status', crimeScene.effects?.status?.status || 'unknown'],
                        ['Checkpoint', crimeScene.checkpoint || '—'],
                        ['Objects touched', String(objectChanges.length)],
                        ['Events', String(crimeScene.events?.length || 0)],
                      ].map(([label, value]) => <div key={label} className="border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">{label}</span><p className="mt-2 break-all text-sm text-[#f7f8ff]">{value}</p></div>)}
                    </div>
                     <div className="mt-5 grid gap-3 sm:grid-cols-2">
                       <div className="border border-white/10 bg-white/[.03] p-4">
                         <span className="mono text-[8px] text-[#ddff3f]">TRANSACTION CONTEXT</span>
                         <div className="lab-data-list mt-3">
                           {[
                             ['Sender', crimeScene.sender || 'Not returned'],
                             ['Kind', crimeScene.kind || 'Not returned'],
                             ['Chain time', formatChainTime(crimeScene.timestampMs)],
                             ['Epoch / checkpoint', `${crimeScene.expirationEpoch || '—'} / ${crimeScene.checkpoint || '—'}`],
                             ['Effects version', `${crimeScene.version || '—'} · Lamport ${crimeScene.lamportVersion || '—'}`],
                             ['Effects digest', crimeScene.effectsDigest || 'Not returned'],
                           ].map(([label, value]) => <div key={label} className="lab-data-row"><span className="lab-data-row-label">{label}</span><span className="lab-data-row-value">{value}</span></div>)}
                         </div>
                       </div>
                       <div className="border border-white/10 bg-white/[.03] p-4">
                         <span className="mono text-[8px] text-[#67c7ff]">GAS / EXECUTION COST</span>
                         <div className="lab-data-list mt-3">
                           {[
                             ['Gas price', formatGasValue(crimeScene.gasInput?.price)],
                             ['Gas budget', formatGasValue(crimeScene.gasInput?.budget)],
                             ['Computation', formatGasValue(crimeScene.gasSummary?.computationCost)],
                             ['Storage cost', formatGasValue(crimeScene.gasSummary?.storageCost)],
                             ['Storage rebate', formatGasValue(crimeScene.gasSummary?.storageRebate)],
                             ['Non-refundable', formatGasValue(crimeScene.gasSummary?.nonRefundableStorageFee)],
                           ].map(([label, value]) => <div key={label} className="lab-data-row"><span className="lab-data-row-label">{label}</span><span className="lab-data-row-value">{value}</span></div>)}
                         </div>
                         <p className="mt-3 text-[10px] leading-relaxed text-[#73878b]">Sponsor: {crimeScene.gasInput?.sponsor || 'Sender / not separately returned'}</p>
                       </div>
                     </div>
                     <div className="mt-5 grid gap-3 sm:grid-cols-2">
                       <div className="border border-white/10 bg-white/[.03] p-4">
                         <span className="mono text-[8px] text-[#67c7ff]">GAS PAYMENT OBJECTS</span>
                         {crimeScene.gasInput?.payment?.length ? <div className="mt-3 space-y-2">{crimeScene.gasInput.payment.map((payment, index) => <a key={`${payment.objectId}-${index}`} href={`${suiVisionObjectUrl}${payment.objectId}`} target="_blank" rel="noreferrer" className="block border-t border-white/10 pt-3 text-[10px] hover:text-[#ddff3f]"><span className="break-all text-[#d8daeb]">{payment.objectId || 'Object ID not returned'}</span><span className="mt-1 block text-[#73878b]">Version {payment.version || '—'} · {payment.digest || 'digest not returned'} ↗</span></a>)}</div> : <p className="mt-3 text-xs text-[#73878b]">No gas payment objects returned.</p>}
                       </div>
                       <div className="border border-white/10 bg-white/[.03] p-4">
                         <span className="mono text-[8px] text-[#67c7ff]">DEPENDENCIES / {crimeScene.dependencies?.length || 0}</span>
                         {crimeScene.dependencies?.length ? <div className="mt-3 space-y-2">{crimeScene.dependencies.slice(0, 12).map((dependency) => <a key={dependency} href={`${suiVisionTxUrl}${dependency}`} target="_blank" rel="noreferrer" className="block border-t border-white/10 pt-3 break-all text-[10px] text-[#d8daeb] hover:text-[#ddff3f]">{dependency} ↗</a>)}</div> : <p className="mt-3 text-xs text-[#73878b]">No dependency digests returned.</p>}
                       </div>
                     </div>
                     <div className="mt-5 border border-[#ddff3f]/20 bg-[#ddff3f]/[.03] p-4">
                       <div className="flex items-center justify-between gap-3"><span className="mono text-[8px] text-[#ddff3f]">PROGRAMMABLE COMMANDS / {crimeScene.commands?.length || 0}</span><span className="mono text-[8px] text-[#73878b]">GRAPHQL NORMALIZED</span></div>
                       {crimeScene.commands?.length ? <div className="mt-3 space-y-3">{crimeScene.commands.map((command, index) => <div key={`${command.kind}-${index}`} className="border-t border-white/10 pt-3"><div className="flex flex-wrap items-center justify-between gap-3"><span className="mono text-[8px] text-[#ff2dbd]">{String(index + 1).padStart(2, '0')} / {command.kind || 'Command'}</span><span className="text-[10px] text-[#73878b]">{command.moveCall?.isEntry ? 'entry' : command.moveCall?.visibility?.toLowerCase() || ''}</span></div>{command.moveCall ? <><p className="mt-2 break-all text-xs text-[#f7f8ff]">{command.moveCall.fullyQualifiedName || command.moveCall.name || 'Move function not returned'}</p><p className="mt-1 break-all text-[10px] text-[#a8b2d0]">Parameters: {formatList(command.moveCall.parameters)} · Returns: {formatList(command.moveCall.returns)}</p></> : <p className="mt-2 text-[10px] text-[#a8b2d0]">{command.modules !== undefined ? `${command.modules} module bytecode item(s), ${command.dependencies || 0} dependency item(s)` : command.type ? `Move vector type: ${command.type}` : 'No additional command detail returned.'}</p>}</div>)}</div> : <p className="mt-3 text-xs text-[#73878b]">This transaction did not return programmable command details.</p>}
                     </div>
                    <div className="mt-4 space-y-2">
                      {objectChanges.length ? objectChanges.map((change, index) => (
                        <div key={`${change.objectId}-${index}`} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs">
                          <span className="mono text-[8px] text-[#ff2dbd]">{change.type || 'changed'}</span>
                           <span className="max-w-[70%] break-all text-right text-[#d8daeb]">{change.objectId || change.objectType || 'object not returned'}{change.version ? ` · V${change.version}` : ''}</span>
                        </div>
                      )) : <p className="text-xs text-[#73878b]">This response did not include object changes.</p>}
                    </div>
                     <div className="mt-5 grid gap-3 sm:grid-cols-2">
                       <div className="border border-white/10 bg-white/[.03] p-4">
                         <span className="mono text-[8px] text-[#67c7ff]">EVENT STREAM / {crimeScene.events?.length || 0}</span>
                         {crimeScene.events?.length ? <div className="mt-3 space-y-2">{crimeScene.events.slice(0, 12).map((event, index) => <div key={`${event.type}-${index}`} className="border-t border-white/10 pt-3"><p className="break-all text-[10px] text-[#d8daeb]">{event.type || 'Event type not returned'}</p><p className="mt-1 break-all text-[9px] text-[#73878b]">Sender: {event.sender || 'Not returned'}</p>{event.parsedJson !== undefined && <pre className="labs-code mt-2 max-h-24 overflow-auto whitespace-pre-wrap break-words text-[9px] text-[#73878b]">{formatEvidenceJson(event.parsedJson, 260)}</pre>}</div>)}</div> : <p className="mt-3 text-xs text-[#73878b]">No events returned.</p>}
                       </div>
                       <div className="border border-white/10 bg-white/[.03] p-4">
                         <span className="mono text-[8px] text-[#67c7ff]">BALANCE DELTAS / {crimeScene.balanceChanges?.length || 0}</span>
                         {crimeScene.balanceChanges?.length ? <div className="mt-3 space-y-2">{crimeScene.balanceChanges.slice(0, 12).map((change, index) => <div key={`${change.coinType}-${index}`} className="border-t border-white/10 pt-3"><p className="break-all text-[10px] text-[#d8daeb]">{change.coinType || 'Coin type not returned'}</p><p className="mt-1 text-xs text-[#f7f8ff]">{change.amount || '0'} · {formatOwner(change.owner)}</p></div>)}</div> : <p className="mt-3 text-xs text-[#73878b]">No balance changes returned.</p>}
                       </div>
                     </div>
                  </div>
                )}
                {!crimeScene && !loading && <div className="labs-empty"><span className="labs-empty-label">Awaiting a digest</span><p className="labs-empty-copy">No transaction has been loaded. Paste a real Sui digest or use the latest JASON curve transaction shortcut.</p></div>}
              </div>
            )}

            {activeLab === 'autopsy' && (
              <div className="lab-active-panel mt-6">
                <span className="mono text-[9px] text-[#ddff3f]">02 / OBJECT FORENSICS</span>
                <h3 className="mt-2 text-2xl text-[#f7f8ff]">Read an object’s current state and chain trail.</h3>
                <div className="labs-form-row mt-5 flex flex-col gap-3 sm:flex-row">
                  <input value={objectId} onChange={(event) => setObjectId(event.target.value)} className="meme-input min-w-0 flex-1 text-xs" placeholder="0x... object ID" aria-label="Sui object ID" data-testid="input-labs-object-id" />
                  <button type="button" onClick={runAutopsy} disabled={loading} className="labs-action lime-button inline-flex items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em] disabled:opacity-60" data-testid="button-labs-autopsy">
                    {loading ? 'Reading…' : 'Run autopsy'} <Radio size={14} />
                  </button>
                </div>
                {autopsy?.object.data && (
                  <div className="mt-6 border border-[#67c7ff]/35 bg-[#67c7ff]/[.04] p-4" data-testid="panel-labs-autopsy-result">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div><span className="mono text-[8px] text-[#67c7ff]">CURRENT OBJECT / VERSION {autopsy.object.data.version || '—'}</span><p className="mt-2 break-all text-sm text-[#f7f8ff]">{autopsy.object.data.objectId}</p></div>
                      {autopsy.object.data.objectId && <a href={`${suiVisionObjectUrl}${autopsy.object.data.objectId}`} target="_blank" rel="noreferrer" className="mono shrink-0 text-[9px] text-[#ddff3f] hover:underline">Open explorer <ArrowUpRight size={12} className="inline" /></a>}
                    </div>
                    <div className="mt-4 space-y-3 text-xs">
                      <div className="border-t border-white/10 pt-3"><span className="mono text-[8px] text-[#73878b]">TYPE</span><p className="mt-1 break-all text-[#d8daeb]">{autopsy.object.data.type || autopsy.object.data.content?.type || 'Type not returned'}</p></div>
                      <div className="border-t border-white/10 pt-3"><span className="mono text-[8px] text-[#73878b]">OWNER</span><p className="mt-1 break-all text-[#d8daeb]">{formatOwner(autopsy.object.data.owner)}</p></div>
                      <div className="border-t border-white/10 pt-3"><span className="mono text-[8px] text-[#73878b]">PREVIOUS TRANSACTION</span><p className="mt-1 break-all text-[#d8daeb]">{autopsy.object.data.previousTransaction || 'Not returned'}</p></div>
                    </div>
                     <div className="mt-5 border border-white/10 bg-white/[.03] p-4">
                       <span className="mono text-[8px] text-[#67c7ff]">CURRENT CONTENT / GRAPHQL JSON</span>
                       <pre className="labs-code mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words text-[10px] leading-relaxed text-[#d8daeb]">{formatEvidenceJson(autopsy.object.data.content?.fields)}</pre>
                     </div>
                    <div className="mt-5 border-t border-white/10 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-3"><span className="mono text-[8px] text-[#ddff3f]">HISTORY / LAST 20 VERSIONS</span><span className="mono text-[8px] text-[#73878b]">{autopsy.history?.data?.length || 0} prior state{autopsy.history?.data?.length === 1 ? '' : 's'}</span></div>
                        {autopsy.history?.data?.length ? <div className="mt-3 space-y-3">{autopsy.history.data.map((entry, index) => <div key={`${entry.digest}-${index}`} className="border-t border-white/10 pt-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><span className="mono text-[8px] text-[#ff2dbd]">V{entry.version || '—'} / PRIOR STATE</span><p className="mt-2 break-all text-[10px] text-[#d8daeb]">{entry.objectType || 'Object type not returned'}</p></div><span className="text-right text-[9px] text-[#73878b]">{entry.owner || 'Owner not returned'}</span></div><div className="mt-2 flex flex-wrap items-center justify-between gap-3"><a href={entry.digest ? `${suiVisionTxUrl}${entry.digest}` : '#'} target="_blank" rel="noreferrer" className="break-all text-[10px] text-[#67c7ff] hover:text-[#ddff3f]">{entry.digest || 'Transaction not returned'}{entry.digest ? ' ↗' : ''}</a><span className="mono text-[8px] text-[#73878b]">state snapshot</span></div><pre className="labs-code mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words text-[9px] leading-relaxed text-[#73878b]">{formatEvidenceJson(entry.content, 360)}</pre></div>)}</div> : <p className="mt-3 text-xs text-[#73878b]">No historical versions returned by Sui GraphQL.</p>}
                    </div>
                  </div>
                )}
                {!autopsy && !loading && <div className="labs-empty"><span className="labs-empty-label">Object table is clear</span><p className="labs-empty-copy">The current object ID is prefilled for a fast start, but no object state has been queried in this session.</p></div>}
              </div>
            )}

            {activeLab === 'museum' && (
              <div className="lab-active-panel mt-6">
                <span className="mono text-[9px] text-[#ddff3f]">03 / OBJECT ARCHAEOLOGY</span>
                <h3 className="mt-2 text-2xl text-[#f7f8ff]">Nothing disappears. It changes form.</h3>
                <p className="mt-4 text-xs leading-relaxed text-[#a8b2d0]">Load a transaction in Move Crime Scene first. The museum extracts objects the chain marked deleted, wrapped, or consumed and reconstructs their last known evidence.</p>
                {deadObjects.length ? (
                   <div className="mt-5" data-testid="panel-labs-museum-result">
                     <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                       {[
                         ['Exhibits', String(deadObjects.length)],
                         ['Terminal changes', String(deadObjects.filter((change) => change.type === 'deleted' || change.type === 'unwrapped_then_deleted').length)],
                         ['Wrapped', String(deadObjects.filter((change) => change.type === 'wrapped').length)],
                          ['Source checkpoint', crimeScene?.checkpoint || '—'],
                       ].map(([label, value]) => <div key={label} className="border border-[#ff2dbd]/25 bg-[#ff2dbd]/[.04] p-3"><span className="mono text-[8px] text-[#73878b]">{label}</span><p className="mt-2 text-sm text-[#f7f8ff]">{value}</p></div>)}
                     </div>
                     <div className="mt-3 border border-[#ff2dbd]/25 bg-[#ff2dbd]/[.04] p-4">
                       <span className="mono text-[8px] text-[#ff6955]">EVIDENCE SUMMARY / DERIVED FROM OBJECT CHANGES</span>
                       <p className="mt-3 text-sm leading-relaxed text-[#d8daeb]">This transaction returned {deadObjects.length} terminal or wrapped object change{deadObjects.length === 1 ? '' : 's'}. The chain response records the last known object version and type; it does not prove why the object changed or who controlled it.</p>
                       <div className="mt-3 flex flex-wrap gap-2">{Object.entries(museumTypeCounts).slice(0, 8).map(([type, count]) => <span key={type} className="border border-white/10 px-2 py-1 text-[9px] text-[#a8b2d0]">{count} × {type}</span>)}</div>
                        <p className="mt-3 text-[10px] text-[#73878b]">Source digest: <a href={`${suiVisionTxUrl}${crimeScene?.digest || ''}`} target="_blank" rel="noreferrer" className="break-all text-[#67c7ff] hover:text-[#ddff3f]">{crimeScene?.digest || 'Digest not returned'} ↗</a></p>
                     </div>
                     <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {deadObjects.map((change, index) => (
                      <div key={`${change.objectId}-${index}`} className="border border-[#ff2dbd]/35 bg-[#ff2dbd]/[.05] p-4">
                        <div className="flex items-start justify-between gap-3"><span className="mono text-[8px] text-[#ff2dbd]">{change.type || 'consumed'}</span><span className="mono text-[8px] text-[#73878b]">EXHIBIT {String(index + 1).padStart(2, '0')}</span></div>
                         {change.objectId ? <a href={`${suiVisionObjectUrl}${change.objectId}`} target="_blank" rel="noreferrer" className="mt-4 block break-all text-sm text-[#f7f8ff] hover:text-[#ddff3f]">{change.objectId} ↗</a> : <p className="mt-4 break-all text-sm text-[#f7f8ff]">Object ID unavailable</p>}
                        <p className="mt-2 break-all text-[10px] leading-relaxed text-[#a8b2d0]">{change.objectType || 'Historical object type was not returned by this transaction response.'}</p>
                         <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3"><div><span className="mono text-[8px] text-[#73878b]">LAST KNOWN VERSION</span><p className="mt-1 text-xs text-[#d8daeb]">{change.version || '—'}</p></div><div><span className="mono text-[8px] text-[#73878b]">STATE DIGEST</span><p className="mt-1 break-all text-[10px] text-[#d8daeb]">{change.digest || 'Not returned'}</p></div></div>
                      </div>
                    ))}
                     </div>
                  </div>
                ) : (
                  <div className="labs-empty mt-5">
                    <span className="labs-empty-label">{crimeScene ? 'No exhibits returned' : 'Museum doors are closed'}</span>
                    <p className="labs-empty-copy">{crimeScene ? 'This transaction has no deleted or wrapped objects in the returned object-change set. Try another digest.' : 'No transaction loaded yet. Open Move Crime Scene and load a real digest to populate the museum.'}</p>
                  </div>
                )}
                {crimeScene && <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries(changeCounts).map(([type, count]) => <div key={type} className="border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">{type}</span><p className="mt-2 text-2xl text-[#f7f8ff]">{count}</p></div>)}</div>}
              </div>
            )}

            {activeLab === 'trace' && (
              <div className="lab-active-panel mt-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="mono text-[9px] text-[#ff6955]">05 / CASE FILE 001 / PUBLIC EVIDENCE</span>
                    <h3 className="mt-2 text-2xl text-[#f7f8ff]">Trace the address. Read the evidence.</h3>
                  </div>
                  <ShieldAlert className="text-[#ff6955]" size={22} />
                </div>
                  <p className="mt-4 text-xs leading-relaxed text-[#a8b2d0]">Paste a public wallet, token type, contract object, package ID, or full Move type. GraphQL shows transaction details, object provenance, balances, and review signals without making claims about a person.</p>
                <div className="labs-form-row mt-5 flex flex-col gap-3 sm:flex-row">
                    <input value={traceAddress} onChange={(event) => setTraceAddress(event.target.value)} className="meme-input min-w-0 flex-1 text-xs" placeholder="0x... wallet, token type, contract, or package" aria-label="Public Sui wallet, token type, contract, or package address" data-testid="input-labs-trace-address" />
                  <button type="button" onClick={runScamTrace} disabled={loading} className="labs-action inline-flex items-center justify-center gap-2 border border-[#ff6955] bg-[#ff6955] px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em] text-[#050817] transition-transform hover:-translate-y-1 disabled:opacity-60" data-testid="button-labs-scam-trace">
                    {loading ? 'Tracing…' : 'Open case file'} <Radio size={14} />
                  </button>
                </div>
                 <p className="mt-3 text-[10px] leading-relaxed text-[#73878b]">Read-only mainnet check: no wallet connection, signature, or transfer is requested.</p>
                {addressReport && (
                  <div className="mt-6 border border-[#ff6955]/50 bg-[#120e24] p-4" data-testid="panel-labs-trace-result">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ff6955]/20 pb-4">
                       <div>
                         <span className="mono text-[8px] text-[#ff6955]">{addressReport.target ? `${addressReport.target.kind.toUpperCase()} / CREATOR TRACE` : 'SUBJECT / PUBLIC ADDRESS ONLY'}</span>
                         <p className="mt-2 break-all text-sm text-[#f7f8ff]">{addressReport.address}</p>
                          {addressReport.target && <p className="mt-2 break-all text-[10px] leading-relaxed text-[#a8b2d0]">Target: {addressReport.target.address}{addressReport.target.type ? ` · Type: ${addressReport.target.type}` : ''} · {addressReport.target.creator ? `creator from ${addressReport.target.creatorSource}` : 'creator wallet not attributed'}</p>}
                       </div>
                       <div className="flex flex-wrap gap-3">
                         {addressReport.target && <a href={`${suiVisionObjectUrl}${addressReport.target.address}`} target="_blank" rel="noreferrer" className="mono shrink-0 text-[9px] text-[#67c7ff] hover:underline">Open target explorer <ArrowUpRight size={12} className="inline" /></a>}
                         {(!addressReport.target || addressReport.target.creator) && <a href={`https://suivision.xyz/account/${addressReport.address}`} target="_blank" rel="noreferrer" className="mono shrink-0 text-[9px] text-[#ddff3f] hover:underline">Open wallet explorer <ArrowUpRight size={12} className="inline" /></a>}
                       </div>
                    </div>
                     <div className="mt-4 border border-[#ff6955]/25 bg-[#ff6955]/[.05] p-4" data-testid="panel-labs-scam-signals">
                       <div className="flex items-center justify-between gap-3">
                         <span className="mono text-[8px] text-[#ff6955]">AUTOMATIC REVIEW SIGNALS / NOT A VERDICT</span>
                         <ShieldAlert size={14} className="text-[#ff6955]" />
                       </div>
                       <div className="mt-3 space-y-3">
                         {addressReport.signals.map((signal, index) => (
                           <div key={`${signal.label}-${index}`} className="border-t border-white/10 pt-3">
                             <div className="flex flex-wrap items-center justify-between gap-3">
                               <span className="text-xs text-[#d8daeb]">{signal.label}</span>
                               <span className={`mono text-[8px] ${signal.status === 'REVIEW' ? 'text-[#ff6955]' : signal.status === 'OBSERVED' ? 'text-[#67c7ff]' : 'text-[#ddff3f]'}`}>{signal.status}</span>
                             </div>
                             <p className="mt-1 text-[10px] leading-relaxed text-[#9eadaf]">{signal.detail}</p>
                           </div>
                         ))}
                       </div>
                     </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {[
                        ['Assets', String(addressReport.balances.length)],
                        ['Outgoing sampled', String(addressReport.outgoing.data?.length || 0)],
                         ['Affected sampled', String(addressReport.affected.data?.length || 0)],
                        ['Identity', 'Unknown'],
                      ].map(([label, value]) => <div key={label} className="border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">{label}</span><p className="mt-2 text-sm text-[#f7f8ff]">{value}</p></div>)}
                    </div>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <div className="border border-[#ff6955]/25 bg-[#ff6955]/[.05] p-4">
                        <span className="mono text-[8px] text-[#ff6955]">RED-FLAG SIGNALS / NOT A VERDICT</span>
                        <div className="mt-3 space-y-3 text-xs">
                          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3"><span className="text-[#d8daeb]">Public wallet has outgoing activity</span><span className="mono text-[8px] text-[#ff6955]">{addressReport.outgoing.data?.length ? 'OBSERVED' : 'NONE SAMPLE'}</span></div>
                           <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3"><span className="text-[#d8daeb]">Public wallet has affected activity</span><span className="mono text-[8px] text-[#67c7ff]">{addressReport.affected.data?.length ? 'OBSERVED' : 'NONE SAMPLE'}</span></div>
                          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3"><span className="text-[#d8daeb]">Human identity proven</span><span className="mono text-[8px] text-[#ddff3f]">NO</span></div>
                        </div>
                      </div>
                      <div className="border border-white/10 bg-white/[.03] p-4">
                        <span className="mono text-[8px] text-[#67c7ff]">BALANCE SNAPSHOT / MAINNET</span>
                        {addressReport.balances.length ? <div className="mt-3 space-y-3">{addressReport.balances.slice(0, 6).map((balance) => <div key={balance.coinType} className="border-t border-white/10 pt-3"><p className="break-all text-[10px] text-[#d8daeb]">{balance.coinType || 'Unknown coin'}</p><p className="mt-1 text-sm text-[#f7f8ff]">{balance.totalBalance || '0'}</p></div>)}</div> : <p className="mt-3 text-xs text-[#73878b]">No balances returned.</p>}
                      </div>
                    </div>
                    <div className="mt-5 border-t border-white/10 pt-4">
                      <span className="mono text-[8px] text-[#ddff3f]">RECENT OUTGOING DIGESTS</span>
                      {addressReport.outgoing.data?.length ? <div className="mt-3 space-y-2">{addressReport.outgoing.data.slice(0, 8).map((entry, index) => <a key={`${entry.digest}-${index}`} href={`${suiVisionTxUrl}${entry.digest}`} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 border-t border-white/10 pt-3 text-xs hover:text-[#ddff3f]"><span className="break-all text-[#d8daeb]">{entry.digest}</span><span className="mono shrink-0 text-[8px] text-[#73878b]">{entry.checkpoint || '—'} ↗</span></a>)}</div> : <p className="mt-3 text-xs text-[#73878b]">No outgoing digests returned in the sample.</p>}
                    </div>
                    <div className="mt-5 border-t border-white/10 pt-4">
                      <span className="mono text-[8px] text-[#67c7ff]">RECENT AFFECTED DIGESTS</span>
                      {addressReport.affected.data?.length ? <div className="mt-3 space-y-2">{addressReport.affected.data.slice(0, 8).map((entry, index) => <a key={`${entry.digest}-${index}`} href={`${suiVisionTxUrl}${entry.digest}`} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 border-t border-white/10 pt-3 text-xs hover:text-[#67c7ff]"><span className="break-all text-[#d8daeb]">{entry.digest}</span><span className="mono shrink-0 text-[8px] text-[#73878b]">{entry.checkpoint || '—'} · {formatChainTime(entry.timestampMs)} ↗</span></a>)}</div> : <p className="mt-3 text-xs text-[#73878b]">No affected digests returned in the sample.</p>}
                    </div>
                     {caseSaveState && <p className="mt-4 text-[10px] text-[#ddff3f]" role="status" data-testid="status-labs-case-save">{caseSaveState}</p>}
                    <p className="mt-5 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-3 text-[10px] leading-relaxed text-[#a8b2d0]">Report public on-chain evidence through the relevant platform or explorer. Do not publish private information, threaten an owner, or call a wallet “a scammer” based on transaction activity alone.</p>
                  </div>
                )}
                  {!addressReport && !loading && <div className="labs-empty mt-5"><span className="labs-empty-label">No public address under review</span><p className="labs-empty-copy">Paste a wallet, token type, contract object, package ID, or full Move type to open an on-chain evidence file.</p></div>}
                 {savedCases.length > 0 && (
                   <div className="mt-6 border border-[#ddff3f]/30 bg-[#0b1230] p-4" data-testid="panel-labs-saved-cases">
                     <div className="flex flex-wrap items-center justify-between gap-3">
                        <div><span className="mono text-[8px] text-[#ddff3f]">CASE ARCHIVE / {crew?.name || 'YOUR CREW'}</span><p className="mt-2 text-sm text-[#f7f8ff]">{savedCases.length} flagged case{savedCases.length === 1 ? '' : 's'} saved</p></div>
                        <span className="mono text-[8px] text-[#73878b]">PRIVATE CREW PROOF</span>
                     </div>
                     <div className="mt-4 space-y-3">
                       {savedCases.slice(0, 8).map((savedCase) => (
                         <div key={savedCase.id} className="border-t border-white/10 pt-3">
                           <div className="flex flex-wrap items-start justify-between gap-3">
                             <div>
                               <p className="break-all text-xs text-[#d8daeb]">{savedCase.targetAddress || savedCase.address}</p>
                               <p className="mt-1 break-all text-[10px] text-[#73878b]">{savedCase.creatorAddress ? `Creator: ${savedCase.creatorAddress}` : 'Creator not attributed'} · {savedCase.signals.filter((signal) => signal.status === 'REVIEW').length} review signal{savedCase.signals.filter((signal) => signal.status === 'REVIEW').length === 1 ? '' : 's'}</p>
                             </div>
                             <span className="mono shrink-0 text-[8px] text-[#ff6955]">{savedCase.scanCount} scan{savedCase.scanCount === 1 ? '' : 's'}</span>
                           </div>
                           <p className="mt-2 text-[10px] text-[#9eadaf]">Last seen {new Date(savedCase.lastSeenAt).toLocaleString()} · {savedCase.targetKind || 'wallet'} · evidence archive</p>
                         </div>
                       ))}
                     </div>
                      <p className="mt-4 border-l-2 border-[#ddff3f] bg-[#ddff3f]/[.05] p-3 text-[10px] leading-relaxed text-[#a8b2d0]">Saved records belong only to {crew?.name || 'your crew'} and contain public on-chain evidence. They are not proof that a person or project is fraudulent.</p>
                   </div>
                 )}
              </div>
            )}

            {activeLab === 'capability' && (
              <>
                <div className="lab-active-panel mt-6" data-testid="panel-labs-capability-coming-soon">
                  <span className="mono text-[9px] text-[#ff6955]">04 / MOVE PACKAGE GATE</span>
                  <h3 className="mt-3 max-w-xl text-3xl leading-tight text-[#f7f8ff]">Capability Exchange is coming soon.</h3>
                  <p className="mt-4 max-w-2xl text-xs leading-relaxed text-[#a8b2d0]">This panel will open when the official Move package is published. Until then, no package inspection or wallet action is available here.</p>
                  <div className="mt-6 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-5 text-sm leading-relaxed text-[#d8daeb]" data-testid="status-labs-capability-coming-soon">
                    <strong className="text-[#ff6955]">COMING SOON.</strong> The capability exchange is still being prepared.
                  </div>
                </div>
                {false && <div className="lab-active-panel mt-6">
                <span className="mono text-[9px] text-[#ff6955]">04 / MOVE PACKAGE GATE</span>
                <h3 className="mt-2 text-2xl text-[#f7f8ff]">Ownership and permission are different.</h3>
                <p className="mt-4 text-xs leading-relaxed text-[#a8b2d0]">A real capability exchange needs a published Move package. This inspector reads a package’s normalized modules from mainnet; it will not invent a marketplace or ask you to sign against an unknown contract.</p>
                <div className="labs-form-row mt-5 flex flex-col gap-3 sm:flex-row">
                  <input value={packageId} onChange={(event) => setPackageId(event.target.value)} className="meme-input min-w-0 flex-1 text-xs" placeholder="Paste a published Move package ID" aria-label="Move package ID" data-testid="input-labs-package-id" />
                  <button type="button" onClick={inspectPackage} disabled={loading} className="labs-action outline-button inline-flex items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em] disabled:opacity-60" data-testid="button-labs-inspect-package">
                    {loading ? 'Reading…' : 'Inspect package'} <ShieldAlert size={14} />
                  </button>
                </div>
                <div className="mt-5 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-4 text-xs leading-relaxed text-[#d8daeb]" data-testid="status-labs-capability-gate">
                  <strong className="text-[#ff6955]">Not deployed yet.</strong> The capability marketplace remains a specification until its Move package ID is published. Once it exists, this same panel can verify the package before any wallet action is added.
                </div>
                 {packageModuleList.length ? (
                   <div className="mt-5 border border-[#67c7ff]/35 bg-[#67c7ff]/[.04] p-4" data-testid="panel-labs-package-result">
                     <div className="flex flex-wrap items-start justify-between gap-3">
                       <div><span className="mono text-[8px] text-[#67c7ff]">PUBLISHED MOVE PACKAGE / {packageModuleList.length} MODULES</span><p className="mt-2 break-all text-xs text-[#f7f8ff]">{packageMeta?.address || packageId}</p></div>
                       <span className="mono text-[8px] text-[#ddff3f]">VERSION {packageMeta?.version ?? '—'}</span>
                     </div>
                     <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                       {[
                         ['Modules', String(packageModuleList.length)],
                         ['Functions', String(packageModuleList.reduce((total, module) => total + (module.functions?.nodes?.length || 0), 0))],
                         ['Structs', String(packageModuleList.reduce((total, module) => total + (module.structs?.nodes?.length || 0), 0))],
                         ['Package digest', packageMeta?.digest || '—'],
                       ].map(([label, value]) => <div key={label} className="border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">{label}</span><p className="mt-2 break-all text-xs text-[#f7f8ff]">{value}</p></div>)}
                     </div>
                     <div className="mt-5 space-y-3">
                        {packageModuleList.map((module, index) => (
                         <details key={module.fullyQualifiedName || module.name || index} className="border border-white/10 bg-white/[.03] p-4" open={index === 0}>
                           <summary className="cursor-pointer list-none"><div className="flex flex-wrap items-center justify-between gap-3"><div><span className="mono text-[8px] text-[#ff2dbd]">MODULE {String(index + 1).padStart(2, '0')}</span><p className="mt-2 break-all text-sm text-[#f7f8ff]">{module.fullyQualifiedName || module.name || 'Unnamed module'}</p></div><span className="mono text-[8px] text-[#73878b]">{module.fileFormatVersion ? `BYTECODE V${module.fileFormatVersion}` : 'BYTECODE VERSION —'}</span></div></summary>
                           <div className="mt-4 grid gap-3 lg:grid-cols-2">
                             <div className="border-t border-white/10 pt-3"><span className="mono text-[8px] text-[#67c7ff]">FUNCTIONS / {module.functions?.nodes?.length || 0}</span>{module.functions?.nodes?.length ? <div className="mt-3 space-y-3">{module.functions.nodes.map((fn, fnIndex) => <div key={fn.fullyQualifiedName || fn.name || fnIndex} className="border-t border-white/10 pt-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="break-all text-[10px] text-[#f7f8ff]">{fn.name || 'Unnamed function'}</span><span className="mono text-[8px] text-[#ddff3f]">{fn.isEntry ? 'ENTRY' : fn.visibility || '—'}</span></div><p className="mt-1 break-all text-[9px] text-[#73878b]">{fn.fullyQualifiedName || 'Fully qualified name not returned'}</p><p className="mt-1 break-all text-[9px] text-[#a8b2d0]">({formatList(fn.parameters?.map((parameter) => parameter.repr || 'unknown'), 'no parameters')}){fn.return?.length ? ` → ${fn.return.map((item) => item.repr || 'unknown').join(', ')}` : ''}</p></div>)}</div> : <p className="mt-3 text-xs text-[#73878b]">No function metadata returned.</p>}</div>
                             <div className="border-t border-white/10 pt-3"><span className="mono text-[8px] text-[#67c7ff]">STRUCTS / {module.structs?.nodes?.length || 0}</span>{module.structs?.nodes?.length ? <div className="mt-3 space-y-3">{module.structs.nodes.map((struct, structIndex) => <div key={struct.fullyQualifiedName || struct.name || structIndex} className="border-t border-white/10 pt-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="break-all text-[10px] text-[#f7f8ff]">{struct.name || 'Unnamed struct'}</span><span className="mono text-[8px] text-[#ddff3f]">{struct.abilities?.join(' · ') || 'ABILITIES —'}</span></div><p className="mt-1 break-all text-[9px] text-[#73878b]">{struct.fullyQualifiedName || 'Fully qualified name not returned'}</p><p className="mt-1 break-all text-[9px] text-[#a8b2d0]">{struct.fields?.length ? struct.fields.map((field) => `${field.name || '?'}: ${field.type?.repr || '?'}`).join(' · ') : 'No fields returned'}</p></div>)}</div> : <p className="mt-3 text-xs text-[#73878b]">No struct metadata returned.</p>}</div>
                           </div>
                           <div className="mt-4 border-t border-white/10 pt-3"><span className="mono text-[8px] text-[#67c7ff]">FRIENDS / {module.friends?.nodes?.length || 0}</span><p className="mt-2 break-all text-[10px] text-[#a8b2d0]">{module.friends?.nodes?.length ? module.friends.nodes.map((friend) => friend.fullyQualifiedName || friend.name || 'Unnamed friend').join(' · ') : 'No friend modules returned.'}</p></div>
                           <div className="mt-4 border-t border-white/10 pt-3"><span className="mono text-[8px] text-[#ddff3f]">DISASSEMBLY / LIVE BYTECODE VIEW</span><pre className="labs-code mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words text-[9px] leading-relaxed text-[#a8b2d0]">{module.disassembly || 'Disassembly not returned by Sui GraphQL.'}</pre></div>
                         </details>
                       ))}
                     </div>
                     <p className="mt-4 border-l-2 border-[#67c7ff] bg-[#67c7ff]/[.05] p-3 text-[10px] leading-relaxed text-[#a8b2d0]">These names, signatures, abilities, and bytecode listings came from the published package response. They describe package structure; they do not establish that a function is safe to call.</p>
                   </div>
                 ) : !loading && <div className="labs-empty mt-5"><span className="labs-empty-label">Package gate is empty</span><p className="labs-empty-copy">No published package has been inspected. A package ID is required before module evidence can appear here.</p></div>}
               </div>}
              </>
            )}

            {activeLab === 'signals' && (
              <div className="lab-active-panel mt-6" data-testid="panel-labs-token-signals">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="mono text-[9px] text-[#ddff3f]">06 / TOKEN RISK SIGNALS / EVIDENCE BOUNDARY</span>
                    <h3 className="mt-2 text-2xl text-[#f7f8ff]">Separate a signal from a story.</h3>
                  </div>
                  <ShieldAlert className="text-[#ddff3f]" size={22} />
                </div>
                <p className="mt-4 max-w-2xl text-xs leading-relaxed text-[#a8b2d0]">This panel is deliberately conservative. It combines the public token snapshot with the transaction evidence loaded in Move Crime Scene, then keeps every conclusion at the strongest level the returned data supports.</p>

                <div className="mt-6 grid gap-3 md:grid-cols-3">
                  <div className="border border-[#ff6955]/35 bg-[#ff6955]/[.05] p-4" data-testid="panel-labs-dev-sale-signal">
                    <div className="flex items-center justify-between gap-3">
                      <span className="mono text-[8px] text-[#ff6955]">DEV SOLD</span>
                      <span className="mono text-[8px] text-[#ff6955]">NOT PROVEN</span>
                    </div>
                    <p className="mt-4 text-lg text-[#f7f8ff]">Role unknown</p>
                    <p className="mt-3 text-[10px] leading-relaxed text-[#a8b2d0]">A sender, creator field, or balance delta does not establish that the wallet is the developer or that a sale occurred. No verified dev-sale event is returned here.</p>
                  </div>
                  <div className="border border-[#67c7ff]/35 bg-[#67c7ff]/[.05] p-4" data-testid="panel-labs-bundle-signal">
                    <div className="flex items-center justify-between gap-3">
                      <span className="mono text-[8px] text-[#67c7ff]">BUNDLED TX</span>
                      <span className="mono text-[8px] text-[#67c7ff]">{crimeScene ? (crimeScene.commands && crimeScene.commands.length > 1 ? 'COMMANDS OBSERVED' : 'NOT OBSERVED') : 'AWAITING DATA'}</span>
                    </div>
                    <p className="mt-4 text-lg text-[#f7f8ff]">{crimeScene ? `${crimeScene.commands?.length || 0} command${crimeScene?.commands?.length === 1 ? '' : 's'} returned` : 'Load a transaction'}</p>
                    <p className="mt-3 text-[10px] leading-relaxed text-[#a8b2d0]">Multiple commands can live inside one programmable transaction. That is not, by itself, proof of bundled trading, coordinated wallets, or a buy/sell pattern.</p>
                  </div>
                  <div className="border border-[#ff2dbd]/35 bg-[#ff2dbd]/[.05] p-4" data-testid="panel-labs-lock-signal">
                    <div className="flex items-center justify-between gap-3">
                      <span className="mono text-[8px] text-[#ff2dbd]">LOCK / VESTING</span>
                      <span className="mono text-[8px] text-[#ff2dbd]">{crimeScene ? (lockSignalHits ? 'LOCK-LIKE TEXT' : 'NOT RETURNED') : 'AWAITING DATA'}</span>
                    </div>
                    <p className="mt-4 text-lg text-[#f7f8ff]">{crimeScene ? (lockSignalHits ? `${lockSignalHits} text match${lockSignalHits === 1 ? '' : 'es'}` : 'No lock object found') : 'Load a transaction'}</p>
                    <p className="mt-3 text-[10px] leading-relaxed text-[#a8b2d0]">{crimeScene && lockSignalHits ? 'A text match is only a lead for manual inspection; it does not verify a vesting schedule or locked balance.' : 'No vesting contract, lock object, or allocation schedule is returned by the current public evidence set.'}</p>
                  </div>
                </div>

                <div className="mt-5 border border-[#ddff3f]/25 bg-[#ddff3f]/[.04] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="mono text-[8px] text-[#ddff3f]">HOW TO UPGRADE A SIGNAL</span>
                    <span className="mono text-[8px] text-[#73878b]">{crimeScene ? `SOURCE / ${crimeScene.digest || 'DIGEST NOT RETURNED'}` : 'SOURCE / NO DIGEST LOADED'}</span>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    {[
                      ['01', 'Name the role', 'Verify the public wallet or contract role from published project evidence.'],
                      ['02', 'Read the object', 'Inspect the exact object, type, version, and transaction that carries the state.'],
                      ['03', 'Keep the caveat', 'Report observed facts separately from the conclusion you cannot yet prove.'],
                    ].map(([number, title, copy]) => (
                      <div key={number} className="border-t border-white/10 pt-3">
                        <span className="mono text-[8px] text-[#ddff3f]">{number} / {title}</span>
                        <p className="mt-2 text-[10px] leading-relaxed text-[#a8b2d0]">{copy}</p>
                      </div>
                    ))}
                  </div>
                </div>
                {!crimeScene && <div className="labs-empty mt-5"><span className="labs-empty-label">Signal desk awaiting a source digest</span><p className="labs-empty-copy">Load a real transaction in Move Crime Scene to compare its returned command and object text with the conservative token evidence states above.</p></div>}
              </div>
            )}

            {error && <p className="mt-4 text-xs text-[#ff6955]" role="alert" data-testid="status-labs-error">{error}</p>}
            {notice && <p className="mt-4 text-xs text-[#67c7ff]" role="status" data-testid="status-labs-notice">{notice}</p>}
             <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
               <span className="mono text-[9px] text-[#ddff3f]">MAINNET / GRAPHQL / READ-ONLY / NO SIGNATURE</span>
              <a href="https://suivision.xyz/" target="_blank" rel="noreferrer" className="mono text-[9px] text-[#67c7ff] hover:underline">SuiVision explorer <ArrowUpRight size={12} className="inline" /></a>
            </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function NewsFeed() {
  const [activeCategory, setActiveCategory] = useState('All');
  const [items, setItems] = useState<NewsItem[]>(newsItems);
  const [selectedStory, setSelectedStory] = useState(newsItems[0].id);
  const [lastUpdated, setLastUpdated] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [feedError, setFeedError] = useState('');
  const categories = ['All', 'Official', 'Community'];
  const apiUrl = `${import.meta.env.BASE_URL}api/news`;

  const refreshNews = async () => {
    setRefreshing(true);
    try {
      const response = await fetch(apiUrl, { cache: 'no-store' });
      const payload = await response.json().catch(() => ({})) as { items?: NewsItem[]; lastUpdated?: string | null; error?: string; details?: string; sourceStatus?: string };
      const nextItems = Array.isArray(payload.items) ? payload.items : [];
      setItems(nextItems.length ? nextItems : newsItems);
      const hasManualPosts = nextItems.some((item) => item.id.startsWith('manual-'));
      if (!response.ok && !hasManualPosts) throw new Error(payload.details || payload.error || 'The X news feed is unavailable.');
      setLastUpdated(payload.lastUpdated || new Date().toISOString());
      setFeedError('');
    } catch {
      setFeedError('');
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void refreshNews();
    const refreshTimer = window.setInterval(() => void refreshNews(), 6 * 60 * 60 * 1000);
    return () => window.clearInterval(refreshTimer);
  }, []);

  useEffect(() => {
    if (!items.some((item) => item.id === selectedStory)) {
      setSelectedStory(items[0]?.id || '');
    }
  }, [items, selectedStory]);

  const visibleNews = activeCategory === 'All'
    ? items
    : items.filter((item) => item.category === activeCategory);
  const activeStory = items.find((item) => item.id === selectedStory) || visibleNews[0] || items[0];
  const openNewsItem = (item: NewsItem) => {
    setSelectedStory(item.id);
    if (item.sourceUrl) window.open(item.sourceUrl, '_blank', 'noopener,noreferrer');
  };
  const formattedLastUpdated = lastUpdated
    ? new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' }).format(new Date(lastUpdated))
    : 'Awaiting X sync';

  return (
    <section id="news" className="news-section scroll-mt-24 border-y border-white/10 py-20 sm:py-28" data-testid="section-news">
      <div className="section-wrap">
        <div className="grid gap-10 lg:grid-cols-[.72fr_1.28fr] lg:items-end lg:gap-20">
          <div>
            <p className="mono text-[10px] text-[#67c7ff]">Daily dispatch</p>
            <h2 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">THE<br /><span className="text-[#67c7ff]">LATEST.</span></h2>
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-[#9eadaf]">Live posts from the official Jason X account and public community posts about Jason in GTA and Sui. No invented entries or private messages.</p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <span className="mono text-[9px] text-[#ddff3f]">AUTO-SYNC / EVERY 6 HOURS</span>
              <span className="mono text-[9px] text-[#73878b]">LAST: {formattedLastUpdated}</span>
              <button type="button" onClick={() => void refreshNews()} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" disabled={refreshing} data-testid="button-refresh-news">
                <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} /> {refreshing ? 'Syncing' : 'Refresh'}
              </button>
            </div>
            {feedError && <p className="mt-4 text-xs leading-relaxed text-[#ffb6a8]" role="status" data-testid="status-news-error">{feedError}</p>}
            <div className="mt-7 flex flex-wrap gap-2" role="tablist" aria-label="News categories">
              {categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === category}
                  onClick={() => {
                    setActiveCategory(category);
                    const firstStory = category === 'All' ? items[0] : items.find((item) => item.category === category);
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
          <div className={`news-feature border border-[#67c7ff]/35 bg-[#0b1230] p-6 sm:p-8 ${activeStory?.id.startsWith('manual-') ? 'news-feature-manual' : ''}`} aria-live="polite">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-5">
              <span className="flex items-center gap-2"><span className="status-dot h-2 w-2 rounded-full" style={{ backgroundColor: activeStory?.color || '#67c7ff' }} />{!activeStory?.id.startsWith('manual-') && <span className="mono text-[9px]" style={{ color: activeStory?.color }}>{activeStory?.category} / FEATURED</span>}</span>
              <span className="mono text-[9px] text-[#73878b]">{activeStory?.date}</span>
            </div>
            <h3 className="display mt-7 text-5xl leading-[.88] text-[#f7f8ff] sm:text-6xl">{activeStory?.title}</h3>
             {activeStory?.imageUrl && <img src={activeStory.imageUrl} alt="" className="news-feature-image mt-6 w-full" loading="lazy" />}
            <p className="news-feature-copy mt-5 whitespace-pre-wrap text-base leading-relaxed text-[#d8daeb]">{activeStory?.excerpt}</p>
            <div className="mt-6 border-l-2 p-4 text-sm leading-relaxed text-[#a8b2d0]" style={{ borderColor: activeStory?.color }}>{activeStory?.detail}</div>
            <div className="news-feature-source mt-6 flex flex-wrap items-center justify-between gap-3">
              <span className="mono text-[8px] text-[#73878b]">{activeStory?.source} / {activeStory?.date}</span>
              {activeStory?.id.startsWith('manual-') && <span className="mono text-[8px] text-[#ff2dbd]">SUI CITY SIGNAL VERIFIED</span>}
            </div>
            {activeStory?.sourceUrl && (
              <a href={activeStory.sourceUrl} target="_blank" rel="noreferrer" className="outline-button mt-7 inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">
                Open {activeStory.source} <ArrowUpRight size={14} />
              </a>
            )}
          </div>
        </div>
        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {visibleNews.length ? visibleNews.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openNewsItem(item)}
                 className={`news-card text-left ${selectedStory === item.id ? 'news-card-active' : ''} ${item.id.startsWith('manual-') ? 'news-card-manual' : ''}`}
                data-testid={`card-news-${item.id}`}
              >
                <div className="flex items-center justify-between gap-3">
                   <span className="mono text-[8px]" style={{ color: item.color }}>{item.id.startsWith('manual-') ? 'Manual dispatch' : item.category}</span>
                  <ArrowUpRight size={14} style={{ color: item.color }} />
                </div>
                <span className="mono mt-5 block text-[8px] text-[#73878b]">{item.date}</span>
                 {item.imageUrl && <img src={item.imageUrl} alt="" className="news-card-image mt-4 w-full" loading="lazy" />}
                <h3 className="mt-3 text-lg leading-tight text-[#f7f8ff]">{item.title}</h3>
                <p className="mt-4 line-clamp-3 text-xs leading-relaxed text-[#9eadaf]">{item.excerpt}</p>
                 <span className="news-card-source mono mt-5 block text-[8px] text-[#67c7ff]">{item.source} {item.id.startsWith('manual-') ? '/ LIVE' : ''}</span>
              </button>
            )) : (
              <div className="border border-white/10 p-5 text-sm leading-relaxed text-[#9eadaf] sm:col-span-2 lg:col-span-4">
                No verified Jason/GTA posts matched this lane yet. Check back after the next X sync.
              </div>
            )}
        </div>
      </div>
    </section>
  );
}

function DashboardDestinationHeader({ label }: { label: string }) {
  return (
    <header className="destination-header sticky top-0 z-30">
      <div className="section-wrap destination-header-inner">
        <a href={homeUrl} className="destination-brand" data-testid="link-destination-home">
          <span className="destination-brand-mark">$</span>
          <span className="display text-2xl tracking-wide text-[#f5efd9]">JASON</span>
        </a>
        <span className="destination-header-label mono text-[9px] text-[#67c7ff]">{label}</span>
        <a href={homeUrl} className="destination-back outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]">
          <ArrowLeft size={13} /> Back to city
        </a>
      </div>
    </header>
  );
}

function TokenPage() {
  const [copyNotice, setCopyNotice] = useState('');
  const copyContract = async () => {
    const copied = await copyText(contractAddress).catch(() => false);
    setCopyNotice(copied ? 'Contract address copied.' : 'Copy was blocked. Select the address manually.');
    window.setTimeout(() => setCopyNotice(''), 4200);
    trackConversion('token_contract_copy');
  };

  return (
    <main className="destination-page min-h-[100dvh] text-[#f7f8ff]">
      <DashboardDestinationHeader label="JASON / TOKEN INFO" />
      <section className="section-wrap py-14 sm:py-24">
        <div className="max-w-5xl border border-[#ddff3f]/35 bg-[#0b1230]/90 p-5 shadow-[0_0_45px_rgba(221,255,63,.06)] sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-5 border-b border-white/10 pb-6">
            <div>
              <p className="mono text-[10px] text-[#ddff3f]">Official token information</p>
              <h1 className="display mt-3 text-6xl leading-[.82] text-[#f5efd9] sm:text-8xl">$JASON</h1>
              <p className="mt-4 text-sm text-[#a8b2d0]">Sui Mainnet / SuiPump bonding curve</p>
            </div>
            <span className="mono border border-[#ddff3f]/40 px-3 py-2 text-[9px] text-[#ddff3f]">NETWORK / SUI MAINNET</span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="border border-white/10 bg-[#050817]/70 p-4">
              <span className="mono text-[9px] text-[#73878b]">Token address</span>
              <p className="mt-3 break-all text-xs leading-relaxed text-[#f5efd9]">{tokenAddress}</p>
            </div>
            <div className="border border-white/10 bg-[#050817]/70 p-4">
              <span className="mono text-[9px] text-[#73878b]">Contract / type</span>
              <p className="mt-3 break-all text-xs leading-relaxed text-[#f5efd9]">{contractAddress}</p>
              <button type="button" onClick={() => void copyContract()} className="outline-button mt-4 inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-copy-contract">
                <Copy size={13} /> Copy contract
              </button>
              {copyNotice && <p className="mt-3 text-xs text-[#ddff3f]" role="status">{copyNotice}</p>}
            </div>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              ['Bonding curve', marketSnapshot.curveProgress],
              ['Raised', marketSnapshot.raised],
              ['Venue', marketSnapshot.venue],
            ].map(([label, value]) => (
              <div key={label} className="border border-white/10 p-4">
                <span className="mono text-[9px] text-[#73878b]">{label}</span>
                <strong className="mt-2 block text-lg text-[#ddff3f]">{value}</strong>
              </div>
            ))}
          </div>
          <div className="mt-6 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-4 text-xs leading-relaxed text-[#d8daeb]">
            <strong className="block text-[#ffb6a8]">Speculative crypto warning.</strong>
            $JASON is a community project on Sui. Token prices and utility can change. Do your own research and never risk what you cannot afford to lose.
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href={suiPumpUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('official_suipump_click')} className="lime-button inline-flex items-center gap-2 px-5 py-3.5 text-[10px] font-bold uppercase tracking-[.12em]">
              Open official SuiPump <ArrowUpRight size={15} />
            </a>
            <a href={xUrl} target="_blank" rel="noreferrer" className="outline-button inline-flex items-center gap-2 px-5 py-3.5 text-[10px] font-bold uppercase tracking-[.12em]">
              Open official X feed <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}

function NewsPage() {
  return (
    <main className="destination-page min-h-[100dvh] text-[#f7f8ff]">
      <DashboardDestinationHeader label="JASON / NEWS FEED" />
      <NewsFeed />
    </main>
  );
}

function NftUtilityPage() {
  const characters = [
    { slug: 'blue-shift', code: 'FIRST SIGNAL', name: 'First Signal', trait: 'Street racer / opening move', accent: '#67c7ff' },
    { slug: 'afterglow', code: 'AFTERGLOW', name: 'Afterglow', trait: 'Night pulse / late runner', accent: '#ff2dbd' },
    { slug: 'void-runner', code: 'VOID RUNNER', name: 'Void Runner', trait: 'Obsidian armor / red eye', accent: '#ff6955' },
    { slug: 'neon-oracle', code: 'NEON ORACLE', name: 'Neon Oracle', trait: 'Teal crest / future sight', accent: '#74d5e8' },
    { slug: 'chrome-ghost', code: 'CHROME GHOST', name: 'Chrome Ghost', trait: 'Silver mask / stealth mode', accent: '#c7d4ff' },
    { slug: 'plasma-born', code: 'PLASMA BORN', name: 'Plasma Born', trait: 'Orange heat / heavy hitter', accent: '#ffb347' },
    { slug: 'starlet-9', code: 'STARLET 9', name: 'Starlet 9', trait: 'Lavender glow / pop signal', accent: '#d48cff' },
    { slug: 'night-circuit', code: 'NIGHT CIRCUIT', name: 'Night Circuit', trait: 'Emerald code / courier', accent: '#8dff8a' },
    { slug: 'redline', code: 'REDLINE', name: 'Redline', trait: 'Crimson suit / card shark', accent: '#ff526b' },
    { slug: 'lunar-jason', code: 'LUNAR JASON', name: 'Lunar Jason', trait: 'Night velocity / driver class', accent: '#ddff3f' },
  ];

  return (
    <main className="destination-page nft-page min-h-[100dvh] text-[#f7f8ff]">
      <DashboardDestinationHeader label="JASON / CREW COLLECTION" />
      <section id="nft" className="nft-page-hero section-wrap">
        <div className="nft-page-copy">
          <p className="mono text-[10px] text-[#ff2dbd]">JASON'S CREW / P2E GAME INCOMING</p>
          <h1 className="display mt-4 max-w-3xl text-6xl leading-[.78] text-[#f5efd9] sm:text-8xl">JASON'S<br /><span className="text-[#67c7ff]">CREW</span><br /><span className="text-[#ff2dbd]">IS COMING.</span></h1>
          <p className="mt-7 max-w-xl text-base leading-relaxed text-[#a8b2d0]">Over 1,000 alien NFTs are incoming for the JASON universe. These ten featured characters preview the crew identity and future P2E game layer — no mint is open and no wallet action is available yet.</p>
          <div className="nft-page-badges mt-7">
            <span>COLLECTION / JASON'S CREW</span>
            <span>SUPPLY / 1,000+ NFTs</span>
            <span>NETWORK / SUI</span>
            <span>STATUS / INCOMING</span>
          </div>
        </div>
        <div className="nft-collection-gallery" aria-label="JASON'S CREW featured character previews">
          {characters.map((character, index) => (
            <article key={character.slug} className="nft-character-card" style={{ borderColor: `${character.accent}55` }}>
              <div className="nft-character-art" style={{ '--character-accent': character.accent } as React.CSSProperties}>
                <span className="nft-character-code">{character.code} / {String(index + 1).padStart(2, '0')}</span>
                <img src={nftCharacterImages[character.slug]} alt={`${character.name} alien character preview`} decoding="sync" />
                <span className="nft-character-status">INCOMING</span>
              </div>
              <div className="nft-character-card-copy">
                <span className="mono text-[9px]" style={{ color: character.accent }}>{String(index + 1).padStart(2, '0')} / ALIEN DRIVER</span>
                <h2>{character.name}</h2>
                <p>{character.trait}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="nft-revenue-panel section-wrap">
        <div>
          <span className="mono text-[9px] text-[#ddff3f]">P2E GAME / INCOMING</span>
          <h2 className="display mt-3 text-4xl text-[#f5efd9] sm:text-6xl">PLAY THE<br /><span className="text-[#ddff3f]">NEXT RUN.</span></h2>
        </div>
        <div className="nft-revenue-copy">
          <div className="nft-revenue-stat">
            <span>SALE STATUS</span>
            <strong>NOT LIVE / PREVIEW ONLY</strong>
          </div>
          <p>JASON'S CREW is being prepared as the access layer for a future play-to-earn game experience on Sui. Official mint timing, final supply, price, contract, game rules, and treasury details will be published here before anything opens.</p>
          <div className="nft-revenue-note"><ShieldAlert size={15} /> Showcase only. No mint is live and no wallet approval is requested.</div>
        </div>
      </section>
      <section className="section-wrap nft-utility-grid">
        {[
          ['01', '1,000+ crew NFTs', 'A large incoming collection with featured alien characters built for the JASON universe.', '#67c7ff'],
          ['02', 'P2E game layer', 'The crew is planned to connect with a future play-to-earn game experience and player progression.', '#ff2dbd'],
          ['03', 'Drop incoming', 'Supply, price, mint timing, contract, and game details will be announced through official channels.', '#ddff3f'],
        ].map(([index, title, copy, color]) => (
          <article key={index} className="nft-utility-card">
            <span className="display" style={{ color }}>{index}</span>
            <h2>{title}</h2>
            <p>{copy}</p>
          </article>
        ))}
      </section>
      <section className="section-wrap nft-page-footer">
        <a href={missionUrl} className="lime-button inline-flex items-center gap-2 px-5 py-3 text-[10px] font-bold uppercase tracking-[.12em]">Open Mission Control <ArrowUpRight size={14} /></a>
        <span className="mono text-[9px] text-[#73878b]">JASON'S CREW / 1,000+ NFTs / mint date to be announced</span>
      </section>
    </main>
  );
}

function AdminPage() {
  const adminApiUrl = `${import.meta.env.BASE_URL}api/admin`;
  const [isReady, setIsReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [password, setPassword] = useState('');
  const [items, setItems] = useState<NewsItem[]>([]);
  const [draft, setDraft] = useState<AdminDraft>(emptyAdminDraft);
  const [editingId, setEditingId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [imagePreviewError, setImagePreviewError] = useState(false);

  const loadPosts = async () => {
    try {
      const response = await fetch(`${adminApiUrl}/posts`, { credentials: 'same-origin', cache: 'no-store' });
      const payload = await response.json().catch(() => ({})) as { items?: NewsItem[]; error?: string };
      if (response.status === 401) {
        setIsLoggedIn(false);
        setIsReady(true);
        return;
      }
      if (!response.ok) throw new Error(payload.error || 'Could not load manual posts.');
      setItems(Array.isArray(payload.items) ? payload.items : []);
      setIsLoggedIn(true);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load manual posts.');
    } finally {
      setIsReady(true);
    }
  };

  useEffect(() => {
    void loadPosts();
  }, []);

  const login = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${adminApiUrl}/login`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Admin login failed.');
      setPassword('');
      setIsLoggedIn(true);
      await loadPosts();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Admin login failed.');
    } finally {
      setBusy(false);
    }
  };

  const savePost = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const endpoint = editingId ? `${adminApiUrl}/posts/${encodeURIComponent(editingId)}` : `${adminApiUrl}/posts`;
      const response = await fetch(endpoint, {
        method: editingId ? 'PUT' : 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const payload = await response.json().catch(() => ({})) as { item?: NewsItem; error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not publish the post.');
      await loadPosts();
      setDraft(emptyAdminDraft);
      setEditingId('');
      setImagePreviewError(false);
      setNotice(editingId ? 'Dispatch updated. It is live in the public feed.' : 'Dispatch published. It is live in the public feed.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not publish the post.');
    } finally {
      setBusy(false);
    }
  };

  const editPost = (item: NewsItem) => {
    setEditingId(item.id);
    setDraft({
      title: item.title,
      category: item.category,
      excerpt: item.excerpt,
      detail: item.detail,
      source: item.source,
      sourceUrl: item.sourceUrl,
      imageUrl: item.imageUrl || '',
    });
    setImagePreviewError(false);
    setNotice('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deletePost = async (id: string) => {
    if (!window.confirm('Delete this manual dispatch from the public feed?')) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${adminApiUrl}/posts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not delete the post.');
      await loadPosts();
      if (editingId === id) {
        setEditingId('');
        setDraft(emptyAdminDraft);
      }
      setNotice('Dispatch deleted from the public feed.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete the post.');
    } finally {
      setBusy(false);
    }
  };

  const pasteImage = (event: ClipboardEvent<HTMLInputElement>) => {
    const imageFile = Array.from(event.clipboardData.files).find((file) => file.type.startsWith('image/'));
    if (!imageFile) return;
    event.preventDefault();
    setImagePreviewError(false);
    const reader = new FileReader();
    reader.onload = () => {
      const source = new Image();
      source.onload = () => {
        const maxDimension = 1400;
        const scale = Math.min(1, maxDimension / Math.max(source.naturalWidth, source.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
        canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height);
        setDraft((current) => ({ ...current, imageUrl: canvas.toDataURL('image/jpeg', 0.82) }));
        setNotice('Image pasted and ready to publish.');
      };
      source.onerror = () => setError('That clipboard item could not be read as an image.');
      source.src = String(reader.result);
    };
    reader.onerror = () => setError('That clipboard image could not be read.');
    reader.readAsDataURL(imageFile);
  };

  const logout = async () => {
    await fetch(`${adminApiUrl}/logout`, { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
    setIsLoggedIn(false);
    setItems([]);
  };

  if (!isReady) {
    return <main className="jason-page flex min-h-[100dvh] items-center justify-center"><span className="mono text-xs text-[#67c7ff]">Checking dispatch access…</span></main>;
  }

  if (!isLoggedIn) {
    return (
      <main className="jason-page min-h-[100dvh] px-5 py-10 sm:px-8">
        <div className="admin-shell mx-auto flex min-h-[calc(100dvh-5rem)] max-w-xl items-center justify-center">
          <form onSubmit={login} className="admin-login w-full border border-[#67c7ff]/35 bg-[#0b1230]/95 p-7 sm:p-10">
            <div className="flex items-center gap-3 text-[#ddff3f]">
              <LockKeyhole size={16} />
              <span className="mono text-[10px]">Private dispatch desk</span>
            </div>
            <h1 className="display mt-6 text-6xl leading-[.82] text-[#f5efd9] sm:text-8xl">JASON<br /><span className="text-[#67c7ff]">ADMIN.</span></h1>
            <p className="mt-6 text-sm leading-relaxed text-[#9eadaf]">Publish a verified dispatch manually when the X feed is unavailable. Posts appear in the public Latest section immediately.</p>
            <label className="mono mt-8 block text-[9px] text-[#73878b]" htmlFor="admin-password">Admin password</label>
            <input id="admin-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="meme-input mt-2" autoComplete="current-password" required data-testid="input-admin-password" />
            {error && <p className="mt-4 text-xs leading-relaxed text-[#ffb6a8]" role="alert" data-testid="status-admin-error">{error}</p>}
            <button type="submit" disabled={busy} className="lime-button mt-6 inline-flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-admin-login">
              <LockKeyhole size={14} /> {busy ? 'Checking access' : 'Enter dispatch desk'}
            </button>
            <a href={homeUrl} className="outline-button mt-3 inline-flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em]"><ArrowLeft size={14} /> Back to Jason City</a>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="jason-page min-h-[100dvh] px-5 py-8 sm:px-8" data-testid="admin-page">
      <div className="admin-shell mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3 text-[#ddff3f]">
            <span className="status-dot h-2 w-2 rounded-full bg-[#ddff3f]" />
            <span className="mono text-[10px]">Jason City / private dispatch desk</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/" className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"><ArrowLeft size={12} /> View site</Link>
            <button type="button" onClick={() => void logout()} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-admin-logout"><LogOut size={12} /> Log out</button>
          </div>
        </div>
        <SuiHouseAdminControl />
        <JasonHouseAdminControl />
        <JasonSlotsHouseAdminControl />
        <div className="mt-10 grid gap-8 lg:grid-cols-[.86fr_1.14fr] lg:items-start">
          <section>
            <p className="mono text-[10px] text-[#ff2dbd]">{editingId ? 'Edit dispatch' : 'New dispatch'}</p>
            <h1 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">PUBLISH<br /><span className="text-[#67c7ff]">THE SIGNAL.</span></h1>
            <p className="mt-6 max-w-md text-sm leading-relaxed text-[#9eadaf]">Paste a public X/Twitter post link and publish it. The server pulls the full post text automatically, so the public site stays live even while the X connection is down.</p>
            <form onSubmit={savePost} className="admin-form mt-8 border border-white/15 bg-[#0b1230]/90 p-5 sm:p-7">
              <label className="mono block text-[9px] text-[#73878b]" htmlFor="admin-title">Headline <span className="text-[#536b70]">/ optional</span></label>
              <input id="admin-title" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} className="meme-input mt-2" placeholder="Auto-filled from the post if blank" maxLength={160} data-testid="input-admin-title" />
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mono block text-[9px] text-[#73878b]" htmlFor="admin-category">Lane</label>
                  <select id="admin-category" value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value as AdminDraft['category'] })} className="meme-input mt-2" data-testid="select-admin-category">
                    <option value="Official">Official</option>
                    <option value="Community">Community</option>
                  </select>
                </div>
                <div>
                  <label className="mono block text-[9px] text-[#73878b]" htmlFor="admin-source">Source label</label>
                  <input id="admin-source" value={draft.source} onChange={(event) => setDraft({ ...draft, source: event.target.value })} className="meme-input mt-2" placeholder="Manual dispatch" maxLength={80} data-testid="input-admin-source" />
                </div>
              </div>
              <label className="mono mt-5 block text-[9px] text-[#73878b]" htmlFor="admin-excerpt">Post text <span className="text-[#536b70]">/ optional when using a link</span></label>
              <textarea id="admin-excerpt" value={draft.excerpt} onChange={(event) => setDraft({ ...draft, excerpt: event.target.value })} className="meme-input mt-2 min-h-28 resize-y" placeholder="Leave blank to pull the full text from the X/Twitter link." maxLength={4000} data-testid="input-admin-excerpt" />
              <label className="mono mt-5 block text-[9px] text-[#73878b]" htmlFor="admin-detail">Context note</label>
              <textarea id="admin-detail" value={draft.detail} onChange={(event) => setDraft({ ...draft, detail: event.target.value })} className="meme-input mt-2 min-h-24 resize-y" placeholder="Optional detail shown under the featured dispatch." maxLength={1000} data-testid="input-admin-detail" />
              <label className="mono mt-5 block text-[9px] text-[#73878b]" htmlFor="admin-image-url">Manual image URL <span className="text-[#536b70]">/ optional</span></label>
              <input id="admin-image-url" type="text" inputMode="url" value={draft.imageUrl} onPaste={pasteImage} onChange={(event) => { setImagePreviewError(false); setDraft({ ...draft, imageUrl: event.target.value }); }} className="meme-input mt-2" placeholder="Paste an image or use https://.../image.jpg" data-testid="input-admin-image-url" />
              <p className="mt-2 text-[11px] leading-relaxed text-[#73878b]">Paste a direct image URL, or copy an image and paste it here. The image will be resized and saved with this dispatch.</p>
              {draft.imageUrl && !imagePreviewError && (
                <div className="mt-3 border border-white/10 bg-[#050817]/60 p-3">
                  <span className="mono text-[8px] text-[#67c7ff]">Manual image preview</span>
                  <img src={draft.imageUrl} alt="Manual dispatch preview" className="admin-post-image mt-2 w-full" onError={() => setImagePreviewError(true)} />
                </div>
              )}
              {draft.imageUrl && imagePreviewError && <p className="mt-2 text-xs leading-relaxed text-[#ffb6a8]" role="alert">That URL did not return a displayable image. Check that it is a direct public image link.</p>}
              <label className="mono mt-5 block text-[9px] text-[#73878b]" htmlFor="admin-source-url">X / Twitter post link <span className="text-[#536b70]">/ optional</span></label>
              <input id="admin-source-url" type="url" value={draft.sourceUrl} onChange={(event) => setDraft({ ...draft, sourceUrl: event.target.value })} className="meme-input mt-2" placeholder="https://x.com/account/status/... (optional)" data-testid="input-admin-source-url" />
              <p className="mt-2 text-[11px] leading-relaxed text-[#73878b]">Paste a public post link to capture its text and image when available, or type the headline and post text yourself. A manual image URL overrides media pulled from X.</p>
              {draft.sourceUrl && draft.imageUrl && <p className="mt-3 border-l-2 border-[#ddff3f] bg-[#ddff3f]/[.06] p-3 text-xs leading-relaxed text-[#ddff3f]" role="status" data-testid="status-admin-combined-media">Both are ready: this dispatch will publish the X post link and the image together in Latest.</p>}
              {error && <p className="mt-4 text-xs leading-relaxed text-[#ffb6a8]" role="alert" data-testid="status-admin-form-error">{error}</p>}
              {notice && <p className="mt-4 text-xs leading-relaxed text-[#ddff3f]" role="status" data-testid="status-admin-notice">{notice}</p>}
              <div className="mt-6 flex flex-wrap gap-2">
                <button type="submit" disabled={busy} className="lime-button inline-flex flex-1 items-center justify-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-admin-publish">
                  {editingId ? <Save size={14} /> : <Plus size={14} />} {busy ? 'Saving' : editingId ? 'Save changes' : 'Publish dispatch'}
                </button>
                {editingId && <button type="button" onClick={() => { setEditingId(''); setDraft(emptyAdminDraft); }} className="outline-button inline-flex items-center gap-2 px-4 py-3.5 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-admin-cancel">Cancel</button>}
              </div>
            </form>
          </section>
          <section className="admin-posts border border-[#67c7ff]/30 bg-[#07111f]/90 p-5 sm:p-7">
            <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <p className="mono text-[9px] text-[#67c7ff]">Live manual posts</p>
                <h2 className="display mt-2 text-5xl leading-[.85] text-[#f5efd9]">THE DESK.</h2>
              </div>
              <span className="mono text-[9px] text-[#73878b]">{items.length} published</span>
            </div>
            <div className="mt-5 space-y-3">
              {items.length ? items.map((item) => (
                <article key={item.id} className="admin-post border border-white/10 bg-[#0b1230]/80 p-4" data-testid={`admin-post-${item.id}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="mono text-[8px]" style={{ color: item.color }}>{item.category} / {item.date}</span>
                      <h3 className="mt-2 text-base leading-tight text-[#f7f8ff]">{item.title}</h3>
                    </div>
                    <span className="mono text-[8px] text-[#73878b]">{item.source}</span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#a8b2d0]">{item.excerpt}</p>
                   {item.imageUrl && <img src={item.imageUrl} alt="" className="admin-post-image mt-4 w-full" loading="lazy" />}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={() => editPost(item)} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid={`button-edit-${item.id}`}><Pencil size={12} /> Edit</button>
                    <button type="button" onClick={() => void deletePost(item.id)} disabled={busy} className="admin-delete inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid={`button-delete-${item.id}`}><Trash2 size={12} /> Delete</button>
                  </div>
                </article>
              )) : (
                <div className="border border-dashed border-white/15 p-6 text-sm leading-relaxed text-[#9eadaf]">No manual dispatches yet. Publish the first signal and it will appear in the public Latest section.</div>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function CityDashboard() {
  const quickLinks = [
    { label: 'Token', detail: 'Live market facts', href: tokenUrl, accent: 'pink' },
    { label: 'NFT', detail: 'Alien Driver Crew', href: nftUrl, accent: 'pink' },
    { label: 'Casino', detail: 'Play on Sui', href: casinoUrl, accent: 'blue' },
    { label: 'Betting', detail: 'Follow the board', href: bettingUrl, accent: 'lime' },
    { label: 'News', detail: 'Latest dispatches', href: newsUrl, accent: 'blue' },
  ];

  return (
    <section id="top" className="jason-hero" aria-label="JASON home">
      <div className="jason-hero-orbit jason-hero-orbit-one" aria-hidden="true" />
      <div className="jason-hero-orbit jason-hero-orbit-two" aria-hidden="true" />
      <div className="jason-hero-inner">
        <div className="jason-hero-copy">
          <div className="jason-hero-kicker">
            <span className="status-dot" />
            <span>SUI MAINNET / NEW SIGNAL</span>
          </div>
          <h1 className="jason-hero-title">
            <span className="jason-hero-title-small">THE NEXT</span>
            <strong>JASON</strong>
            <em>IS IN MOTION.</em>
          </h1>
          <p className="jason-hero-lede">
            The driver is back. $JASON is building its next chapter on Sui — a growing crew, a live market, and an open world ready for the next move.
          </p>
          <div className="jason-hero-actions">
            <a href={tokenUrl} className="jason-hero-primary" onClick={() => trackConversion('hero_token_view')}>
              Explore $JASON <ArrowUpRight size={17} />
            </a>
            <a href={missionUrl} className="jason-hero-secondary">
              Join the crew <ArrowUpRight size={17} />
            </a>
          </div>
          <div className="jason-hero-stats" aria-label="JASON status">
            <div>
              <span>NETWORK</span>
              <strong>SUI MAINNET</strong>
            </div>
            <div>
              <span>CURVE</span>
              <strong>{marketSnapshot.curveProgress}</strong>
            </div>
            <div>
              <span>STATUS</span>
              <strong className="jason-hero-live"><i /> LIVE</strong>
            </div>
          </div>
        </div>

        <div className="jason-hero-character">
          <div className="jason-hero-character-glow" aria-hidden="true" />
          <div className="jason-hero-character-frame">
            <span className="jason-hero-frame-label">JASON / 001</span>
            <span className="jason-hero-frame-line" aria-hidden="true" />
            <img
              src={`${import.meta.env.BASE_URL}jason-style-hero.png`}
              alt="JASON character in a black hoodie with neon lighting"
              className="jason-hero-character-image"
            />
          </div>
          <div className="jason-hero-character-note">
            <span className="jason-hero-note-index">01</span>
            <span>
                <strong>JASON / NEXT MOVE</strong>
                <small>Built for the next move.</small>
            </span>
          </div>
        </div>
      </div>

      <div className="jason-hero-quick-access">
        <div className="jason-hero-quick-intro">
          <span>DIRECT ACCESS</span>
          <strong>Pick your lane.</strong>
        </div>
        <div className="jason-hero-quick-links">
          {quickLinks.map((link) => (
            <a key={link.label} href={link.href} className={`jason-hero-quick-link ${link.accent}`}>
              <span>
                <strong>{link.label}</strong>
                <small>{link.detail}</small>
              </span>
              <ArrowUpRight size={16} />
            </a>
          ))}
          <a href={telegramUrl} className="jason-hero-quick-link community" target="_blank" rel="noreferrer">
            <span>
              <strong>Community</strong>
              <small>Find your crew</small>
            </span>
            <ArrowUpRight size={16} />
          </a>
        </div>
      </div>
    </section>
  );
}

function Home() {
  return (
    <main className="jason-page min-h-[100dvh]" data-testid="page-home-dashboard">
      <Nav />
      <CityDashboard />
    </main>
  );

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
      {campaignNotice && (
        <div className="fixed inset-x-0 top-[74px] z-20 border-b border-[#67c7ff]/25 bg-[#0b1230]/95 px-4 py-2 text-center backdrop-blur-md">
          <span className="mono text-[9px] text-[#67c7ff]">{campaignNotice} / <a href={briefUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('campaign_brief_view')} className="text-[#ddff3f] underline-offset-4 hover:underline">open investor brief</a></span>
        </div>
      )}

      <CityDashboard />

      <div className="overflow-hidden border-y border-white/10 bg-[#ddff3f] py-3 text-[#08131f]" aria-label="JASON ticker">
        <div className="ticker-track flex w-max items-center gap-10 whitespace-nowrap">
          {Array.from({ length: 8 }, (_, index) => <span key={index} className="display flex items-center gap-10 text-2xl"><span>BAD DECISIONS. FAST CARS. BIG CHARTS.</span><Zap size={17} fill="currentColor" /></span>)}
        </div>
      </div>

      <section className="border-b border-white/10 bg-[#08111f] py-7" aria-label="Token evidence readout" data-testid="section-token-evidence-readout">
        <div className="section-wrap">
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-4 sm:flex-row sm:items-end">
            <div>
              <p className="mono text-[9px] text-[#67c7ff]">Public evidence readout</p>
              <h2 className="mt-2 text-xl text-[#f7f8ff]">What the current snapshot can—and cannot—prove.</h2>
            </div>
            <a href="#file" className="mono text-[9px] text-[#ddff3f] hover:underline">Open the full token file <ArrowDownRight size={13} className="inline" /></a>
          </div>
          <div className="mt-4 grid gap-2 md:grid-cols-3">
            {tokenEvidence.map((item) => (
              <div key={item.label} className="border border-white/10 bg-[#0d1c2b] p-4" data-testid={`readout-${item.label.toLowerCase().replaceAll(' ', '-')}`}>
                <div className="flex items-center justify-between gap-3">
                  <span className="mono text-[8px]" style={{ color: item.color }}>{item.label}</span>
                  <span className="mono text-[8px] text-[#73878b]">PUBLIC READ</span>
                </div>
                <p className="mt-2 text-lg text-[#f7f8ff]">{item.status}</p>
                <p className="mt-2 text-[10px] leading-relaxed text-[#9eadaf]">{item.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="world" className="world-map scroll-mt-24 border-b border-white/10 py-20 sm:py-24" data-testid="section-world-map">
        <div className="section-wrap">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="mono text-[10px] text-[#ff2dbd]">Choose your destination</p>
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
             <p className="mono text-[10px] text-[#ff6955]">Enter the open world</p>
             <h2 className="display mt-4 text-7xl leading-[.82] text-[#f5efd9] sm:text-8xl">WELCOME<br /><span className="text-[#74d5e8]">TO THE</span><br />JASON WORLD.</h2>
          </div>
          <div className="max-w-[620px]">
             <p className="text-2xl leading-tight text-[#f5efd9] sm:text-4xl">GTA energy. Sui speed. A game-layer NFT with a reason to play.</p>
             <p className="mt-7 text-sm leading-relaxed text-[#9eadaf]">$JASON brings open-world chaos, crew culture, and on-chain ownership to Sui. The JASON NFT is designed as a future game credential: a Sui-verifiable pass for Q5 missions, holder progression, and game-linked rewards once the official activation gate is live.</p>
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
            <p className="mono text-[10px] text-[#ff6955]">The driver</p>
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
            <p className="mono text-[10px] text-[#74d5e8]">Evidence locker</p>
            <h2 className="display mt-4 text-7xl leading-[.82] text-[#f5efd9] sm:text-8xl">THE<br /><span className="text-[#ff6955]">JASON</span><br />FILE.</h2>
             <p className="mt-7 max-w-sm text-sm leading-relaxed text-[#9eadaf]">A public token file for market context, ownership facts, and the questions that still need proof. Live-looking numbers are labeled as a snapshot; unknowns stay unknown.</p>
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
               <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">CA</span><strong className="max-w-[250px] break-all text-right text-sm text-[#f5efd9]" title={contractAddress}>{contractAddress}</strong></div>
              <div className="file-row flex items-center justify-between gap-4 py-5"><span className="mono text-[10px] text-[#73878b]">Status</span><strong className="text-right text-sm text-[#ddff3f]">LIVE / {marketSnapshot.curveProgress} curve progress</strong></div>
              <div className="mt-5 border border-[#67c7ff]/25 bg-[#67c7ff]/[.04] p-4" data-testid="panel-market-snapshot">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="mono text-[9px] text-[#67c7ff]">MARKET SNAPSHOT / RECHECK BEFORE TRADING</span>
                  <span className="mono text-[8px] text-[#73878b]">{marketSnapshot.venue}</span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ['Price', marketSnapshot.price],
                    ['Market cap', marketSnapshot.marketCap],
                    ['Volume', marketSnapshot.volume],
                    ['Trades', marketSnapshot.tradeHistory],
                  ].map(([label, value]) => (
                    <div key={label} className="border border-white/10 bg-white/[.03] p-3">
                      <span className="mono text-[8px] text-[#73878b]">{label}</span>
                      <p className="mt-2 text-sm text-[#f7f8ff]">{value}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-[10px] leading-relaxed text-[#73878b]">Displayed values are a launch snapshot, not a price guarantee or a substitute for checking the linked venue.</p>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3" data-testid="panel-token-evidence-status">
                {tokenEvidence.map((item) => (
                  <div key={item.label} className="border border-white/10 bg-[#08111f] p-4">
                    <span className="mono text-[8px]" style={{ color: item.color }}>{item.label}</span>
                    <p className="mt-2 text-sm font-semibold text-[#f7f8ff]">{item.status}</p>
                    <p className="mt-3 text-[10px] leading-relaxed text-[#9eadaf]">{item.copy}</p>
                  </div>
                ))}
              </div>
             <a href={suiPumpUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('file_suipump_click')} className="lime-button mt-7 flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-open-sui-pump">
               View launch venue <ArrowUpRight size={15} />
             </a>
               <p className="mt-3 text-center text-xs leading-relaxed text-[#73878b]" data-testid="status-contract">Snapshot source: the linked public token page. Dev-sale, bundle, and lock labels are deliberately not inferred from this snapshot; verify the full token identifier and current data before trading.</p>
          </div>
        </div>
      </section>

      <section id="nft" className="utility-section scroll-mt-24 relative overflow-hidden border-b border-white/10 py-24 sm:py-32">
        <div className="utility-grid absolute inset-0 -z-10 opacity-50" />
        <div className="utility-bloom utility-bloom-pink absolute -right-32 top-20 -z-10 h-80 w-80 rounded-full" />
        <div className="utility-bloom utility-bloom-blue absolute -left-40 bottom-0 -z-10 h-96 w-96 rounded-full" />
        <div className="section-wrap grid gap-12 lg:grid-cols-[.82fr_1.18fr] lg:items-center lg:gap-24">
          <div>
             <p className="mono text-[10px] text-[#ff2dbd]">Q5 utility / activation pending</p>
            <h2 className="display mt-4 text-7xl leading-[.78] text-[#f7f8ff] sm:text-8xl">NOT A<br /><span className="text-[#ff2dbd]">JPEG.</span><br /><span className="text-[#67c7ff]">YOUR KEY<br />TO Q5.</span></h2>
             <div className="mt-8 flex items-center gap-3"><span className="planned-pip h-2 w-2 rounded-full bg-[#ff2dbd]" /><span className="mono text-[10px] text-[#c7cbe1]">GTA 6 release + official JASON/Q5 activation</span></div>
          </div>
             <div className="utility-pass border border-[#67c7ff]/35 bg-[#0b1230]/90 p-5 sm:p-8">
            <div className="flex items-start justify-between gap-5 border-b border-white/10 pb-6">
              <div className="flex items-center gap-4">
                <div className="utility-mini-logo h-16 w-16 shrink-0 overflow-hidden rounded-full border border-[#ff2dbd]/70">
                  <img src={jasonLogo} alt="JASON NFT utility pass mark" className="h-full w-full object-cover" data-testid="img-nft-logo" />
                </div>
                <div>
                  <span className="mono block text-[9px] text-[#67c7ff]">JASON NFT / Q5</span>
                   <span className="mt-1 block text-xs font-semibold text-[#f7f8ff]">Activation pending</span>
                </div>
              </div>
                 <span className="utility-ticket-mark display hidden text-3xl text-[#ff2dbd] sm:block">PASS / Q5</span>
            </div>
             <p className="mt-7 max-w-xl text-2xl leading-[1.05] text-[#f7f8ff] sm:text-4xl">THE PASS ACTIVATES WITH THE GTA 6 ERA.</p>
             <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#a8b2d0]">The JASON NFT can be used after the official GTA 6 release and the separate JASON/Q5 activation announcement. Until both signals are live, the NFT is not an active game credential. Community rewards are live now on Mission Control and do not require an NFT.</p>
            <div className="mt-8 grid gap-3 sm:grid-cols-3">
               <div className="utility-detail border border-white/10 p-4 transition-transform duration-200 hover:-translate-y-1" data-testid="card-nft-coming-soon"><span className="mono text-[9px] text-[#ff2dbd]">Before release</span><p className="mt-4 text-sm leading-snug text-[#f7f8ff]">Watch the official channels. The NFT is not usable in the game yet.</p></div>
               <div className="utility-detail border border-white/10 p-4 transition-transform duration-200 hover:-translate-y-1" data-testid="card-nft-upcoming"><span className="mono text-[9px] text-[#67c7ff]">Activation</span><p className="mt-4 text-sm leading-snug text-[#f7f8ff]">After GTA 6 releases, wait for the official JASON/Q5 activation signal.</p></div>
               <div className="utility-detail border border-white/10 p-4 transition-transform duration-200 hover:-translate-y-1" data-testid="card-nft-details"><span className="mono text-[9px] text-[#f7f8ff]">Holder access</span><p className="mt-4 text-sm leading-snug text-[#f7f8ff]">Connect the holding Sui wallet to verify ownership and enter Q5.</p></div>
            </div>
            <div className="utility-note mt-7 border-l-2 border-[#ff2dbd] bg-[#ff2dbd]/[.06] p-4 text-xs leading-relaxed text-[#d8daeb]" data-testid="status-nft-utility">
               <strong className="text-[#ff2dbd]">Activation gate.</strong> NFT utility opens only after the official GTA 6 release and JASON/Q5 activation announcement. Never send funds or approve a claim before that signal.
            </div>
             <div className="mt-4 border-l-2 border-[#67c7ff] bg-[#67c7ff]/[.05] p-4 text-xs leading-relaxed text-[#d8daeb]" data-testid="status-token-lock-visibility">
               <strong className="text-[#67c7ff]">Token lock visibility.</strong> No vesting contract, lock object, or allocation schedule is returned in this public snapshot. The NFT activation gate is separate from token lock status; neither should be inferred from the other.
             </div>
            <a href={missionUrl} className="utility-live-card mt-4 flex items-center justify-between gap-4 border border-[#ddff3f]/45 bg-[#ddff3f]/[.06] p-4 transition-transform duration-200 hover:-translate-y-1" data-testid="link-nft-live-rewards">
              <span>
                <span className="mono block text-[9px] text-[#ddff3f]">LIVE NOW / COMMUNITY REWARDS</span>
                <span className="mt-2 block text-sm font-semibold text-[#f7f8ff]">Take an open run in Mission Control today.</span>
              </span>
              <ArrowUpRight className="shrink-0 text-[#ddff3f]" size={18} />
            </a>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <a href={missionUrl} className="lime-button inline-flex items-center justify-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-nft-community-rewards">
                Community rewards live <ArrowUpRight size={17} />
              </a>
              <a href="#utility-details" className="outline-button inline-flex items-center justify-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-nft-join">
                See the utility playbook <ArrowDownRight size={17} />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-white/10 bg-[#0a1724] py-20 sm:py-24">
        <div className="section-wrap">
             <div className="mb-8 flex items-end justify-between gap-5"><div><p className="mono text-[10px] text-[#74d5e8]">Street reports</p><h2 className="display mt-3 text-6xl text-[#f5efd9] sm:text-7xl">SIGHTINGS.</h2></div><span className="mono hidden text-[9px] text-[#73878b] sm:block">Community transmissions</span></div>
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

      <MemeLab />

      <section id="crew" className="scroll-mt-24 relative py-24 sm:py-32">
        <div className="section-wrap">
          <div className="mx-auto max-w-3xl text-center">
            <Sparkles className="mx-auto text-[#ddff3f]" size={24} />
            <h2 className="display mt-5 text-7xl leading-[.82] text-[#f5efd9] sm:text-9xl">WELCOME TO<br /><span className="text-[#ddff3f]">THE JASON CREW.</span></h2>
             <p className="mx-auto mt-7 max-w-lg text-sm leading-relaxed text-[#9eadaf]">No roadmap cosplay. No promises dressed as facts. Just a community, a character, and a public launch sequence you can verify.</p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
               <a href={briefUrl} target="_blank" rel="noreferrer" onClick={() => trackConversion('investor_brief_view_crew')} className="lime-button inline-flex items-center gap-3 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]" data-testid="button-crew-file">Read the brief <FileText size={16} /></a>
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
               <p className="mono text-[10px] text-[#ff2dbd]">NFT utility playbook</p>
               <h2 className="display mt-4 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">THE<br /><span className="text-[#67c7ff]">GAME KEY</span><br />EXPLAINED.</h2>
             </div>
             <div>
               <p className="max-w-2xl text-2xl leading-tight text-[#f5efd9] sm:text-4xl">Own the pass. Prove it on Sui. Play the mission. Claim what you unlock.</p>
               <p className="mt-6 max-w-2xl text-sm leading-relaxed text-[#9eadaf]">The JASON NFT is designed to connect ownership with the Q5 game layer. Sui handles the verifiable wallet credential; Q5 handles the mission experience; the holder stays in control of the wallet and the assets attached to it.</p>
             </div>
           </div>
           <div className="mt-12 grid gap-3 md:grid-cols-2">
             {[
               ['Benefits', 'What holders get', 'NFT-gated access to Q5 missions, holder-only game content, crew progression, and eligible game-linked rewards. Your NFT is the pass that unlocks the holder layer instead of sitting as a static profile image.'],
               ['Mechanics', 'How Sui connects to the game', 'Connect a Sui wallet and sign a verification message. Q5 checks the JASON NFT object on-chain, unlocks the correct missions, and records eligible completions against the connected player account. Rewards and access claims are delivered back through that wallet.'],
               ['Eligibility', 'Who can use the utility', 'Any wallet holding an eligible JASON NFT can enter the holder layer after verification. The wallet must remain connected for access and claims; transfers update eligibility because the NFT itself is the game credential.'],
               ['Activation', 'How to start playing', 'Connect the Sui wallet that holds your JASON NFT, sign the ownership check, link or create your Q5 player profile, and enter the unlocked mission hub. Complete an eligible mission, then claim the resulting reward or access item from the same wallet.'],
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
                <p className="mt-6 text-sm leading-relaxed text-[#a8b2d0]">Community rewards are live now on Mission Control. The GTA-style game lane unlocks only after the official GTA 6 release and JASON/Q5 activation. Start a community brief free, then submit proof for review; no automatic payout contract is implied.</p>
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

      <BatchTransactionLab />
      <JasonsLabs />

      <section id="mission-board" className="scroll-mt-24 border-b border-white/10 py-20 sm:py-28">
        <div className="section-wrap">
          <div className="flex flex-col justify-between gap-7 sm:flex-row sm:items-end">
            <div>
              <p className="mono text-[10px] text-[#67c7ff]">Public mission board</p>
              <h2 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">PICK YOUR<br /><span className="text-[#67c7ff]">NEXT RUN.</span></h2>
            </div>
             <p className="max-w-sm text-sm leading-relaxed text-[#9eadaf]">The community lane is activated and designed to be understandable without a wallet. Start a brief, complete the public work, submit proof, and connect a Sui wallet only when you are ready to receive a reviewed $JASON reward.</p>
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
                  <p className="mono text-[10px] text-[#67c7ff]">GTA mission lane / LOCKED</p>
               </div>
                <h2 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-8xl">GET READY<br /><span className="text-[#67c7ff]">FOR THE GAME.</span></h2>
             </div>
              <p className="max-w-lg text-sm leading-relaxed text-[#9eadaf]">The new GTA-style runs are not live yet. Get your crew, wallet, and proof workflow ready; this lane opens after the official GTA 6 release and the JASON/Q5 activation announcement.</p>
           </div>

           <div className="mt-10 grid gap-3 border border-[#67c7ff]/35 bg-[#0b1230] p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
             <div className="flex items-start gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center border border-[#67c7ff]/50 text-[#67c7ff]"><Clock3 size={20} /></span>
               <div>
                  <p className="mono text-[9px] text-[#67c7ff]">GTA 6 / ACTIVATION GATE</p>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#d8daeb]">These cards are previews, not live missions. Review the future objectives now, then wait for the GTA 6 release and the official JASON/Q5 activation before playing or approving any reward transaction.</p>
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
                ['PREPARE', 'Read the future brief', 'Know the objective and proof requirements before the GTA 6 release goes live.'],
                ['VERIFY', 'Watch the official channels', 'The JASON/Q5 activation announcement is the signal that unlocks these runs.'],
                ['PLAY LATER', 'Submit after activation', 'Complete an eligible run, then follow the published review and claim instructions.'],
             ].map(([label, title, copy]) => (
               <div key={label} className="border border-white/15 bg-[#0b1230] p-5" data-testid={`card-game-step-${label.slice(0, 2)}`}>
                 <span className="mono text-[9px] text-[#ddff3f]">{label}</span>
                 <h3 className="mt-4 text-xl text-[#f7f8ff]">{title}</h3>
                 <p className="mt-3 text-sm leading-relaxed text-[#a8b2d0]">{copy}</p>
               </div>
             ))}
           </div>

           <div className="mt-7 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-5 text-xs leading-relaxed text-[#d8daeb]" data-testid="status-game-reward-disclosure">
              <strong className="text-[#ff6955]">Readiness disclosure.</strong> This GTA/NFT lane is locked until the official GTA 6 release and JASON/Q5 activation. Reward amounts shown on preview cards are planned mission targets, subject to final rules, proof review, and a published on-chain payout contract. This page never requests seed phrases, private keys, or a transfer from you.
           </div>
         </div>
       </section>

      <section id="how-it-works" className="scroll-mt-24 border-b border-white/10 bg-[#080d24] py-20 sm:py-28">
        <div className="section-wrap">
          <div className="grid gap-12 lg:grid-cols-[.7fr_1.3fr] lg:gap-20">
            <div>
              <p className="mono text-[10px] text-[#ff2dbd]">How the world moves</p>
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
            <p className="mono text-[10px] text-[#ddff3f]">Crew activity</p>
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
                      <p className="mt-2 text-sm leading-relaxed text-[#d8daeb]">This future run is locked until the official GTA 6 release and JASON/Q5 activation. Read the brief now, keep your crew and wallet ready, and only play or submit after that announcement.</p>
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
                  <a href={`${homeUrl}#generator`} className="lime-button mt-4 inline-flex items-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-open-meme-lab">Open Meme Lab <ArrowUpRight size={14} /></a>
                </div>
              )}
             {selectedMission.status === 'SOON' && <p className="mt-6 flex items-center gap-2 text-xs text-[#73878b]"><Clock3 size={14} />This lane opens after the official GTA 6 release and JASON/Q5 activation announcement.</p>}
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
        <Route path="/token" component={TokenPage} />
        <Route path="/news" component={NewsPage} />
        <Route path="/nft" component={NftUtilityPage} />
        <Route path="/missions" component={MissionHQ} />
        <Route path="/labs" component={JasonsLabs} />
        <Route path="/casino/slots" component={JasonSlotsArcade} />
        <Route path="/casino" component={JasonCasino} />
        <Route path="/betting" component={JasonBetting} />
        <Route path="/fairness" component={FairnessExplorer} />
        <Route path="/consistency" component={ConsistencyRedirect} />
        <Route path="/admin" component={AdminPage} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function ConsistencyRedirect() {
  useEffect(() => {
    window.location.replace(`${import.meta.env.BASE_URL}fairness#sdk`);
  }, []);

  return <main className="min-h-screen bg-[#060914] p-8 text-sm text-[#8994b2]">Opening the SDK section in Fairness…</main>;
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