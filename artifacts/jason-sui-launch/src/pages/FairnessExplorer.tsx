import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  Fingerprint,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { loadCasinoConfig } from '@/lib/casino-config';
import { loadJasonSlotsConfig } from '@/lib/jason-slots-config';
import { jasonSportsConfig } from '@/lib/jason-sports-config';
import { casinoGameName, formatCasinoHistoryOutcome } from '@/lib/house-game-rules';
import ConsistencySection from '@/pages/ConsistencyPage';
import './fairness-explorer.css';

const casinoConfig = loadCasinoConfig();
const slotsConfig = loadJasonSlotsConfig();
const SUI_COIN_TYPE = '0x2::sui::SUI';
const FAIRNESS_REFRESH_INTERVAL_MS = 30_000;
const GRAPHQL_URLS = {
  mainnet: 'https://graphql.mainnet.sui.io/graphql',
  testnet: 'https://graphql.testnet.sui.io/graphql',
  devnet: 'https://graphql.devnet.sui.io/graphql',
} as const;

type Network = keyof typeof GRAPHQL_URLS;
type ChainEvent = {
  type: string;
  json: Record<string, unknown>;
  digest: string;
  sender: string;
  timestamp: string | null;
  balances: Array<{ type: string; amount: string }>;
};
type RoundReceipt = {
  id: string;
  kind: 'casino' | 'slots' | 'sports';
  game: string;
  round: string;
  player: string;
  stake: string;
  payout: string;
  outcome: string;
  won: boolean;
  txDigest: string;
  eventType: string;
  eventJson: Record<string, unknown>;
  timestamp: string | null;
  token: string;
  decimals: number;
  stakeKnown: boolean;
  commitmentId?: string;
  commitDigest?: string;
  payoutId?: string;
  claimDigest?: string;
  verification?: 'verified' | 'failed';
  verificationMessage?: string;
  participants: string[];
  fee?: string;
  status: 'settled' | 'awaiting-result' | 'expired' | 'open' | 'matched' | 'closed' | 'unlinked';
  evidence: Array<{ digest: string; type: string; json: Record<string, unknown> }>;
};
type ModuleEventSource = {
  key: string;
  module: 'casino' | 'slots' | 'sports' | 'poker';
  packageId: string;
  kind: RoundReceipt['kind'];
  olderCursor: string | null;
  hasOlderEvents: boolean;
  events: ChainEvent[];
};
type GraphqlPayload<T> = { data?: T; errors?: Array<{ message?: string }> };

function chainEventKey(event: ChainEvent) {
  return `${event.digest}:${event.type}:${canonical(event.json)}`;
}

const slotGames = ['Neon Afterburn', 'Tidal Vault', 'Sunforge Reels', 'Chronodrift', 'Jadefire Fortune'];

function normalizeId(value: unknown) {
  const raw = String(value ?? '').trim().toLowerCase().replace(/^0x/, '');
  return /^[0-9a-f]+$/.test(raw) ? `0x${raw.padStart(64, '0')}` : raw;
}

function scalar(value: unknown) {
  if (value && typeof value === 'object' && 'bytes' in value) return String((value as { bytes: unknown }).bytes);
  return String(value ?? '');
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function amountText(raw: string, decimals: number, maximumFractionDigits = 4) {
  try {
    const value = BigInt(raw);
    const scale = 10n ** BigInt(decimals);
    const whole = value / scale;
    const remainder = value % scale;
    if (!decimals) return whole.toLocaleString('en-US');
    const fractional = remainder.toString().padStart(decimals, '0').slice(0, maximumFractionDigits).replace(/0+$/, '');
    return `${whole.toLocaleString('en-US')}${fractional ? `.${fractional}` : ''}`;
  } catch {
    return '—';
  }
}

function eventType(event: ChainEvent) {
  return event.type.split('::').at(-1) || '';
}

function matchingPackage(type: string, packageIds: string[]) {
  const eventPackage = type.split('::')[0];
  return packageIds.some((id) => normalizeId(id) === normalizeId(eventPackage));
}

function amountToken(type: string, preferredJasonType?: string) {
  if (normalizeId(type) === normalizeId(SUI_COIN_TYPE)) return { token: 'SUI', decimals: 9 };
  if (preferredJasonType && normalizeId(type) === normalizeId(preferredJasonType)) return { token: '$SBR', decimals: 6 };
  if (type.toLowerCase().includes('::suipump::suipump')) return { token: '$SBR', decimals: 6 };
  return { token: 'TOKEN UNITS', decimals: 0 };
}

function roundCoin(event: ChainEvent, preferredJasonType: string) {
  const types = event.balances.map((balance) => balance.type);
  const jasonType = types.find((type) => normalizeId(type) === normalizeId(preferredJasonType));
  const suiType = types.find((type) => normalizeId(type) === normalizeId(SUI_COIN_TYPE));
  const selected = jasonType || suiType || types.find((type) => type !== '');
  return selected ? amountToken(selected, preferredJasonType) : { token: 'RAW UNITS', decimals: 0 };
}

function gameName(kind: RoundReceipt['kind'], code: unknown) {
  if (kind === 'sports') return 'Sports Bet';
  const index = Number(scalar(code));
  return kind === 'slots'
    ? slotGames[index] || `Game ${Number.isFinite(index) ? index : '?'}`
    : casinoGameName(code);
}

function eventReceipt(event: ChainEvent, kind: RoundReceipt['kind'], preferredJasonType: string): RoundReceipt | null {
  const name = eventType(event);
  const data = event.json;
  const round = scalar(data.round);
  const player = scalar(data.player);
  const stake = scalar(data.stake);
  const payout = scalar(data.payout ?? 0);
  if (!event.digest || !round || !player || !stake) return null;
  const status = name.includes('ExpiredEvent') ? 'expired' : 'settled';

  const coin = roundCoin(event, preferredJasonType);
  return {
    id: `${kind}:${event.digest}:${round}:${player}`,
    kind,
    game: gameName(kind, data.game),
    round,
    player,
    stake,
    payout,
    outcome: scalar(data.outcome),
    won: data.won === true || data.won === 'true',
    txDigest: event.digest,
    eventType: event.type,
    eventJson: data,
    timestamp: event.timestamp,
    token: coin.token,
    decimals: coin.decimals,
    stakeKnown: true,
    fee: data.fee === undefined ? undefined : scalar(data.fee),
    participants: [player],
    status,
    evidence: [{ digest: event.digest, type: event.type, json: data }],
  };
}

function commitmentReceipt(event: ChainEvent, kind: 'casino' | 'slots', preferredJasonType: string): RoundReceipt | null {
  const commitmentId = scalar(event.json.commitment_id);
  const player = scalar(event.json.player);
  const stake = scalar(event.json.stake);
  if (!event.digest || !commitmentId || !player || !stake) return null;
  const coin = roundCoin(event, preferredJasonType);
  return {
    id: `${kind}:commitment:${normalizeId(commitmentId)}`,
    kind,
    game: gameName(kind, event.json.game),
    round: commitmentId,
    player,
    stake,
    payout: '0',
    outcome: '—',
    won: false,
    txDigest: event.digest,
    eventType: event.type,
    eventJson: event.json,
    timestamp: event.timestamp,
    token: coin.token,
    decimals: coin.decimals,
    stakeKnown: true,
    commitmentId,
    commitDigest: event.digest,
    participants: [player],
    status: kind === 'slots' ? 'unlinked' : 'awaiting-result',
    evidence: [{ digest: event.digest, type: event.type, json: event.json }],
  };
}

async function queryGraphql<T>(network: Network, query: string, variables: Record<string, unknown> = {}) {
  const response = await fetch(GRAPHQL_URLS[network], {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const payload = await response.json() as GraphqlPayload<T>;
  if (!response.ok || payload.errors?.length) {
    throw new Error(payload.errors?.map((error) => error.message).filter(Boolean).join('; ') || `Sui GraphQL returned ${response.status}.`);
  }
  if (!payload.data) throw new Error('Sui GraphQL returned an empty response.');
  return payload.data;
}

const moduleEventsQuery = `
  query FairnessModuleEvents($module: String!, $before: String) {
    events(last: 50, before: $before, filter: { module: $module }) {
      pageInfo { hasPreviousPage startCursor }
      nodes {
        contents { type { repr } json }
        sender { address }
        timestamp
        transaction {
          digest
          effects {
            balanceChanges(first: 20) {
              nodes { amount coinType { repr } }
            }
          }
        }
      }
    }
  }
`;

const transactionEventsQuery = `
  query VerifyRound($digest: String!) {
    transaction(digest: $digest) {
      digest
      events(first: 50) {
        nodes { contents { type { repr } json } }
      }
    }
  }
`;

const latestObjectActivityQuery = `
  query PayoutActivity($object: SuiAddress!) {
    transactions(first: 3, filter: { affectedObject: $object }) {
      nodes { digest }
    }
  }
`;

type RawGraphqlEvent = {
  contents?: { type?: { repr?: string }; json?: unknown };
  sender?: { address?: string } | null;
  timestamp?: string | null;
  transaction?: {
    digest?: string;
    effects?: {
      balanceChanges?: { nodes?: Array<{ amount?: string; coinType?: { repr?: string } | null }> } | null;
    } | null;
  } | null;
};

async function loadModuleEvents(network: Network, packageId: string, module: string, before: string | null = null) {
  const data = await queryGraphql<{
    events?: {
      pageInfo?: { hasPreviousPage?: boolean; startCursor?: string | null } | null;
      nodes?: RawGraphqlEvent[];
    } | null;
  }>(network, moduleEventsQuery, { module: `${packageId}::${module}`, before });
  const events = (data.events?.nodes || []).flatMap((raw) => {
    const json = raw.contents?.json;
    const type = raw.contents?.type?.repr || '';
    const digest = raw.transaction?.digest || '';
    if (!json || typeof json !== 'object' || !type || !digest) return [];
    return [{
      type,
      json: json as Record<string, unknown>,
      digest,
      sender: raw.sender?.address || '',
      timestamp: raw.timestamp || null,
      balances: (raw.transaction?.effects?.balanceChanges?.nodes || []).flatMap((balance) => (
        balance.coinType?.repr ? [{ type: balance.coinType.repr, amount: balance.amount || '0' }] : []
      )),
    }];
  });
  return {
    events,
    olderCursor: data.events?.pageInfo?.startCursor || null,
    hasOlderEvents: data.events?.pageInfo?.hasPreviousPage === true,
  };
}

function withRelatedEvents(receipts: RoundReceipt[], events: ChainEvent[]) {
  const casinoCommitByObject = new Map<string, ChainEvent>();
  const payoutByRound = new Map<string, ChainEvent>();
  const slotCommitByObject = new Map<string, ChainEvent>();
  const feeByRound = new Map<string, ChainEvent>();
  for (const event of events) {
    const name = eventType(event);
    const objectId = scalar(event.json.commitment_id);
    if (name === 'RoundCommittedEvent' && objectId) casinoCommitByObject.set(normalizeId(objectId), event);
    if (name === 'SlotRoundCommittedEvent' && objectId) slotCommitByObject.set(normalizeId(objectId), event);
    if (name === 'RevenueEvent') {
      feeByRound.set(`${event.digest}:${scalar(event.json.round)}:${normalizeId(event.json.player)}`, event);
    }
    if (name === 'RoundPayoutCreatedEvent' || name === 'SlotPayoutCreatedEvent') {
      const key = `${name.startsWith('Slot') ? 'slots' : 'casino'}:${event.digest}:${scalar(event.json.round)}:${normalizeId(event.json.player)}`;
      payoutByRound.set(key, event);
    }
  }
  return receipts.map((receipt) => {
    const commitmentId = scalar(receipt.eventJson.commitment_id);
    const commitEvent = commitmentId
      ? (receipt.kind === 'slots' ? slotCommitByObject : casinoCommitByObject).get(normalizeId(commitmentId))
      : undefined;
    const payoutEvent = payoutByRound.get(`${receipt.kind}:${receipt.txDigest}:${receipt.round}:${normalizeId(receipt.player)}`);
    const feeEvent = feeByRound.get(`${receipt.txDigest}:${receipt.round}:${normalizeId(receipt.player)}`);
    return {
      ...receipt,
      commitmentId: commitmentId || undefined,
      commitDigest: commitEvent?.digest || receipt.commitDigest,
      payoutId: payoutEvent ? scalar(payoutEvent.json.payout_id) : undefined,
      fee: receipt.fee || (feeEvent ? scalar(feeEvent.json.fee) : undefined),
      evidence: [
        ...(commitEvent ? [{ digest: commitEvent.digest, type: commitEvent.type, json: commitEvent.json }] : []),
        ...receipt.evidence,
        ...(feeEvent ? [{ digest: feeEvent.digest, type: feeEvent.type, json: feeEvent.json }] : []),
        ...(payoutEvent ? [{ digest: payoutEvent.digest, type: payoutEvent.type, json: payoutEvent.json }] : []),
      ],
    };
  });
}

function receiptsFromSources(sources: ModuleEventSource[], preferredJasonType: string) {
  const receipts: RoundReceipt[] = [];
  for (const source of sources) {
    const packageEvents = source.events.filter((event) => matchingPackage(event.type, [source.packageId]));
    const supported = source.module === 'poker'
      ? new Set(['PokerSettlementEvent', 'PokerTableJoinedEvent', 'PokerTableStartedEvent', 'PokerActionEvent'])
      : source.kind === 'casino'
      ? new Set(['PlayEvent', 'RoundRevealedEvent', 'RoundCommittedEvent', 'RoundPayoutCreatedEvent', 'RoundExpiredEvent', 'RevenueEvent', 'BlackjackOpenedEvent', 'BlackjackActionEvent', 'BlackjackSettledEvent', 'BlackjackSettlementCardsEvent'])
      : source.kind === 'slots'
        ? new Set(['SlotRoundEvent', 'SlotRoundCommittedEvent', 'SlotPayoutCreatedEvent', 'SlotRoundExpiredEvent'])
      : new Set(['OfferCreatedEvent', 'OfferAcceptedEvent', 'OfferSettledEvent', 'OfferCancelledEvent', 'OfferExpiredEvent']);
    const filtered = packageEvents.filter((event) => supported.has(eventType(event)));
    if (source.kind !== 'sports' && source.module !== 'poker') {
      const games = filtered
        .filter((event) => source.kind === 'slots'
          ? eventType(event) === 'SlotRoundEvent' || eventType(event) === 'SlotRoundExpiredEvent'
          : eventType(event) === 'RoundRevealedEvent' || eventType(event) === 'PlayEvent' || eventType(event) === 'RoundExpiredEvent' || eventType(event) === 'BlackjackSettledEvent')
        .map((event) => eventReceipt(event, source.kind, preferredJasonType))
        .filter((receipt): receipt is RoundReceipt => receipt !== null);
      const withLinks = withRelatedEvents(games.map((receipt) => {
        if (receipt.eventType.split('::').at(-1) !== 'BlackjackSettledEvent') return receipt;
        const sessionId = scalar(receipt.eventJson.session_id);
        const sessionEvents = filtered.filter((event) => (
          ['BlackjackOpenedEvent', 'BlackjackActionEvent', 'BlackjackSettlementCardsEvent'].includes(eventType(event))
          && normalizeId(scalar(event.json.session_id)) === normalizeId(sessionId)
        ));
        const opened = sessionEvents.find((event) => eventType(event) === 'BlackjackOpenedEvent');
        return {
          ...receipt,
          game: 'Blackjack',
          outcome: `result ${receipt.eventJson.result}; player ${receipt.eventJson.player_total}; dealer ${receipt.eventJson.dealer_total}`,
          commitDigest: opened?.digest,
          evidence: [
            ...sessionEvents.filter((event) => eventType(event) !== 'BlackjackSettlementCardsEvent')
              .map((event) => ({ digest: event.digest, type: event.type, json: event.json })),
            ...receipt.evidence,
            ...sessionEvents.filter((event) => eventType(event) === 'BlackjackSettlementCardsEvent')
              .map((event) => ({ digest: event.digest, type: event.type, json: event.json })),
          ],
        };
      }), filtered);
      receipts.push(...withLinks);
      const finalizedCommitments = new Set(filtered
        .filter((event) => source.kind === 'casino'
          ? ['RoundRevealedEvent', 'RoundExpiredEvent'].includes(eventType(event))
          : eventType(event) === 'SlotRoundExpiredEvent')
        .map((event) => normalizeId(scalar(event.json.commitment_id))));
      const commitEventName = source.kind === 'casino' ? 'RoundCommittedEvent' : 'SlotRoundCommittedEvent';
      const commitKind = source.kind === 'slots' ? 'slots' : 'casino';
      receipts.push(...filtered
        .filter((event) => eventType(event) === commitEventName)
        .filter((event) => !finalizedCommitments.has(normalizeId(scalar(event.json.commitment_id))))
        .map((event) => commitmentReceipt(event, commitKind, preferredJasonType))
        .filter((receipt): receipt is RoundReceipt => receipt !== null));
      continue;
    }

    if (source.module === 'poker') {
      for (const event of filtered.filter((entry) => eventType(entry) === 'PokerSettlementEvent')) {
        const tableId = scalar(event.json.table_id);
        const player = scalar(event.json.player);
        const roundNumber = scalar(event.json.round);
        if (!tableId || !player || !roundNumber || !event.digest) continue;
        const sameHand = (candidate: ChainEvent) => (
          normalizeId(scalar(candidate.json.table_id)) === normalizeId(tableId)
          && scalar(candidate.json.round) === roundNumber
        );
        const joinEvent = filtered.find((candidate) => (
          eventType(candidate) === 'PokerTableJoinedEvent'
          && sameHand(candidate)
          && scalar(candidate.json.seat) === scalar(event.json.seat)
          && normalizeId(scalar(candidate.json.player)) === normalizeId(player)
        ));
        const handEvents = filtered.filter((candidate) => (
          sameHand(candidate)
          && (eventType(candidate) === 'PokerTableStartedEvent'
            || eventType(candidate) === 'PokerActionEvent' && normalizeId(scalar(candidate.json.player)) === normalizeId(player))
        ));
        const coin = roundCoin(joinEvent || event, preferredJasonType);
        receipts.push({
          id: `poker:${normalizeId(tableId)}:${roundNumber}:${scalar(event.json.seat)}`,
          kind: 'casino',
          game: 'Poker',
          round: `${tableId}:${roundNumber}:${scalar(event.json.seat)}`,
          player,
          stake: scalar(joinEvent?.json.buy_in ?? 0),
          payout: scalar(event.json.payout ?? 0),
          outcome: `hand score ${scalar(event.json.hand_score)}${event.json.folded === true ? ' · folded' : ''}`,
          won: BigInt(scalar(event.json.payout ?? 0)) > 0n,
          txDigest: event.digest,
          eventType: event.type,
          eventJson: event.json,
          timestamp: event.timestamp,
          token: coin.token,
          decimals: coin.decimals,
          stakeKnown: Boolean(joinEvent),
          commitDigest: joinEvent?.digest,
          fee: scalar(event.json.fee),
          participants: [player],
          status: 'settled',
          evidence: [
            ...(joinEvent ? [{ digest: joinEvent.digest, type: joinEvent.type, json: joinEvent.json }] : []),
            ...handEvents.map((handEvent) => ({ digest: handEvent.digest, type: handEvent.type, json: handEvent.json })),
            { digest: event.digest, type: event.type, json: event.json },
          ],
        });
      }
      continue;
    }

    const createdByOffer = new Map<string, ChainEvent>();
    const acceptedByOffer = new Map<string, ChainEvent>();
    const closedByOffer = new Map<string, ChainEvent>();
    for (const event of filtered) {
      const id = scalar(event.json.offer_id);
      if (!id) continue;
      if (eventType(event) === 'OfferCreatedEvent') createdByOffer.set(normalizeId(id), event);
      if (eventType(event) === 'OfferAcceptedEvent') acceptedByOffer.set(normalizeId(id), event);
      if (eventType(event) === 'OfferCancelledEvent' || eventType(event) === 'OfferExpiredEvent') closedByOffer.set(normalizeId(id), event);
    }
    for (const created of createdByOffer.values()) {
      const offerId = scalar(created.json.offer_id);
      const key = normalizeId(offerId);
      const accepted = acceptedByOffer.get(key);
      const closed = closedByOffer.get(key);
      const settled = filtered.find((event) => (
        eventType(event) === 'OfferSettledEvent'
        && normalizeId(scalar(event.json.offer_id)) === key
      ));
      const creator = scalar(created.json.creator);
      const taker = accepted ? scalar(accepted.json.taker) : '';
      const winner = settled ? scalar(settled.json.winner) : '';
      const makerStake = scalar(created.json.maker_stake);
      const takerStake = accepted ? scalar(accepted.json.taker_stake) : '0';
      let totalStake: string;
      try { totalStake = (BigInt(makerStake) + BigInt(takerStake)).toString(); } catch { continue; }
      const primary = settled || closed || accepted || created;
      const coin = roundCoin(created, jasonSportsConfig.jasonCoinType);
      const evidenceEvents = [created, accepted, settled || closed].filter((event): event is ChainEvent => Boolean(event));
      receipts.push({
        id: `sports:${key}`,
        kind: 'sports',
        game: 'Sports Bet',
        round: offerId,
        player: settled ? winner : creator,
        stake: totalStake,
        payout: settled ? scalar(settled.json.payout) : '0',
        outcome: settled ? scalar(settled.json.outcome) : closed ? 'Offer closed' : accepted ? 'Awaiting signed result' : 'Open offer',
        won: Boolean(settled),
        txDigest: primary.digest,
        eventType: primary.type,
        eventJson: primary.json,
        timestamp: primary.timestamp,
        token: coin.token,
        decimals: coin.decimals,
        stakeKnown: true,
        fee: settled ? scalar(settled.json.fee) : undefined,
        participants: [creator, taker].filter(Boolean),
        status: settled ? 'settled' : closed ? 'closed' : accepted ? 'matched' : 'open',
        evidence: evidenceEvents.map((event) => ({ digest: event.digest, type: event.type, json: event.json })),
      });
    }
  }
  const unique = new Map<string, RoundReceipt>();
  for (const receipt of receipts) {
    const key = receipt.kind === 'sports'
      ? receipt.id
      : `${receipt.kind}:${receipt.txDigest}:${receipt.round}:${normalizeId(receipt.player)}`;
    const previous = unique.get(key);
    if (!previous || eventType({ type: receipt.eventType } as ChainEvent) === 'RoundRevealedEvent') unique.set(key, receipt);
  }
  return [...unique.values()].sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
}

function shortId(value: string, start = 8, end = 6) {
  return value.length > start + end + 3 ? `${value.slice(0, start)}…${value.slice(-end)}` : value;
}

function formatDate(value: string | null) {
  if (!value) return 'Timestamp not indexed';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Timestamp not indexed' : new Intl.DateTimeFormat('en', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC',
  }).format(date);
}

function explorerTx(digest: string) {
  return `https://suivision.xyz/txblock/${encodeURIComponent(digest)}`;
}

function explorerObject(id: string) {
  return `https://suivision.xyz/object/${encodeURIComponent(id)}`;
}

function timeAgo(iso: string | null) {
  if (!iso) return '—';
  const date = new Date(iso).getTime();
  if (!Number.isFinite(date)) return '—';
  const minutes = Math.max(0, Math.floor((Date.now() - date) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

function receiptOutcome(round: RoundReceipt) {
  if (round.status === 'awaiting-result') return 'RESULT NOT IN LOADED EVENT PAGES';
  if (round.status === 'expired') return 'COMMITMENT EXPIRED';
  if (round.status === 'open') return 'OPEN OFFER · WAITING FOR ANOTHER PLAYER';
  if (round.status === 'matched') return 'BET MATCHED · WAITING FOR SIGNED RESULT';
  if (round.status === 'closed') return 'OFFER CLOSED · NO SETTLEMENT';
  if (round.status === 'unlinked') return 'COMMIT EVENT · SLOT RESULT ID NOT EMITTED';
  if (round.kind === 'sports') {
    const label = ['HOME', 'AWAY', 'DRAW'][Number(round.outcome)] || 'UNKNOWN';
    return `ORACLE-SIGNED RESULT · ${label} (CODE ${round.outcome})`;
  }
  if (round.game === 'Blackjack') return round.outcome.toUpperCase();
  if (round.game === 'Poker') return round.outcome.toUpperCase();
  if (round.kind === 'slots') {
    const reels = Array.isArray(round.eventJson.reels) ? round.eventJson.reels.map(scalar).join(' · ') : 'not returned';
    const lines = Array.isArray(round.eventJson.winning_lines) ? round.eventJson.winning_lines.map(scalar).join(' · ') : 'not returned';
    const bonus = scalar(round.eventJson.bonus_kind ?? 0);
    return `REELS [${reels}] · LINES [${lines}] · BONUS ${bonus}`;
  }
  if (round.kind === 'casino') return formatCasinoHistoryOutcome(round.game, round.outcome);
  return `OUTCOME CODE ${round.outcome}`;
}

function receiptEvidence(round: RoundReceipt, typeName: string) {
  return round.evidence.find((evidence) => evidence.type.split('::').at(-1) === typeName);
}

export default function FairnessExplorer() {
  const network = (casinoConfig.network || 'mainnet') as Network;
  const [rounds, setRounds] = useState<RoundReceipt[]>([]);
  const [moduleSources, setModuleSources] = useState<ModuleEventSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [search, setSearch] = useState('');
  const [gameFilter, setGameFilter] = useState('all');
  const [selectedId, setSelectedId] = useState('');
  const [verifyingId, setVerifyingId] = useState('');
  const moduleSourcesRef = useRef<ModuleEventSource[]>([]);
  const chainReadInFlightRef = useRef(false);

  const reload = useCallback(async (quiet = false) => {
    if (chainReadInFlightRef.current) return;
    chainReadInFlightRef.current = true;
    if (!quiet) setLoading(true);
    setRefreshing(true);
    setError('');
    try {
      const plans: Array<Pick<ModuleEventSource, 'key' | 'module' | 'packageId' | 'kind'>> = [];
      for (const packageId of [...new Set(casinoConfig.packageLineage)]) {
        plans.push({ key: `casino:${normalizeId(packageId)}`, module: 'casino', packageId, kind: 'casino' });
        plans.push({ key: `poker:${normalizeId(packageId)}`, module: 'poker', packageId, kind: 'casino' });
      }
      if (slotsConfig.packageId) {
        plans.push({ key: `slots:${normalizeId(slotsConfig.packageId)}`, module: 'slots', packageId: slotsConfig.packageId, kind: 'slots' });
      }
      if (jasonSportsConfig.network === network && jasonSportsConfig.packageId) {
        plans.push({ key: `sports:${normalizeId(jasonSportsConfig.packageId)}`, module: 'sports', packageId: jasonSportsConfig.packageId, kind: 'sports' });
      }
      const previousSources = moduleSourcesRef.current;
      const loadedSources = await Promise.all(plans.map(async (source) => {
        const page = await loadModuleEvents(network, source.packageId, source.module);
        const previous = previousSources.find((entry) => entry.key === source.key);
        if (!previous || previous.events.length <= 50) return { ...source, ...page };
        const recentEventKeys = new Set(page.events.map(chainEventKey));
        const olderEvents = previous.events.filter((event) => !recentEventKeys.has(chainEventKey(event)));
        return {
          ...source,
          ...page,
          events: [...page.events, ...olderEvents],
          olderCursor: previous.olderCursor,
          hasOlderEvents: previous.hasOlderEvents,
        };
      }));
      moduleSourcesRef.current = loadedSources;
      setModuleSources(loadedSources);
      const sorted = receiptsFromSources(loadedSources, casinoConfig.jasonCoinType);
      setRounds(sorted);
      setUpdatedAt(new Date());
      setSelectedId((current) => current && sorted.some((round) => round.id === current) ? current : sorted[0]?.id || '');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load on-chain round receipts.');
    } finally {
      setLoading(false);
      setRefreshing(false);
      chainReadInFlightRef.current = false;
    }
  }, [network]);

  useEffect(() => {
    document.title = 'Fairness Explorer — SuiBets Royale';
    void reload();
    const refreshWhenActive = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void reload(true);
    };
    const interval = window.setInterval(refreshWhenActive, FAIRNESS_REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', refreshWhenActive);
    window.addEventListener('focus', refreshWhenActive);
    window.addEventListener('online', refreshWhenActive);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshWhenActive);
      window.removeEventListener('focus', refreshWhenActive);
      window.removeEventListener('online', refreshWhenActive);
    };
  }, [reload]);

  async function loadOlderEvents() {
    if (loadingOlder || chainReadInFlightRef.current) return;
    chainReadInFlightRef.current = true;
    setLoadingOlder(true);
    try {
      const pages = await Promise.all(moduleSources.map(async (source) => {
        if (!source.hasOlderEvents || !source.olderCursor) return source;
        const page = await loadModuleEvents(network, source.packageId, source.module, source.olderCursor);
        return { ...source, ...page, events: [...source.events, ...page.events] };
      }));
      moduleSourcesRef.current = pages;
      setModuleSources(pages);
      const sorted = receiptsFromSources(pages, casinoConfig.jasonCoinType);
      setRounds(sorted);
      setSelectedId((current) => current && sorted.some((round) => round.id === current) ? current : sorted[0]?.id || '');
      setUpdatedAt(new Date());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load older on-chain events.');
    } finally {
      setLoadingOlder(false);
      chainReadInFlightRef.current = false;
    }
  }

  const filteredRounds = useMemo(() => rounds.filter((round) => {
    const query = search.trim().toLowerCase();
    const matchesGame = gameFilter === 'all' || round.game === gameFilter;
    const matchesSearch = !query
      || round.player.toLowerCase().includes(query)
      || round.participants.some((participant) => participant.toLowerCase().includes(query))
      || round.txDigest.toLowerCase().includes(query)
      || round.round.toLowerCase().includes(query);
    return matchesGame && matchesSearch;
  }), [rounds, search, gameFilter]);

  const selectedRound = rounds.find((round) => round.id === selectedId);
  const gameOptions = [...new Set(rounds.map((round) => round.game))].sort();
  const players = new Set(rounds.flatMap((round) => round.participants.map(normalizeId))).size;
  const casinoRounds = rounds.filter((round) => round.kind !== 'sports' && round.status === 'settled');
  const wins = casinoRounds.filter((round) => round.won).length;
  const winRate = casinoRounds.length ? Math.round((wins / casinoRounds.length) * 100) : 0;
  const tokenVolumes = rounds.reduce((map, round) => {
    if (!round.stakeKnown || round.status === 'unlinked' || round.status === 'closed' || round.token === 'RAW UNITS' || round.token === 'TOKEN UNITS') return map;
    const current = map.get(round.token) || { amount: 0n, decimals: round.decimals };
    try { current.amount += BigInt(round.stake); } catch { /* malformed records are excluded from volume */ }
    map.set(round.token, current);
    return map;
  }, new Map<string, { amount: bigint; decimals: number }>());
  const maxGameCount = Math.max(1, ...gameOptions.map((game) => rounds.filter((round) => round.game === game).length));
  const loadedEventCount = moduleSources.reduce((total, source) => total + source.events.length, 0);
  const hasOlderEvents = moduleSources.some((source) => source.hasOlderEvents);

  async function verifyRound(round: RoundReceipt) {
    if (verifyingId) return;
    setVerifyingId(round.id);
    setRounds((items) => items.map((item) => item.id === round.id ? { ...item, verification: undefined, verificationMessage: undefined } : item));
    try {
      const data = await queryGraphql<{
        transaction?: {
          digest?: string;
          events?: {
            nodes?: Array<{
              contents?: { type?: { repr?: string }; json?: unknown } | null;
            } | null> | null;
          } | null;
        } | null;
      }>(network, transactionEventsQuery, { digest: round.txDigest });
      const evidenceByDigest = new Map<string, typeof round.evidence>();
      for (const evidence of round.evidence) {
        evidenceByDigest.set(evidence.digest, [...(evidenceByDigest.get(evidence.digest) || []), evidence]);
      }
      for (const [digest, evidenceItems] of evidenceByDigest) {
        const data = digest === round.txDigest
          ? await queryGraphql<{
            transaction?: {
              digest?: string;
              events?: {
                nodes?: Array<{
                  contents?: { type?: { repr?: string }; json?: unknown } | null;
                } | null> | null;
              } | null;
            } | null;
          }>(network, transactionEventsQuery, { digest })
          : await queryGraphql<{
            transaction?: {
              digest?: string;
              events?: {
                nodes?: Array<{
                  contents?: { type?: { repr?: string }; json?: unknown } | null;
                } | null> | null;
              } | null;
            } | null;
          }>(network, transactionEventsQuery, { digest });
        const transaction = data.transaction;
        if (!transaction?.digest || transaction.digest !== digest) {
          throw new Error(`Sui did not return the referenced transaction ${shortId(digest)}.`);
        }
        const returnedEvents = transaction.events?.nodes || [];
        for (const expected of evidenceItems) {
          const matchingEvent = returnedEvents.find((entry) => (
            entry && entry.contents?.type?.repr === expected.type
            && canonical(entry.contents?.json) === canonical(expected.json)
          ));
          if (!matchingEvent) {
            throw new Error(`The exact ${expected.type.split('::').at(-1)} event was not found in ${shortId(digest)}.`);
          }
        }
      }

      let claimDigest: string | undefined;
      if (round.kind !== 'sports' && round.payoutId) {
        const activity = await queryGraphql<{ transactions?: { nodes?: Array<{ digest?: string }> } | null }>(
          network,
          latestObjectActivityQuery,
          { object: round.payoutId },
        );
        claimDigest = activity.transactions?.nodes?.find((entry) => (
          entry.digest && entry.digest !== round.txDigest
        ))?.digest;
      }
      setRounds((items) => items.map((item) => item.id === round.id
        ? { ...item, verification: 'verified', verificationMessage: round.kind === 'sports'
          ? round.status === 'settled'
            ? 'The offer, acceptance, and oracle-signed settlement events match their live Sui transactions.'
            : round.status === 'matched'
              ? 'The offer and acceptance events match their live Sui transactions. No settlement is recorded in the loaded pages yet.'
              : round.status === 'closed'
                ? 'The offer creation and closure events match their live Sui transactions.'
                : 'The offer creation event matches its live Sui transaction. No acceptance or settlement is recorded in the loaded pages yet.'
          : round.status === 'awaiting-result'
            ? 'The commitment transaction matches Sui. A result event is not included in the currently loaded pages yet.'
            : round.status === 'unlinked'
              ? 'The slot commitment event matches Sui. Its later result does not emit the same commitment ID, so the two events cannot be safely joined.'
              : 'The live Sui transaction and full round event match this receipt.', claimDigest }
        : item));
    } catch (cause) {
      setRounds((items) => items.map((item) => item.id === round.id
        ? { ...item, verification: 'failed', verificationMessage: cause instanceof Error ? cause.message : 'Round verification failed.' }
        : item));
    } finally {
      setVerifyingId('');
    }
  }

  return (
    <main className="fx-page">
      <div className="fx-glow fx-glow-one" aria-hidden="true" />
      <div className="fx-glow fx-glow-two" aria-hidden="true" />
      <header className="fx-topbar" id="top">
        <a className="fx-brand" href="/" aria-label="SuiBets Royale home">
          <span className="fx-logo-frame"><img className="fx-logo" src={`${import.meta.env.BASE_URL}suibets-royale-logo.png`} alt="" /></span>
          <span>SUIBETS ROYALE<span className="fx-brand-muted"> / FAIRNESS</span></span>
        </a>
        <nav aria-label="Fairness explorer navigation">
          <a href="/casino">CASINO</a><a className="fx-nav-active" href="/fairness">EXPLORER</a><a href="#usage">USAGE</a><a href="#sdk">SDK</a>
        </nav>
        <div className="fx-network"><i /> {network.toUpperCase()} <span>·</span> READ-ONLY</div>
      </header>

      <section className="fx-hero">
        <div className="fx-hero-copy">
          <div className="fx-kicker"><span className="fx-kicker-line" /> PUBLIC ROUND LEDGER <span className="fx-live-indicator"><i /> LIVE CHAIN DATA</span></div>
          <h1>DON’T TRUST<br />THE CASINO.<br /><em>VERIFY IT.</em></h1>
          <p>Every spin has a receipt. Follow casino rounds from wager to Sui protocol randomness, computation, result, payout, and transaction. Sports bets show their signed settlement separately.</p>
          <a className="fx-hero-button" href="#rounds">EXPLORE ROUND RECEIPTS <ArrowDownRight size={16} /></a>
          <div className="fx-hero-foot"><ShieldCheck size={14} /> Independently re-read from Sui. No wallet connection required.</div>
        </div>

        <div className="fx-flow-card">
          <div className="fx-flow-head"><span>ROUND / LIFECYCLE</span><span>ON-CHAIN TRACE</span></div>
          <div className="fx-flow">
            {[
              { number: '01', title: 'BET LOCKED', detail: 'Stake and commitment', icon: Wallet, tone: 'lime' },
              { number: '02', title: 'RANDOM SEED', detail: 'Sui protocol randomness', icon: Sparkles, tone: 'blue' },
              { number: '03', title: 'COMPUTATION', detail: 'Published Move execution', icon: Activity, tone: 'pink' },
              { number: '04', title: 'RESULT', detail: 'Recorded Move event', icon: Check, tone: 'lime' },
              { number: '05', title: 'PAYOUT', detail: 'Claim object or transfer', icon: ArrowUpRight, tone: 'blue' },
              { number: '06', title: 'TRANSACTION', detail: 'Public Sui digest', icon: Fingerprint, tone: 'pink' },
            ].map(({ number, title, detail, icon: Icon, tone }) => (
              <div className={`fx-flow-step fx-tone-${tone}`} key={number}>
                <span className="fx-flow-number">{number}</span><span className="fx-flow-icon"><Icon size={16} /></span>
                <div><strong>{title}</strong><small>{detail}</small></div><span className="fx-flow-line" />
              </div>
            ))}
          </div>
          <div className="fx-flow-note"><CircleAlert size={14} /><span>Sui’s random seed is not exposed. Sports bet results are oracle-signed, not random. Verification checks public transactions and recorded events; it does not claim to reproduce hidden randomness.</span></div>
        </div>
      </section>

      <section className="fx-usage" id="usage">
        <div className="fx-section-heading"><div><span className="fx-overline">NETWORK PULSE / RECENT INDEXED RECEIPTS</span><h2>Usage, in public.</h2></div><span className="fx-updated" aria-live="polite" title="Checks Sui every 30 seconds while this page is visible"><i /> {refreshing ? 'SYNCING' : updatedAt ? `UPDATED ${updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · AUTO 30S` : 'WAITING FOR CHAIN'}</span></div>
        <div className="fx-metrics">
          <article className="fx-metric-card"><div className="fx-metric-label">ON-CHAIN RECEIPTS <Activity size={15} /></div><strong>{loading && rounds.length === 0 ? '—' : rounds.length.toLocaleString()}</strong><span>Rounds, bets, commitments, and offers</span><small>{loadedEventCount.toLocaleString()} SOURCE EVENTS · 50 PER PAGE</small></article>
          <article className="fx-metric-card"><div className="fx-metric-label">UNIQUE PLAYERS <Wallet size={15} /></div><strong>{loading && rounds.length === 0 ? '—' : players.toLocaleString()}</strong><span>Distinct wallet addresses in this sample</span><small>RECENT INDEXED WINDOW</small></article>
          <article className="fx-metric-card fx-volume-card"><div className="fx-metric-label">WAGER VOLUME <ArrowUpRight size={15} /></div>
            {tokenVolumes.size ? [...tokenVolumes.entries()].map(([token, volume]) => <strong className="fx-volume-value" key={token}>{amountText(volume.amount.toString(), volume.decimals)} <i>{token}</i></strong>) : <strong>{loading && rounds.length === 0 ? '—' : '—'}</strong>}
            <span>Grouped by the token found in each transaction</span><small>UNLINKED SLOT COMMITS + CLOSED OFFERS EXCLUDED</small>
          </article>
          <article className="fx-metric-card"><div className="fx-metric-label">WIN RATE <ArrowDownRight size={15} /></div><strong>{casinoRounds.length ? `${winRate}%` : loading ? '—' : '—'}</strong><span>{casinoRounds.length ? `${wins.toLocaleString()} wins in casino and slot rounds` : 'No indexed casino or slot results yet'}</span><small>SPORTS BETS EXCLUDED · OBSERVED ONLY</small></article>
        </div>
        <div className="fx-game-usage">
          <div className="fx-game-usage-head"><span>ROUND + BET ACTIVITY BY GAME</span><span>LOADED WINDOW · {rounds.length}</span></div>
          {gameOptions.length ? <div className="fx-game-bars">{gameOptions.map((game) => {
            const count = rounds.filter((round) => round.game === game).length;
            return <div className="fx-game-bar-row" key={game}><span>{game}</span><div><i style={{ width: `${Math.max(4, count / maxGameCount * 100)}%` }} /></div><b>{count}</b></div>;
          })}</div> : <p className="fx-no-activity">{loading ? 'Reading casino, slots, and sports betting events from Sui…' : 'No round activity in the returned event window yet.'}</p>}
        </div>
      </section>

      <section className="fx-ledger" id="rounds">
        <div className="fx-section-heading fx-ledger-heading"><div><span className="fx-overline">THE RECEIPT IS THE ROUND</span><h2>Round explorer.</h2></div>
          <button className="fx-refresh" type="button" onClick={() => void reload()} disabled={loading || refreshing || loadingOlder}><RefreshCw size={14} className={loading || refreshing ? 'fx-spin' : ''} /> {loading || refreshing ? 'SYNCING' : 'REFRESH'}</button>
        </div>
        <div className="fx-ledger-toolbar">
          <label className="fx-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search wallet, digest, round…" aria-label="Search round receipts" /></label>
          <label className="fx-filter"><span>GAME</span><select value={gameFilter} onChange={(event) => setGameFilter(event.target.value)}><option value="all">All games</option>{gameOptions.map((game) => <option value={game} key={game}>{game}</option>)}</select><ChevronDown size={13} /></label>
          <span className="fx-result-count">{filteredRounds.length} / {rounds.length} RECEIPTS</span>
        </div>

        {error && <div className="fx-error" role="alert"><CircleAlert size={17} /><div><strong>Could not load live rounds</strong><p>{error}</p><button type="button" onClick={() => void reload()}>RETRY</button></div></div>}

        {filteredRounds.length > 0 ? (
          <div className="fx-ledger-layout">
            <div className="fx-round-list">
              {filteredRounds.map((round) => (
                <button type="button" className={`fx-round-row ${selectedId === round.id ? 'is-selected' : ''}`} key={round.id} onClick={() => setSelectedId(round.id)}>
                   <span className={`fx-game-mark ${round.kind === 'slots' ? 'is-slot' : round.kind === 'sports' ? 'is-sports' : ''}`}>{round.kind === 'slots' ? 'S' : round.kind === 'sports' ? 'B' : 'C'}</span>
                  <span className="fx-round-game"><b>{round.game}</b><small>ROUND #{shortId(round.round, 10, 6)} · {round.kind === 'slots' ? 'SLOTS' : round.kind === 'sports' ? 'SPORTS BET' : 'CASINO'}</small></span>
                  <span className="fx-round-player"><b>{shortId(round.player)}</b><small>{timeAgo(round.timestamp)}</small></span>
                  <span className="fx-round-payout"><b className={round.won ? 'is-win' : ''}>{amountText(round.payout, round.decimals)} {round.token}</b><small>{round.status === 'awaiting-result' ? 'COMMIT / RESULT NOT LOADED' : round.status === 'unlinked' ? 'COMMIT / RESULT UNLINKED' : round.status === 'expired' ? 'EXPIRED / NO RESULT' : round.status === 'closed' ? 'OFFER CLOSED' : round.status === 'open' ? 'OPEN OFFER' : round.status === 'matched' ? 'MATCHED / AWAITING RESULT' : round.kind === 'sports' ? 'WINNER / SETTLED' : round.won ? 'PAID / CLAIMABLE' : 'NO PAYOUT'}</small></span>
                  <span className={`fx-round-status ${round.verification === 'verified' ? 'is-verified' : round.verification === 'failed' ? 'is-failed' : ''}`}>{round.verification === 'verified' ? <Check size={13} /> : round.verification === 'failed' ? <CircleAlert size={13} /> : <Fingerprint size={13} />}</span>
                </button>
              ))}
            </div>
            <aside className="fx-receipt">
              {selectedRound ? (
                <ReceiptDetail round={selectedRound} verifying={verifyingId === selectedRound.id} onVerify={() => void verifyRound(selectedRound)} />
              ) : <div className="fx-receipt-empty"><Fingerprint size={25} /><strong>SELECT A ROUND</strong><p>Every indexed result has an on-chain digest. Open one to inspect its full receipt.</p></div>}
            </aside>
          </div>
        ) : !error ? (
          <div className="fx-ledger-empty"><div><Fingerprint size={25} /></div><strong>{loading ? 'SCANNING THE LEDGER' : search || gameFilter !== 'all' ? 'NO MATCHING RECEIPTS' : 'NO INDEXED ROUNDS YET'}</strong><p>{loading ? 'Reading casino, slots, and sports betting events directly from the configured Sui network.' : 'This view only lists confirmed events returned by Sui. It does not fill gaps with sample or estimated rounds.'}</p><span>{loading ? 'LIVE READ IN PROGRESS' : 'PUBLIC ON-CHAIN DATA ONLY'}</span></div>
        ) : null}
        {hasOlderEvents && <button className="fx-load-older" type="button" onClick={() => void loadOlderEvents()} disabled={loadingOlder || loading || refreshing}>
          {loadingOlder ? <><LoaderCircle className="fx-spin" size={14} /> LOADING OLDER EVENTS…</> : 'LOAD OLDER ROUNDS'}
        </button>}
      </section>

      <section className="fx-integrity">
        <div className="fx-integrity-mark"><ShieldCheck size={21} /></div>
        <div><span className="fx-overline">WHAT VERIFICATION MEANS</span><h2>Check the transaction.<br /><em>Not our word.</em></h2></div>
        <p>VERIFY THIS ROUND fetches each linked transaction again from Sui, locates the exact Move events, and compares every recorded field. Casino wins also check for later activity on the payout object. Sports settlement events are oracle-signed rather than random; the Sui random seed remains private to the protocol.</p>
      </section>
      <ConsistencySection />
      <footer className="fx-footer"><a href="/">SUIBETS ROYALE</a><span>PUBLIC DATA · READ ONLY · {network.toUpperCase()}</span><a href="#top" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>BACK TO TOP ↑</a></footer>
    </main>
  );
}

function ReceiptDetail({ round, verifying, onVerify }: { round: RoundReceipt; verifying: boolean; onVerify: () => void }) {
  const mark = round.kind === 'slots' ? 'S' : round.kind === 'sports' ? 'B' : 'C';
  const markerClass = round.kind === 'slots' ? 'is-slot' : round.kind === 'sports' ? 'is-sports' : '';
  const sportCreated = receiptEvidence(round, 'OfferCreatedEvent');
  const sportAccepted = receiptEvidence(round, 'OfferAcceptedEvent');
  const sportClosed = receiptEvidence(round, 'OfferCancelledEvent') || receiptEvidence(round, 'OfferExpiredEvent');
  const pokerActions = round.evidence.filter((evidence) => evidence.type.split('::').at(-1) === 'PokerActionEvent');
  const isPoker = round.game === 'Poker';
  return (
    <div className="fx-receipt-detail">
      <div className="fx-receipt-top"><span><i /> {round.kind === 'sports' ? 'BET RECEIPT' : round.status === 'awaiting-result' ? 'COMMIT RECEIPT' : 'ROUND RECEIPT'}</span><span>#{shortId(round.round, 10, 6)}</span></div>
      <div className="fx-receipt-title"><div className={`fx-game-mark ${markerClass}`}>{mark}</div><div><h3>{round.game}</h3><span>{formatDate(round.timestamp)} UTC</span></div></div>
      <div className={`fx-result-box ${round.status === 'expired' || round.status === 'closed' ? 'is-expired' : round.status === 'awaiting-result' || round.status === 'unlinked' ? 'is-pending' : ''}`}>
        <span>{round.status === 'awaiting-result' ? 'COMMITMENT / RESULT NOT IN LOADED PAGES' : round.status === 'unlinked' ? 'SLOT COMMITMENT · OUTCOME NOT LINKED' : round.status === 'expired' ? 'ROUND EXPIRED ON SUI' : round.status === 'closed' ? 'SPORTS OFFER CLOSED' : round.kind === 'sports' ? round.status === 'settled' ? 'SIGNED SPORTS SETTLEMENT' : round.status === 'matched' ? 'MATCHED SPORTS BET' : 'OPEN SPORTS OFFER' : 'CONFIRMED OUTCOME / MOVE EVENT'}</span>
        <strong>{round.status === 'settled' ? receiptOutcome(round) : round.status === 'expired' ? `ROUND #${shortId(round.round, 10, 6)} · NO GAME RESULT` : round.status === 'closed' ? 'CLOSED BEFORE SETTLEMENT' : round.status === 'open' ? 'WAITING FOR ANOTHER PLAYER' : round.status === 'matched' ? 'WAITING FOR SIGNED RESULT' : round.status === 'unlinked' ? 'COMMITMENT ID NOT IN RESULT EVENT' : 'AWAITING RESULT EVENT'}</strong>
        <small>{round.status === 'awaiting-result'
          ? 'This committed round has no matching reveal in the pages loaded so far. Load older events before treating it as unsettled.'
          : round.status === 'unlinked'
            ? 'The slots contract does not include the commitment ID in its final round event. This commit is shown separately rather than guessing a match.'
          : round.status === 'expired'
            ? 'The commitment expired. No random result or game payout was recorded.'
            : round.status === 'closed'
              ? 'The offer was cancelled or expired before settlement; no winning result was recorded.'
            : round.kind === 'sports'
              ? round.status === 'settled'
                ? `Winner ${shortId(round.player)} · payout sent in the settlement transaction`
                : round.status === 'matched'
                  ? 'Both sides are matched. The offer is awaiting its oracle-signed result.'
                  : 'This offer is on-chain and is waiting for a counterparty.'
              : round.won
                ? round.payoutId ? 'WIN · claimable payout object created' : 'WIN · payout recorded on-chain'
                : 'LOSS · no payout recorded'}</small>
      </div>
      <div className="fx-receipt-values">
        <div><span>{round.kind === 'sports' ? 'MATCHED POT' : 'WAGER'}</span><b>{round.stakeKnown ? `${amountText(round.stake, round.decimals)} ${round.token}` : 'Not emitted in settlement event'}</b></div>
        <div><span>PAYOUT</span><b>{amountText(round.payout, round.decimals)} {round.token}</b></div>
        <div><span>{round.kind === 'sports' ? round.status === 'settled' ? 'WINNER' : 'CREATOR' : 'PLAYER'}</span><b title={round.player}>{shortId(round.player)}</b></div>
        <div><span>{round.kind === 'sports' ? 'RESULT SOURCE' : 'RANDOM SOURCE'}</span><b>{round.kind === 'sports' ? 'Signed oracle' : 'Sui protocol'}</b></div>
        {round.fee && <div><span>FEE</span><b>{amountText(round.fee, round.decimals)} {round.token}</b></div>}
        {round.kind === 'sports' && <div><span>PARTICIPANTS</span><b title={round.participants.join(', ')}>{round.participants.map((participant) => shortId(participant)).join(' · ')}</b></div>}
      </div>
      <div className="fx-timeline">
        {round.kind === 'sports' ? <>
          <div className="fx-timeline-step"><i /><span><b>OFFER CREATED</b><small>{sportCreated ? `Maker stake · tx ${shortId(sportCreated.digest)}` : 'Offer creation event not in loaded pages'}</small></span>{sportCreated && <a href={explorerTx(sportCreated.digest)} target="_blank" rel="noreferrer" aria-label="Open offer creation transaction"><ExternalLink size={13} /></a>}</div>
          {sportAccepted && <div className="fx-timeline-step"><i /><span><b>BET MATCHED</b><small>Taker matched · tx {shortId(sportAccepted.digest)}</small></span><a href={explorerTx(sportAccepted.digest)} target="_blank" rel="noreferrer" aria-label="Open acceptance transaction"><ExternalLink size={13} /></a></div>}
          {sportClosed && <div className="fx-timeline-step"><i className="is-muted" /><span><b>OFFER CLOSED</b><small>Cancelled or expired · tx {shortId(sportClosed.digest)}</small></span><a href={explorerTx(sportClosed.digest)} target="_blank" rel="noreferrer" aria-label="Open offer closure transaction"><ExternalLink size={13} /></a></div>}
          {round.status === 'settled' && <><div className="fx-timeline-step"><i /><span><b>ORACLE-SIGNED RESULT</b><small>Move settlement event · {shortId(round.txDigest)}</small></span><a href={explorerTx(round.txDigest)} target="_blank" rel="noreferrer" aria-label="Open settlement transaction"><ExternalLink size={13} /></a></div>
          <div className="fx-timeline-step"><i className="is-payout" /><span><b>PAYOUT + FEE</b><small>Transferred atomically in the settlement transaction</small></span><a href={explorerTx(round.txDigest)} target="_blank" rel="noreferrer" aria-label="Open payout transaction"><ExternalLink size={13} /></a></div></>}
        </> : isPoker ? <>
          <div className="fx-timeline-step"><i /><span><b>SEAT FUNDED</b><small>{round.commitDigest ? `Buy-in tx ${shortId(round.commitDigest)}` : 'Buy-in event not in loaded pages'}</small></span>{round.commitDigest && <a href={explorerTx(round.commitDigest)} target="_blank" rel="noreferrer" aria-label="Open poker buy-in transaction"><ExternalLink size={13} /></a>}</div>
          <div className="fx-timeline-step"><i /><span><b>POKER HAND SETTLED</b><small>Seat {scalar(round.eventJson.seat)} · score {scalar(round.eventJson.hand_score)} · {pokerActions.length} recorded actions</small></span><a href={explorerTx(round.txDigest)} target="_blank" rel="noreferrer" aria-label="Open poker settlement transaction"><ExternalLink size={13} /></a></div>
          <div className="fx-timeline-step"><i className={round.won ? 'is-payout' : 'is-muted'} /><span><b>{round.won ? 'WINNER TRANSFER' : 'NO WIN PAYOUT'}</b><small>Directly transferred in the settlement transaction</small></span><a href={explorerTx(round.txDigest)} target="_blank" rel="noreferrer" aria-label="Open poker payout transaction"><ExternalLink size={13} /></a></div>
        </> : <>
          <div className="fx-timeline-step"><i /><span><b>{round.commitDigest ? 'BET COMMITTED' : round.kind === 'slots' ? 'COMMITMENT TX NOT LINKED' : round.status === 'awaiting-result' ? 'BET COMMITTED' : 'BET + RESULT TRANSACTION'}</b><small>{round.commitDigest ? `Commit tx ${shortId(round.commitDigest)}` : round.kind === 'slots' ? 'The slot result event does not emit the commitment ID' : round.status === 'awaiting-result' ? 'Commit transaction not returned' : 'One transaction recorded the wager and result'}</small></span>{round.commitDigest && <a href={explorerTx(round.commitDigest)} target="_blank" rel="noreferrer" aria-label="Open commitment transaction"><ExternalLink size={13} /></a>}</div>
          <div className="fx-timeline-step"><i /><span><b>{round.status === 'expired' ? 'COMMITMENT EXPIRED' : round.status === 'awaiting-result' ? 'RESULT NOT FOUND YET' : 'RESULT SETTLED'}</b><small>{round.status === 'awaiting-result' ? 'Search currently loaded Sui event pages' : 'Move event recorded on Sui'}</small></span><a href={explorerTx(round.txDigest)} target="_blank" rel="noreferrer" aria-label="Open result transaction"><ExternalLink size={13} /></a></div>
          <div className="fx-timeline-step"><i className={round.won ? 'is-payout' : 'is-muted'} /><span><b>{round.payoutId ? 'PAYOUT OBJECT' : round.won ? 'PAYOUT TRANSFER' : 'NO PAYOUT'}</b><small>{round.payoutId ? `Claimable object ${shortId(round.payoutId)}` : round.won ? 'Recorded in result transaction' : 'Round settled with zero payout'}</small></span>{round.payoutId && <a href={explorerObject(round.payoutId)} target="_blank" rel="noreferrer" aria-label="Open payout object"><ExternalLink size={13} /></a>}</div>
          {round.payoutId && <div className="fx-timeline-step"><i className={round.claimDigest ? 'is-payout' : ''} /><span><b>{round.claimDigest ? 'CLAIM ACTIVITY FOUND' : 'PAYOUT OBJECT'}</b><small>{round.claimDigest ? `Claim tx ${shortId(round.claimDigest)}` : `Object ${shortId(round.payoutId)} · claim not observed yet`}</small></span><a href={explorerTx(round.claimDigest || round.txDigest)} target="_blank" rel="noreferrer" aria-label="Open payout activity"><ExternalLink size={13} /></a></div>}
        </>}
      </div>
      <button className="fx-verify-button" type="button" disabled={verifying} onClick={onVerify}>
        {verifying ? <><LoaderCircle className="fx-spin" size={15} /> VERIFYING ON SUI…</> : <><ShieldCheck size={15} /> VERIFY THIS ROUND</>}
      </button>
      {round.verificationMessage && <div className={`fx-verification-result ${round.verification === 'verified' ? 'is-success' : 'is-error'}`} role="status">
        {round.verification === 'verified' ? <Check size={14} /> : <CircleAlert size={14} />}
        <span>{round.verificationMessage}{round.payoutId && !round.claimDigest ? ' No later claim transaction was found in the returned activity window.' : ''}</span>
      </div>}
      <details className="fx-raw-events">
        <summary>INSPECT ALL LINKED MOVE EVENTS ({round.evidence.length})</summary>
        {round.evidence.map((evidence, index) => <div className="fx-raw-event" key={`${evidence.digest}:${evidence.type}:${index}`}>
          <div><b>{evidence.type.split('::').at(-1)}</b><a href={explorerTx(evidence.digest)} target="_blank" rel="noreferrer">{shortId(evidence.digest)} <ExternalLink size={11} /></a></div>
          <pre>{JSON.stringify(evidence.json, null, 2)}</pre>
        </div>)}
      </details>
      <div className="fx-digest-link"><span>{round.kind === 'sports' ? round.status === 'settled' ? 'SETTLEMENT TX' : round.status === 'matched' ? 'ACCEPT TX' : 'OFFER TX' : round.status === 'awaiting-result' ? 'COMMIT TX' : round.status === 'expired' ? 'EXPIRY TX' : 'RESULT TX'}</span><a href={explorerTx(round.txDigest)} target="_blank" rel="noreferrer">{shortId(round.txDigest, 10, 8)} <ExternalLink size={12} /></a></div>
    </div>
  );
}
