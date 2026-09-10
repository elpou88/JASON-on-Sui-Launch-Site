export type SuiTopic =
  | 'objects'
  | 'move'
  | 'ptbs'
  | 'wallets'
  | 'gas'
  | 'packages'
  | 'tokens'
  | 'security';

export type SuiExpertReply = {
  text: string;
  sources: string[];
  suggestions: string[];
  topics: SuiTopic[];
};

type KnowledgeCard = {
  topic: SuiTopic;
  label: string;
  keywords: string[];
  answer: string;
  sources: string[];
  suggestions: string[];
};

export const suiExpertTopics: Array<{ topic: SuiTopic; label: string; detail: string }> = [
  { topic: 'objects', label: 'OBJECT MODEL', detail: 'owned, shared, immutable, versioned' },
  { topic: 'move', label: 'MOVE', detail: 'modules, abilities, capabilities' },
  { topic: 'ptbs', label: 'PTBs', detail: 'compose, simulate, then sign' },
  { topic: 'wallets', label: 'WALLETS', detail: 'public control, no custody' },
  { topic: 'gas', label: 'GAS + COINS', detail: 'SUI coins, budgets, sponsored flow' },
  { topic: 'packages', label: 'PACKAGES', detail: 'published IDs, upgrades, lineage' },
];

const knowledgeCards: KnowledgeCard[] = [
  {
    topic: 'objects',
    label: 'OBJECT MODEL',
    keywords: ['object', 'shared', 'owned', 'immutable', 'version', 'dynamic field', 'kiosk', 'nft'],
    answer: 'Sui is object-centric. Assets and application state are represented as typed objects with an ID, version, digest, owner, and type. Owned objects can usually be used by their owner without consensus ordering; shared objects require shared-state coordination; immutable objects can be read but not mutated. A safe answer always checks the object type and current version instead of trusting an ID alone.',
    sources: ['Sui object model', 'Object type and version check', 'Local Sui safety curriculum'],
    suggestions: ['Explain owned versus shared objects', 'How do I verify an object type?', 'Explain Sui dynamic fields'],
  },
  {
    topic: 'move',
    label: 'MOVE',
    keywords: ['move', 'module', 'ability', 'capability', 'resource', 'struct', 'entry function', 'abort'],
    answer: 'Move models resources as typed values with abilities that control copying, dropping, storing, and key ownership. Modules define the rules; entry functions expose transactions; capabilities represent authority and should be tracked like sensitive objects. When reading a Move package, inspect the published module ABI, type parameters, abort conditions, and capability flow before trusting a UI description.',
    sources: ['Move resource model', 'Published module ABI', 'Capability ownership boundary'],
    suggestions: ['Explain Move abilities', 'How do I read a Move entry function?', 'What is a capability object?'],
  },
  {
    topic: 'ptbs',
    label: 'PROGRAMMABLE TRANSACTIONS',
    keywords: ['ptb', 'programmable transaction', 'transaction block', 'command', 'split coin', 'merge coin', 'transfer'],
    answer: 'A programmable transaction block composes commands such as split coin, merge coin, move call, publish, and transfer. The important safety sequence is: resolve current object types, build the smallest intended block, dry-run or inspect it, review the wallet preview, then sign only with the connected account. JASON can explain a PTB; it never signs one or silently reconstructs guessed objects.',
    sources: ['Programmable transaction model', 'Dry-run boundary', 'Wallet approval preview'],
    suggestions: ['Explain a PTB step by step', 'Why should I dry-run first?', 'How do coin split and merge work?'],
  },
  {
    topic: 'wallets',
    label: 'WALLET SAFETY',
    keywords: ['wallet', 'sign', 'signature', 'seed', 'private key', 'address', 'account', 'zklogin', 'sponsor'],
    answer: 'A Sui wallet proves control of a public address only when the user approves a signature. It does not prove that a package is safe, a token has value, or a reward is guaranteed. JASON uses public wallet context only, keeps signing in the wallet, and refuses seed phrases, private keys, blind signing, and custody.',
    sources: ['Public wallet session', 'No-custody policy', 'Transaction approval boundary'],
    suggestions: ['What does my wallet prove?', 'How do I review a wallet approval?', 'Explain sponsored transactions'],
  },
  {
    topic: 'gas',
    label: 'GAS + COINS',
    keywords: ['gas', 'mist', 'sui coin', 'coin balance', 'budget', 'fee', 'rebate', 'balance'],
    answer: 'SUI is used for gas and is held in coin objects. A transaction needs a valid gas payment and a budget high enough for execution; coin selection, splitting, and merging can change the objects returned by a transaction. Never treat a displayed balance as spendable after another pending transaction, and always re-read balance and gas requirements before signing a financial action.',
    sources: ['SUI coin object model', 'Gas budget boundary', 'Fresh balance read'],
    suggestions: ['Explain gas budgets', 'How do Sui coin objects work?', 'Why did my coin object change?'],
  },
  {
    topic: 'packages',
    label: 'PACKAGE LINEAGE',
    keywords: ['package', 'published', 'upgrade', 'upgradecap', 'lineage', 'abi', 'module address', 'contract'],
    answer: 'A Move package ID is part of the evidence, not the whole proof. Verify the live published package, module and entrypoint ABI, package lineage, upgrade authority, and object types before building a wallet call. An upgraded package can expose newer code while objects still carry an earlier package address in their type lineage, so current and original IDs must not be mixed casually.',
    sources: ['Published package ABI', 'Package lineage check', 'Upgrade authority boundary'],
    suggestions: ['How do I verify a package?', 'Explain package upgrades', 'What is an UpgradeCap?'],
  },
  {
    topic: 'tokens',
    label: 'TOKENS + EVIDENCE',
    keywords: ['token', 'coin type', 'supply', 'treasury', 'price', 'market cap', 'liquidity', 'decimals'],
    answer: 'A token claim needs a fully qualified coin type, published package evidence, metadata, supply controls, holder distribution, liquidity context, and a current source. Price, curve progress, or a social post cannot prove safety or future value. JASON separates what the chain shows from what a team claims and will label missing evidence instead of filling the gap with hype.',
    sources: ['Fully qualified coin type', 'Token evidence boundary', 'No-price-promise policy'],
    suggestions: ['Audit a token claim', 'What proves a coin type?', 'Explain supply controls'],
  },
  {
    topic: 'security',
    label: 'SECURITY REVIEW',
    keywords: ['safe', 'security', 'audit', 'scam', 'risk', 'verify', 'exploit', 'trust'],
    answer: 'A useful Sui safety review is layered: confirm the network, package and ABI, object types and versions, ownership and capabilities, pause and reserve state, transaction effects, and the wallet approval preview. An audit badge or verified social account is only one signal. If any required read is stale, missing, or contradictory, the safe result is to stop and explain what is unknown.',
    sources: ['Layered Sui safety checklist', 'Fresh object read', 'Fail-closed action policy'],
    suggestions: ['Run a Sui safety checklist', 'What should I verify before signing?', 'Explain stale object reads'],
  },
];

function normalize(input: string) {
  return input.toLowerCase().replace(/[^\p{L}\p{N}$]+/gu, ' ').trim();
}

function scoreCard(value: string, card: KnowledgeCard) {
  return card.keywords.reduce((score, keyword) => score + (value.includes(keyword) ? (keyword.includes(' ') ? 3 : 1) : 0), 0);
}

export function detectSuiTopics(input: string): SuiTopic[] {
  const value = normalize(input);
  const ranked = knowledgeCards
    .map((card) => ({ card, score: scoreCard(value, card) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked.slice(0, 3).map(({ card }) => card.topic);
}

export function buildSuiExpertReply(input: string, asksForRecommendation: boolean): SuiExpertReply {
  const topics = detectSuiTopics(input);
  const selected = topics.length
    ? topics.map((topic) => knowledgeCards.find((card) => card.topic === topic)).filter(Boolean) as KnowledgeCard[]
    : [knowledgeCards[0], knowledgeCards[2], knowledgeCards[7]];
  const recommendation = asksForRecommendation
    ? '\n\nRecommended Sui workflow: identify the network, resolve the live object and package types, simulate or inspect the transaction effects, review the wallet preview, and stop if any read is stale or contradictory.'
    : '';

  return {
    text: `${selected.map((card) => `${card.label}: ${card.answer}`).join('\n\n')}${recommendation}`,
    sources: [...new Set(selected.flatMap((card) => card.sources))],
    suggestions: [...new Set(selected.flatMap((card) => card.suggestions))].slice(0, 4),
    topics,
  };
}