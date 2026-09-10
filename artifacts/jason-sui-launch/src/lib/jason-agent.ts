import type { CasinoConfig } from '@/lib/casino-config';

export type JasonDomain = 'casino' | 'betting' | 'sui' | 'gta' | 'trends' | 'missions';

export type JasonAgentReply = {
  text: string;
  sources: string[];
  domains: JasonDomain[];
  suggestions: string[];
};

type JasonContext = {
  casinoConfig: CasinoConfig;
  walletAddress?: string;
};

const domainWords: Record<JasonDomain, string[]> = {
  casino: ['casino', 'blackjack', 'dice', 'wheel', 'plinko', 'jackpot', 'house', 'wager', 'game'],
  betting: ['betting', 'sports', 'sport', 'odds', 'fixture', 'match', 'team', 'pick', 'settle'],
  sui: ['sui', 'wallet', 'move', 'object', 'transaction', 'package', 'token', 'coin', 'address', 'chain'],
  gta: ['gta', 'grand theft', 'q5', 'game', 'nft', 'release', 'mission', 'character'],
  trends: ['trend', 'trending', 'latest', 'news', 'viral', 'signal', 'update', 'now'],
  missions: ['mission', 'crew', 'run', 'reward', 'proof', 'community'],
};

const sourceByDomain: Record<JasonDomain, string[]> = {
  casino: ['Casino Move contract', 'Public House events', 'Fail-closed wager policy'],
  betting: ['ESPN fixture feed', 'JASON server settlement boundary', 'Wallet approval policy'],
  sui: ['Sui public data boundary', 'JASON token evidence readout', 'Wallet safety boundary'],
  gta: ['JASON/Q5 activation brief', 'Community mission policy', 'Official-channel disclosure'],
  trends: ['Public news feed boundary', 'Official-source policy', 'No-rumor rule'],
  missions: ['Mission Control', 'Open community lane', 'Wallet-gated reward routing'],
};

const domainLabel: Record<JasonDomain, string> = {
  casino: 'CASINO',
  betting: 'BETTING',
  sui: 'SUI',
  gta: 'GTA / Q5',
  trends: 'TRENDS',
  missions: 'MISSIONS',
};

function normalize(input: string) {
  return input.toLowerCase().replace(/[^\p{L}\p{N}$]+/gu, ' ').trim();
}

export function detectJasonDomains(input: string): JasonDomain[] {
  const value = normalize(input);
  const matches = (Object.keys(domainWords) as JasonDomain[]).filter((domain) =>
    domainWords[domain].some((word) => value.includes(word)),
  );
  return matches.length ? matches : ['sui'];
}

function walletSentence(walletAddress?: string) {
  return walletAddress
    ? `The public wallet session is ${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}. I use only that public address.`
    : 'A wallet is optional for exploration. I never ask for a seed phrase or private key.';
}

function casinoResponse(context: JasonContext) {
  return context.casinoConfig.enabled
    ? 'Casino configuration is present for the selected network, but a live House read still has to confirm object lineage, pause state, liquidity, and payout reserve before a wager is enabled.'
    : 'Casino play is correctly blocked because the browser does not have a complete published package, House, RevenueConfig, and network configuration.';
}

function responseForDomain(domain: JasonDomain, context: JasonContext, asksForRecommendation: boolean) {
  if (domain === 'casino') {
    return `${casinoResponse(context)} Sui protocol randomness produces the outcome, the House checks worst-case reserve before accepting a stake, and the fixed protocol fee is 2.5%. I can explain games and risks; I cannot choose a wager, promise a win, or sign for you.`;
  }
  if (domain === 'betting') {
    return 'Betting fixtures can be discovered from public sports data, but a fixture is not a prediction. Settlement stays server-only and fail-closed until two matching final observations are available. I will not turn a trend into financial advice or place a bet. The safest next step is to inspect the fixture, rules, and wallet approval preview separately.';
  }
  if (domain === 'gta') {
    return 'The GTA/Q5 lane is a planned game layer, not a live claim. The app can prepare missions, crew identity, NFT utility, and proof flows, but it must wait for the official release and JASON/Q5 activation signal. I will not imply an official Rockstar partnership or invent release news.';
  }
  if (domain === 'trends') {
    return 'JASON can classify official posts, community dispatches, sports fixtures, and on-chain signals, but this browser should not invent a live trend. Current trend confidence is limited to the feeds that have returned public data. Open the News feed for source-linked updates, and treat unsourced “alpha” as noise.';
  }
  if (domain === 'missions') {
    return 'Mission Control is the lowest-risk entry point: public runs are open without a wallet, proof is submitted through the published channel, and a wallet is only needed when an eligible reward route is ready. Consistent contribution builds crew reputation without promising token returns.';
  }
  const recommendation = asksForRecommendation
    ? ' My default recommendation is to verify the source, start with a public mission, and only then connect a wallet for a specific action.'
    : '';
  return `Sui is an object-based chain: a wallet controls public addresses and objects, while each transaction should be reviewed before signing. I can explain package lineage, coin types, object history, and evidence boundaries, but a public snapshot is not proof of intent or future value.${recommendation}`;
}

export function runJasonAgent(input: string, context: JasonContext): JasonAgentReply {
  const domains = detectJasonDomains(input);
  const asksForRecommendation = /\b(should|recommend|best|what do i|what can i|next|pick|where do i)\b/i.test(input);
  const passages = domains.map((domain) => responseForDomain(domain, context, asksForRecommendation));
  const crossDomainLead = domains.length > 1
    ? `You asked across ${domains.map((domain) => domainLabel[domain]).join(' + ')}. Here is the bounded read:\n\n`
    : '';
  const text = `${crossDomainLead}${passages.join('\n\n')}\n\n${walletSentence(context.walletAddress)}`;
  const suggestions = domains.includes('casino')
    ? ['Read the live House status', 'Explain blackjack settlement', 'Open Mission Control']
    : domains.includes('betting')
      ? ['Show fixture rules', 'Explain wallet approval', 'Open the public news feed']
      : domains.includes('gta')
        ? ['Show open missions', 'Explain NFT utility', 'Read the activation boundary']
        : ['Analyze the token evidence', 'Find a public mission', 'Explain a Sui object'];

  return {
    text,
    sources: [...new Set(domains.flatMap((domain) => sourceByDomain[domain]))],
    domains,
    suggestions,
  };
}