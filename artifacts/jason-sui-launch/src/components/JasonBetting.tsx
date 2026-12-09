import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  CircleAlert,
  ChevronDown,
  ChevronRight,
  Clock3,
  Filter,
  Gauge,
  Home,
  Info,
  RefreshCw,
  Sparkles,
  Shield,
  SlidersHorizontal,
  WalletCards,
} from 'lucide-react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';
import { getUpcomingEspnFixtures, supportedLeagues, supportedSports } from '@/lib/espn';
import {
  filterFixtures,
  getLeagueFilterId,
  groupFixturesByLeague,
  isCurrentRequest,
  mergeFixturesForFailedDays,
} from '@/lib/espn-feed-core.mjs';
import { jasonSportsConfig } from '@/lib/jason-sports-config';
import { getWalletReadClient } from '@/lib/dapp-kit';
import { BROWSER_WAGERING_ENABLED, BROWSER_WAGERING_LOCK_REASON } from '@/lib/browser-wagering';
import type { EspnFixture, HouseMarketLine, HouseSportsBoard, SportsMarketType } from '@/types/jason-betting';
import { displayTokenSymbol } from '@/lib/brand';
import {
  MAX_HOUSE_ACCUMULATOR_ODDS_BPS,
  computeAccumulatorOddsBps,
  computeAccumulatorTakerStake,
  computeHouseBetLiability,
  computeHouseBetPayout,
  computeHouseCombinedOddsBps,
  encodeAccumulatorLegs,
} from '../../../../sports-accumulator.mjs';
import {
  houseLinesForAccumulatorMode,
  toggleHouseLineSelection,
} from '../../../../sports-betslip-state.mjs';

const refreshMs = 90_000;
const mainnet = 'mainnet';
const suiCoinType = '0x2::sui::SUI';
const sportsGasBudgetMist = 100_000_000n;
const sportsWindowMs = 7 * 24 * 60 * 60 * 1000;
const offerExpiryBufferMs = 60 * 1000;
const minimumFixtureLeadMs = 2 * 60 * 1000;

function formatFixtureDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(value));
}

function formatFixtureTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(value));
}

function fixtureAvailability(fixture: EspnFixture, nowMs = Date.now()) {
  const startMs = Date.parse(fixture.startTime);
  if (!Number.isFinite(startMs)) return { selectable: false, label: 'UNAVAILABLE' };
  if (/final|complete|postponed|cancell?ed|suspended/i.test(fixture.status)) {
    return { selectable: false, label: 'CLOSED' };
  }
  if (startMs <= nowMs) {
    return { selectable: false, label: /scheduled|not started/i.test(fixture.status) ? 'LOCKED' : 'IN PLAY' };
  }
  if (startMs <= nowMs + minimumFixtureLeadMs) return { selectable: false, label: 'LOCKED' };
  return { selectable: true, label: 'UPCOMING' };
}

function shortenAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function sportCardClass(sport: string) {
  return `betting-card-${sport.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
}

function parseTokenAmount(value: string, decimals: number): bigint | null {
  const normalized = value.trim();
  if (!new RegExp(`^\\d+(?:\\.\\d{0,${decimals}})?$`).test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  try {
    return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, '0') || 0);
  } catch {
    return null;
  }
}

function formatTokenAmount(amount: bigint, decimals: number, displayDecimals = 4) {
  const unit = 10n ** BigInt(decimals);
  const whole = amount / unit;
  const fraction = (amount % unit).toString().padStart(decimals, '0').slice(0, displayDecimals).padEnd(displayDecimals, '0');
  return `${whole.toString()}.${fraction}`;
}

function parseOddsBasisPoints(value: string): bigint | null {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const oddsBps = BigInt(whole) * 10_000n + BigInt(fraction.padEnd(2, '0')) * 100n;
  return oddsBps >= 10_000n && oddsBps <= 100_000n ? oddsBps : null;
}

function textVector(value: string) {
  return Array.from(new TextEncoder().encode(value.slice(0, 255)));
}

function assertBuiltStakeAmount(transaction: Transaction, expected: bigint) {
  const data = transaction.getData() as unknown as {
    inputs?: Array<{
      Pure?: { bytes?: string };
      FundsWithdrawal?: { reservation?: { MaxAmountU64?: string } };
    }>;
    commands?: Array<{ SplitCoins?: { amounts?: Array<{ Input?: number }> } }>;
  };
  const splitCommand = data.commands?.find((command) => command.SplitCoins?.amounts?.length);
  const amountInputIndex = splitCommand?.SplitCoins?.amounts?.[0]?.Input;
  const encodedAmount = amountInputIndex === undefined ? undefined : data.inputs?.[amountInputIndex]?.Pure?.bytes;
  const withdrawalAmount = data.inputs?.find((input) => input.FundsWithdrawal?.reservation?.MaxAmountU64)?.FundsWithdrawal?.reservation?.MaxAmountU64;
  let actual: bigint;
  if (withdrawalAmount) {
    actual = BigInt(withdrawalAmount);
  } else {
    if (!encodedAmount) throw new Error('The wallet transaction did not contain a verifiable maker stake. No offer was sent.');
    const bytes = Uint8Array.from(atob(encodedAmount), (character) => character.charCodeAt(0));
    if (bytes.length !== 8) throw new Error('The wallet transaction maker stake was malformed. No offer was sent.');
    actual = bytes.reduce((value, byte, index) => value + (BigInt(byte) << BigInt(index * 8)), 0n);
  }
  if (actual !== expected) {
    throw new Error(`The wallet transaction amount changed from ${expected.toString()} to ${actual.toString()} base units. No offer was sent.`);
  }
}

function eventJson(event: unknown) {
  if (!event || typeof event !== 'object') return null;
  const value = event as {
    json?: unknown;
    parsedJson?: unknown;
    eventJson?: unknown;
    parsed?: unknown;
  };
  const json = value.json ?? value.parsedJson ?? value.eventJson ?? value.parsed;
  return json && typeof json === 'object' ? json as Record<string, unknown> : null;
}

function parseEventBigInt(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'bigint') return null;
  try {
    const parsed = BigInt(value);
    return parsed >= 0n ? parsed : null;
  } catch {
    return null;
  }
}

function TeamLogo({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <span className={`betting-team-badge ${!src || failed ? 'betting-team-badge-empty' : ''}`} aria-hidden="true">
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : <Shield size={14} strokeWidth={1.8} />}
    </span>
  );
}

function FixtureCard({
  fixture,
  onSelect,
  selected,
}: {
  fixture: EspnFixture;
  onSelect: (fixture: EspnFixture) => void;
  selected: boolean;
}) {
  const availability = fixtureAvailability(fixture);

  return (
    <article className={`betting-fixture-card ${sportCardClass(fixture.sport)} ${selected ? 'is-selected' : ''}`}>
      <div className="betting-card-glow" aria-hidden="true" />
      <div className="betting-card-topline flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="betting-sport-chip"><span className="betting-sport-mark">{fixture.sportLabel.slice(0, 3).toUpperCase()}</span>{fixture.sportLabel}</span>
          <span className="mono truncate text-[9px] text-[#73878b]">{fixture.leagueLabel}</span>
        </div>
        <span className={`betting-live-pill ${availability.selectable ? '' : 'is-closed'}`}><span className={`status-dot mr-1.5 inline-block h-1.5 w-1.5 rounded-full ${availability.selectable ? 'bg-[#ddff3f]' : availability.label === 'IN PLAY' ? 'bg-[#ff2dbd]' : 'bg-[#73878b]'}`} /> {availability.label}</span>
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
         <div><span className="mono text-[8px] text-[#73878b]">NEXT STEP</span><p className="mt-1 text-xs text-[#ddff3f]">Choose rail in slip</p></div>
      </div>
      <button type="button" onClick={() => onSelect(fixture)} disabled={!availability.selectable} aria-pressed={selected} className={`betting-card-action lime-button mt-5 flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em] ${availability.selectable ? '' : 'is-unavailable'}`} data-testid={`button-open-fixture-${fixture.id}`}>
        {!availability.selectable ? 'Betting closed' : selected ? 'Match selected' : 'Select match'} {selected && availability.selectable ? <Check size={14} /> : <ArrowUpRight size={14} />}
      </button>
    </article>
  );
}

type BetSelection = 'home' | 'away' | 'draw' | 'over_1_5' | 'under_1_5';
type BettingRail = 'p2p' | 'house';

type BetLeg = {
  fixture: EspnFixture;
  marketType: SportsMarketType;
  selection: BetSelection;
  odds: string;
};

function isSoccerFixture(fixture: EspnFixture | null) {
  if (!fixture) return false;
  return fixture.sport.toLowerCase() === 'soccer' || fixture.sportLabel.toLowerCase() === 'soccer';
}

function selectionToMoveCode(marketType: SportsMarketType, selection: BetSelection): number {
  if (marketType === 'total_goals_1_5') {
    return selection === 'over_1_5' ? 1 : 0;
  }
  return selection === 'home' ? 0 : selection === 'away' ? 1 : 2;
}

function formatSelectionLabel(
  marketType: string,
  selection: BetSelection | number,
  homeTeam: string,
  awayTeam: string,
) {
  if (marketType === 'total_goals_1_5') {
    if (selection === 'over_1_5' || selection === 1) return 'Over 1.5 Goals';
    return 'Under 1.5 Goals';
  }
  if (selection === 'home' || selection === 0) return homeTeam;
  if (selection === 'away' || selection === 1) return awayTeam;
  return 'Draw';
}

function findActiveHouseLine(
  lines: HouseMarketLine[] | undefined,
  fixture: EspnFixture,
  marketType: SportsMarketType,
  selection: BetSelection,
  nowMs = Date.now(),
) {
  return lines?.find((line) => line.active
    && line.eventId === fixture.id
    && line.marketType === marketType
    && line.selection === selectionToMoveCode(marketType, selection)
    && line.matchStartMs > nowMs
    && line.expiresAtMs > nowMs) ?? null;
}

function selectionFromHouseLine(line: HouseMarketLine): BetSelection {
  if (line.marketType === 'total_goals_1_5') return line.selection === 1 ? 'over_1_5' : 'under_1_5';
  if (line.selection === 0) return 'home';
  if (line.selection === 1) return 'away';
  return 'draw';
}

type SingleOpenOffer = {
  kind: 'single';
  offerId: string;
  creator: string;
  eventId: string;
  eventName: string;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  sportName: string;
  marketType: string;
  prediction: number;
  oddsBps: string | number;
  makerStake: string | number;
  takerStakeRequired: string | number;
  matchStartMs: string | number;
  expiresAtMs: string | number;
  offerType: string;
};

type AccumulatorOfferLeg = {
  eventId: string;
  eventName: string;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  sportName: string;
  marketType: string;
  prediction: number;
  oddsBps: string | number;
  matchStartMs: string | number;
};

type AccumulatorOpenOffer = {
  kind: 'accumulator';
  offerId: string;
  creator: string;
  legs: AccumulatorOfferLeg[];
  combinedOddsBps: string | number;
  makerStake: string | number;
  takerStakeRequired: string | number;
  matchStartMs: string | number;
  expiresAtMs: string | number;
  offerType: string;
};

type OpenOffer = SingleOpenOffer | AccumulatorOpenOffer;

type SportsSettlementStatus = {
  enabled: boolean;
  ready: boolean;
  accumulatorReady: boolean;
  accumulatorReadinessReason: string;
  houseReady: boolean;
  houseReadinessReason: string;
  readinessReason: string;
  lastSuccessAt: string | null;
};

function offerDecimalOdds(offer: OpenOffer) {
  return Number(offer.kind === 'accumulator' ? offer.combinedOddsBps : offer.oddsBps) / 10_000;
}

function offerAsset(offer: OpenOffer) {
  return offer.offerType === suiCoinType ? 'SUI' : 'JASON';
}

function offerPredictionLabel(offer: OpenOffer) {
  if (offer.kind === 'accumulator') return 'Every leg must win';
  return formatSelectionLabel(offer.marketType, offer.prediction, offer.homeTeam, offer.awayTeam);
}

function offerAmount(value: string | number, offer: OpenOffer) {
  return formatTokenAmount(BigInt(value), offerAsset(offer) === 'SUI' ? 9 : 6);
}

function isOfferAvailableForAcceptance(offer: OpenOffer, nowMs = Date.now()) {
  const matchStartMs = Number(offer.matchStartMs);
  const expiresAtMs = Number(offer.expiresAtMs);
  return Number.isFinite(matchStartMs)
    && matchStartMs > nowMs
    && Number.isFinite(expiresAtMs)
    && expiresAtMs > nowMs;
}

function OpenOfferCard({ offer, accepting, enabled, onAccept }: { offer: OpenOffer; accepting: boolean; enabled: boolean; onAccept: (offer: OpenOffer) => void }) {
  const asset = offerAsset(offer);
  const event = offer.kind === 'accumulator' ? offer.legs[0] : offer;
  const eventTitle = offer.kind === 'accumulator'
    ? `${offer.legs.length} leg accumulator`
    : `${offer.awayTeam} at ${offer.homeTeam}`;
  const leagueTitle = offer.kind === 'accumulator'
    ? offer.legs.map((leg) => leg.leagueName).filter((name, index, all) => all.indexOf(name) === index).join(' · ')
    : `${offer.sportName} / ${offer.leagueName}`;

  return (
    <article className="betting-open-offer-card">
      <div className="betting-open-offer-heading">
        <span className="betting-open-offer-league">{leagueTitle}</span>
        <span className="betting-live-pill">OPEN</span>
      </div>
      <h3 className="betting-open-offer-match">{eventTitle}</h3>
      {offer.kind === 'accumulator' && event && <p className="betting-open-offer-event">{event.awayTeam} at {event.homeTeam} + {offer.legs.length - 1} more</p>}
      <div className="betting-open-offer-details">
        <div><span>PICK</span><strong>{offerPredictionLabel(offer)}</strong></div>
        <div><span>PRICE</span><strong>{offerDecimalOdds(offer).toFixed(2)}x</strong></div>
        <div><span>THEIR STAKE</span><strong>{offerAmount(offer.makerStake, offer)} {displayTokenSymbol(asset)}</strong></div>
        <div><span>YOUR STAKE</span><strong>{offerAmount(offer.takerStakeRequired, offer)} {displayTokenSymbol(asset)}</strong></div>
      </div>
      <div className="betting-open-offer-footer">
        <span className="betting-open-offer-time">{offer.kind === 'accumulator' ? 'FIRST MATCH' : 'MATCH'} {formatFixtureTime(new Date(Number(offer.matchStartMs)).toISOString())}</span>
        <button type="button" onClick={() => onAccept(offer)} disabled={!enabled || accepting} className="lime-button inline-flex items-center justify-center gap-2">
          {!enabled ? 'Locked' : accepting ? 'Checking' : 'Accept'} <ArrowUpRight size={13} />
        </button>
      </div>
    </article>
  );
}

function OpenOffersSection({
  offers,
  loading,
  error,
  refreshing,
  acceptingOfferId,
  enabled,
  visibleFixturesCount,
  onAccept,
  onOpenBet,
  onRefresh,
}: {
  offers: OpenOffer[];
  loading: boolean;
  error: string;
  refreshing: boolean;
  acceptingOfferId: string;
  enabled: boolean;
  visibleFixturesCount: number;
  onAccept: (offer: OpenOffer) => void;
  onOpenBet: () => void;
  onRefresh: () => void;
}) {
  return (
    <section id="offers" className="betting-offers-section betting-panel-section scroll-mt-24">
      <div className="betting-offers-head">
        <div><span className="mono text-[9px] text-[#ff2dbd]">01 / COMMUNITY BOARD</span><h2 className="display">OPEN OFFERS</h2></div>
        <div className="flex items-center gap-3">
          <span className="mono text-[9px] text-[#73878b]">{offers.length} OPEN</span>
          <button type="button" onClick={onRefresh} disabled={refreshing} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" aria-label="Refresh open offers">
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>
      <div className="betting-offers-layout">
        {loading && !offers.length
          ? <div className="betting-offers-skeletons" aria-label="Loading open offers" aria-busy="true">{[1, 2].map((item) => <div className="betting-offer-skeleton" key={item} />)}</div>
          : error
            ? <div className="betting-offer-empty"><CircleAlert size={18} className="text-[#ff6955]" /><div><span className="mono text-[9px] text-[#ff6955]">BOARD UNAVAILABLE</span><p className="mt-1 text-xs text-[#9eadaf]">{error}</p></div><button type="button" onClick={onRefresh} disabled={refreshing} className="outline-button ml-auto inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"><RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Retry</button></div>
            : offers.length > 0
              ? <div className="betting-offers-list" role="region" aria-label="Open offers. Scroll horizontally to browse." tabIndex={0} data-testid="open-offers-scroll">
                {offers.map((offer) => <OpenOfferCard key={offer.offerId} offer={offer} accepting={acceptingOfferId === offer.offerId} enabled={enabled} onAccept={onAccept} />)}
              </div>
              : <div className="betting-offer-empty"><WalletCards size={18} className="text-[#67c7ff]" /><div><span className="mono text-[9px] text-[#67c7ff]">{enabled ? 'NO OPEN OFFERS' : 'OFFERS SAFETY-LOCKED'}</span><p className="mt-1 text-xs text-[#9eadaf]">{enabled ? 'New wallet-signed offers will appear here.' : 'Offers stay locked until settlement checks are ready.'}</p></div><button type="button" disabled={!enabled || visibleFixturesCount === 0} onClick={onOpenBet} className="outline-button ml-auto inline-flex items-center justify-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-open-bet-empty">{enabled ? 'Open a Bet' : 'Unavailable'} <ArrowUpRight size={13} /></button></div>}
      </div>
    </section>
  );
}

type BetslipProps = {
  rail: BettingRail;
  setRail: (rail: BettingRail) => void;
  fixture: EspnFixture | null;
  marketType: SportsMarketType;
  selection: BetSelection;
  onPickChange: (market: SportsMarketType, selection: BetSelection) => void;
  odds: string;
  setOdds: (odds: string) => void;
  stake: string;
  setStake: (stake: string) => void;
  currency: 'SUI' | 'JASON';
  setCurrency: (currency: 'SUI' | 'JASON') => void;
  account?: { address: string } | null;
  notice: string;
  onStage: () => void;
  onPlaceHouseBet: () => void;
  enabled: boolean;
  houseEnabled: boolean;
  isSubmitting: boolean;
  legs: BetLeg[];
  accumulatorMode: boolean;
  onAccumulatorModeChange: (value: boolean) => void;
  onRemoveLeg: (fixtureId: string) => void;
  onLegOddsChange: (fixtureId: string, odds: string) => void;
  houseBoard: HouseSportsBoard | null;
  houseLinesSelected: HouseMarketLine[];
  setHouseLinesSelected: (update: (current: HouseMarketLine[]) => HouseMarketLine[]) => void;
  onRemoveHouseLine: (lineIndex: number) => void;
  slipExpanded: boolean;
  onToggleSlip: () => void;
};

function Betslip({
  rail,
  setRail,
  fixture,
  marketType,
  selection,
  onPickChange,
  odds,
  setOdds,
  stake,
  setStake,
  currency,
  setCurrency,
  account,
  notice,
  onStage,
  onPlaceHouseBet,
  enabled,
  houseEnabled,
  isSubmitting,
  legs,
  accumulatorMode,
  onAccumulatorModeChange,
  onRemoveLeg,
  onLegOddsChange,
  houseBoard,
  houseLinesSelected,
  setHouseLinesSelected,
  onRemoveHouseLine,
  slipExpanded,
  onToggleSlip,
}: BetslipProps) {
  const isHouseRail = rail === 'house';
  const soccerSelected = isSoccerFixture(fixture);
  const matchingHouseLine = fixture
    ? findActiveHouseLine(houseBoard?.lines, fixture, marketType, selection)
    : null;
  const showPickControls = Boolean(
    fixture
    && !accumulatorMode
    && (!isHouseRail
      || houseLinesSelected.length === 0
      || houseLinesSelected.some((line) => line.lineIndex === matchingHouseLine?.lineIndex)),
  );
  const decimalOdds = Number(odds);
  const makerStake = Number(stake);
  const validOdds = Number.isFinite(decimalOdds) && decimalOdds >= 1.01 && decimalOdds <= 10;
  const validStake = Number.isFinite(makerStake) && makerStake > 0;
  const takerStake = validOdds && validStake ? makerStake * (decimalOdds - 1) : 0;
  const matchedPot = validOdds && validStake ? makerStake + takerStake : 0;
  const impliedProbability = validOdds ? (100 / decimalOdds).toFixed(1) : '—';
  const oddsError = odds && !validOdds;
  const accumulatorOdds = legs.reduce((total, leg) => {
    const legOdds = Number(leg.odds);
    return Number.isFinite(legOdds) && legOdds >= 1.01 && legOdds <= 10 ? total * legOdds : NaN;
  }, 1);
  const accumulatorValid = legs.length >= 2 && Number.isFinite(accumulatorOdds);
  const accumulatorTakerStake = accumulatorValid && validStake ? makerStake * (accumulatorOdds - 1) : 0;
  const accumulatorMatchedPot = accumulatorValid && validStake ? makerStake + accumulatorTakerStake : 0;

  const assetDecimals = currency === 'SUI' ? 9 : 6;
  const stakeBaseUnits = parseTokenAmount(stake, assetDecimals);
  const houseCombinedOddsBps = houseLinesSelected.length > 0
    ? computeHouseCombinedOddsBps(houseLinesSelected.map((line) => line.oddsBps))
    : null;
  const housePayout = stakeBaseUnits && houseCombinedOddsBps
    ? computeHouseBetPayout(stakeBaseUnits, houseCombinedOddsBps)
    : null;
  const activeHouseBank = houseBoard?.banks[currency] || null;
  const houseMaxBetExceeded = Boolean(
    stakeBaseUnits && activeHouseBank && stakeBaseUnits > BigInt(activeHouseBank.maxBet),
  );
  const houseLiquidityExceeded = Boolean(
    housePayout && activeHouseBank && housePayout.grossProfit > BigInt(activeHouseBank.availableLiquidity),
  );
  const houseSlipReady = isHouseRail
    && houseLinesSelected.length >= (accumulatorMode ? 2 : 1)
    && Boolean(houseCombinedOddsBps)
    && Boolean(housePayout)
    && !houseMaxBetExceeded
    && !houseLiquidityExceeded;

  return (
    <aside className={`betting-betslip ${slipExpanded ? 'is-mobile-expanded' : 'is-mobile-collapsed'} ${(isHouseRail ? houseLinesSelected.length > 0 : Boolean(fixture)) ? 'has-selection' : 'is-empty'}`} aria-label="Sports betslip">
      <div className="betting-betslip-scanline" aria-hidden="true" />
      <div className="betting-betslip-header">
        <div>
          <div className="betting-slip-eyebrow">
            <span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" />
            {isHouseRail ? 'HOUSE BOOK · OPERATOR ODDS' : 'P2P CREATOR MODE'}
          </div>
          <h3 className="display mt-2 text-3xl text-[#f7f8ff]">BETSLIP<span className="text-[#ff2dbd]">.</span></h3>
        </div>
        <div className="betting-betslip-counter">
          <BarChart3 size={13} />{' '}
          {(isHouseRail ? houseLinesSelected.length : legs.length).toString().padStart(2, '0')}{' '}
          <span>{accumulatorMode ? 'LEGS' : 'LINE'}</span>
        </div>
        <button type="button" className="betting-slip-mobile-toggle" onClick={onToggleSlip} aria-expanded={slipExpanded} aria-label={slipExpanded ? 'Collapse betslip' : 'Expand betslip'}>
          {slipExpanded ? 'Hide slip' : 'Open slip'} <ChevronDown size={15} />
        </button>
      </div>

      <div className="betting-slip-mode" role="tablist" aria-label="Betting rail">
        <button type="button" role="tab" aria-selected={!isHouseRail} className={!isHouseRail ? 'is-active' : ''} onClick={() => setRail('p2p')} data-testid="rail-toggle-p2p">
          P2P Board
        </button>
        <button type="button" role="tab" aria-selected={isHouseRail} className={isHouseRail ? 'is-active' : ''} onClick={() => setRail('house')} data-testid="rail-toggle-house">
          House Book <span>Operator</span>
        </button>
      </div>

      <div className="betting-slip-mode mt-2">
        <button
          type="button"
          className={!accumulatorMode ? 'is-active' : ''}
          onClick={() => onAccumulatorModeChange(false)}
        >
          Single line
        </button>
        <button type="button" className={accumulatorMode ? 'is-active' : ''} onClick={() => onAccumulatorModeChange(true)}>Accumulator <span>2+ legs</span></button>
      </div>

      {showPickControls && fixture && (
        <div className="betting-slip-block" data-testid="betting-slip-pick-controls">
          {soccerSelected && (
            <>
              <div className="betting-slip-label-row">
                <span>MARKET</span>
                <span className="text-[#67c7ff]">SOCCER</span>
              </div>
              <div className="betting-slip-mode mt-2">
                <button
                  type="button"
                  className={marketType === 'match_winner' ? 'is-active' : ''}
                  onClick={() => onPickChange('match_winner', 'home')}
                  data-testid="market-toggle-match-winner"
                >
                  Match Winner
                </button>
                <button
                  type="button"
                  className={marketType === 'total_goals_1_5' ? 'is-active' : ''}
                  onClick={() => onPickChange('total_goals_1_5', 'over_1_5')}
                  data-testid="market-toggle-total-goals-15"
                >
                  Over / Under 1.5
                </button>
              </div>
            </>
          )}
          <div className="betting-slip-label-row mt-3">
            <span>YOUR PICK</span>
            <span className="text-[#ddff3f]">{marketType === 'total_goals_1_5' ? 'TOTAL GOALS' : 'WINNER'}</span>
          </div>
          <div className="betting-pick-grid mt-2">
            {(marketType === 'total_goals_1_5' && soccerSelected
              ? [
                  ['over_1_5', 'Over 1.5 Goals'],
                  ['under_1_5', 'Under 1.5 Goals'],
                ]
              : [
                  ['away', fixture.away],
                  ['draw', 'Draw'],
                  ['home', fixture.home],
                ]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => onPickChange(marketType, value as BetSelection)}
                className={`betting-pick betting-pick-compact ${selection === value ? 'is-selected' : ''}`}
              >
                <span className="truncate">{label}</span>
                {selection === value ? <Check size={14} /> : <span className="betting-pick-dot" />}
              </button>
            ))}
          </div>
          {isHouseRail && !matchingHouseLine && (
            <p className="betting-input-note is-error mt-2" role="status">
              No active House price is posted for this exact pick. Try another outcome or switch to P2P.
            </p>
          )}
        </div>
      )}

      {isHouseRail ? (
        houseLinesSelected.length === 0 ? (
          <div className="betting-betslip-empty" data-testid="house-betslip-empty">
            <div className="betting-betslip-empty-icon"><SlidersHorizontal size={22} /></div>
            <strong>{fixture ? matchingHouseLine ? 'House line not in slip yet' : 'House price unavailable for this pick' : 'Operator-priced House slip'}</strong>
            <p>
              {accumulatorMode && legs.length > 1
                ? 'A House accumulator needs an active operator price for every selected fixture. One or more exact prices are missing.'
                : fixture
                ? matchingHouseLine
                  ? 'An active operator line exists for this exact pick. Add it below, or switch to P2P.'
                  : 'No active operator line matches this fixture and selection. Try another pick or switch to P2P. House lines must come from the live operator book.'
                : `Select a match first, then choose P2P or House here. House prices must come from the operator book and be backed by separate SUI and ${displayTokenSymbol('JASON')} reserves.`}
            </p>
            {fixture && matchingHouseLine && (
              <button
                type="button"
                className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
                onClick={() => setHouseLinesSelected(() => [matchingHouseLine])}
                data-testid="button-add-matching-house-line"
              >
                Add exact House price <ArrowUpRight size={13} />
              </button>
            )}
            <div className="betting-slip-hint"><ChevronRight size={13} /> Combined odds cap: {(Number(MAX_HOUSE_ACCUMULATOR_ODDS_BPS) / 10_000).toFixed(0)}x</div>
            <p className="betting-slip-readonly mt-2"><Shield size={12} /> House placement remains locked until the live ABI, bankrolls, settlement worker, and wallet previews are verified.</p>
          </div>
        ) : (
          <>
            <div className="betting-slip-legs">
              <div className="betting-slip-label-row">
                <span>HOUSE LINES</span>
                <span className="text-[#ddff3f]">{houseLinesSelected.length} selected</span>
              </div>
              {houseLinesSelected.map((line, index) => (
                <div key={`${line.lineIndex}-${line.eventId}`} className="betting-slip-leg">
                  <div className="min-w-0">
                    <span className="mono text-[8px] text-[#67c7ff]">
                      {String(index + 1).padStart(2, '0')} / {line.marketType === 'total_goals_1_5' ? 'OVER / UNDER 1.5' : 'MATCH WINNER'}
                    </span>
                    <p className="mt-1 truncate text-xs font-semibold text-[#f7f8ff]">{line.awayTeam} <span className="text-[#73878b]">at</span> {line.homeTeam}</p>
                    <p className="mt-1 truncate text-[10px] text-[#9eadaf]">{formatSelectionLabel(line.marketType, line.selection, line.homeTeam, line.awayTeam)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="mono text-xs font-semibold text-[#ddff3f]">{(Number(line.oddsBps) / 10_000).toFixed(2)}x</span>
                    <button type="button" className="betting-leg-remove" onClick={() => onRemoveHouseLine(line.lineIndex)} aria-label={`Remove ${line.eventName}`}>
                      <CircleAlert size={13} />
                    </button>
                  </div>
                </div>
              ))}
              {accumulatorMode && houseLinesSelected.length < 2 && (
                <p className="betting-input-note is-error mt-3">Add at least two unique fixtures from the House Book for a House accumulator.</p>
              )}
              {!houseCombinedOddsBps && (
                <p className="betting-input-note is-error mt-3">Combined House odds exceed the 100x contract cap or contain an invalid price.</p>
              )}
              <div className="betting-slip-accumulator-math">
                <span>Operator combined odds</span>
                <strong>{houseCombinedOddsBps ? `${(Number(houseCombinedOddsBps) / 10_000).toFixed(2)}x` : '—'}</strong>
              </div>
            </div>

            <div className="betting-slip-block">
              <div className="betting-slip-label-row">
                <span>YOUR STAKE</span>
                <span className="text-[#9eadaf]">HOUSE-BACKED</span>
              </div>
              <div className="betting-stake-row mt-2">
                <input value={stake} onChange={(event) => setStake(event.target.value)} type="number" min="0.001" step="0.001" inputMode="decimal" aria-label="Your House wager stake" className="betting-stake-input" />
                <div className="betting-currency-toggle">{(['SUI', 'JASON'] as const).map((asset) => <button key={asset} type="button" onClick={() => setCurrency(asset)} className={currency === asset ? 'is-selected' : ''}>{displayTokenSymbol(asset)}</button>)}</div>
              </div>
              {houseMaxBetExceeded && activeHouseBank && (
                <p className="betting-input-note is-error mt-2">
                  Stake exceeds the {displayTokenSymbol(currency)} House max bet ({formatTokenAmount(BigInt(activeHouseBank.maxBet), assetDecimals, 4)}).
                </p>
              )}
              {houseLiquidityExceeded && activeHouseBank && (
                <p className="betting-input-note is-error mt-2">
                  Potential House liability exceeds available reserve ({formatTokenAmount(BigInt(activeHouseBank.availableLiquidity), assetDecimals, 4)} {displayTokenSymbol(currency)}).
                </p>
              )}
            </div>

            <div className="betting-slip-math">
              <div><span>House liability (gross profit)</span><strong>{housePayout ? formatTokenAmount(housePayout.grossProfit, assetDecimals, 4) : '0.0000'} {displayTokenSymbol(currency)}</strong></div>
              <div><span>Profit fee (2.5% on win)</span><strong>{housePayout ? formatTokenAmount(housePayout.fee, assetDecimals, 4) : '0.0000'} {displayTokenSymbol(currency)}</strong></div>
              <div className="is-highlight"><span>Max return on win</span><strong>{housePayout ? formatTokenAmount(housePayout.payout, assetDecimals, 4) : '0.0000'} {displayTokenSymbol(currency)}</strong></div>
            </div>

            <div className="betting-slip-disclaimer">
              <Info size={13} />
              <span>House odds are snapshotted from the on-chain operator book at placement. Any void/cancelled leg refunds your full stake.</span>
            </div>
            <button type="button" onClick={onPlaceHouseBet} disabled={!houseEnabled || !houseSlipReady || isSubmitting} className="lime-button betting-slip-submit mt-4 flex w-full items-center justify-center gap-2 px-4 py-4 text-[10px] font-bold uppercase tracking-[.14em]" data-testid="button-place-house-bet">
              {!houseEnabled ? 'House rail safety-locked' : isSubmitting ? 'Waiting for confirmation' : account ? 'Place House bet' : 'Connect wallet to continue'} <WalletCards size={15} />
            </button>
            {!houseEnabled && <p className="betting-slip-readonly mt-3"><Shield size={12} /> House-funded wagers stay locked until the v2 sportsbook ABI, bankrolls, and testnet wallet previews are verified.</p>}
            {notice && <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-[#ffdf5d]" role="status"><CircleAlert size={14} className="mt-0.5 shrink-0" />{notice}</p>}
          </>
        )
      ) : !fixture ? (
        <div className="betting-betslip-empty">
          <div className="betting-betslip-empty-icon"><SlidersHorizontal size={22} /></div>
          <strong>Build your bet</strong>
          <p>Pick a match first, then choose P2P or House here. The available choices depend on the live market.</p>
          <div className="betting-slip-hint"><ChevronRight size={13} /> Select any matchup to start</div>
        </div>
      ) : (
        <>
           {accumulatorMode && (
             <div className="betting-slip-legs">
               <div className="betting-slip-label-row"><span>YOUR LEGS</span><span className="text-[#ddff3f]">{legs.length} selected</span></div>
               {legs.map((leg, index) => (
                 <div key={leg.fixture.id} className="betting-slip-leg">
                   <div className="min-w-0">
                     <span className="mono text-[8px] text-[#67c7ff]">
                       {String(index + 1).padStart(2, '0')} / {leg.fixture.sportLabel} · {leg.marketType === 'total_goals_1_5' ? 'O/U 1.5' : 'WINNER'}
                     </span>
                     <p className="mt-1 truncate text-xs font-semibold text-[#f7f8ff]">{leg.fixture.away} <span className="text-[#73878b]">at</span> {leg.fixture.home}</p>
                     <p className="mt-1 truncate text-[10px] text-[#9eadaf]">{formatSelectionLabel(leg.marketType, leg.selection, leg.fixture.home, leg.fixture.away)}</p>
                   </div>
                   <div className="flex items-center gap-2">
                     <input aria-label={`Odds for ${leg.fixture.away} at ${leg.fixture.home}`} value={leg.odds} onChange={(event) => onLegOddsChange(leg.fixture.id, event.target.value)} className="betting-leg-odds" inputMode="decimal" />
                     <button type="button" className="betting-leg-remove" onClick={() => onRemoveLeg(leg.fixture.id)} aria-label={`Remove ${leg.fixture.away} at ${leg.fixture.home}`}><CircleAlert size={13} /></button>
                   </div>
                 </div>
               ))}
               {legs.length < 2 && <p className="betting-input-note is-error mt-3">Add one more fixture from the board to create an accumulator.</p>}
               <div className="betting-slip-accumulator-math"><span>Combined odds</span><strong>{accumulatorValid ? `${accumulatorOdds.toFixed(2)}x` : '—'}</strong></div>
             </div>
           )}
           {!accumulatorMode && <div className="betting-slip-matchup">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="mono text-[8px] text-[#67c7ff]">{fixture.leagueLabel} / {formatFixtureDate(fixture.startTime)}</span>
                <p className="mt-2 text-sm font-semibold leading-snug text-[#f7f8ff]">{fixture.away} <span className="text-[#73878b]">at</span> {fixture.home}</p>
              </div>
              <span className="betting-slip-live-tag">PRE</span>
            </div>
             <div className="mt-3 flex items-center gap-2 text-[10px] text-[#9eadaf]"><Clock3 size={12} className="text-[#67c7ff]" /> {formatFixtureTime(fixture.startTime)}</div>
           </div>}

           {!accumulatorMode && <div className="betting-slip-block">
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
           </div>}

            <div className="betting-slip-block">
            <div className="betting-slip-label-row"><span>03 / YOUR STAKE</span><span className="text-[#9eadaf]">MAKER</span></div>
            <div className="betting-stake-row mt-2">
              <input value={stake} onChange={(event) => setStake(event.target.value)} type="number" min="0.001" step="0.001" inputMode="decimal" aria-label="Your maker stake" className="betting-stake-input" />
              <div className="betting-currency-toggle">{(['SUI', 'JASON'] as const).map((asset) => <button key={asset} type="button" onClick={() => setCurrency(asset)} className={currency === asset ? 'is-selected' : ''}>{displayTokenSymbol(asset)}</button>)}</div>
            </div>
           </div>

          <div className="betting-slip-math">
              <div><span>Taker stake required</span><strong>{(accumulatorMode ? accumulatorTakerStake : takerStake).toFixed(3)} {displayTokenSymbol(currency)}</strong></div>
              <div><span>Matched pot</span><strong>{(accumulatorMode ? accumulatorMatchedPot : matchedPot).toFixed(3)} {displayTokenSymbol(currency)}</strong></div>
              <div className="is-highlight"><span>Projected payout after 2.5%</span><strong>{((accumulatorMode ? accumulatorMatchedPot : matchedPot) * 0.975).toFixed(3)} {displayTokenSymbol(currency)}</strong></div>
          </div>

           <div className="betting-slip-disclaimer"><Info size={13} /><span>{accumulatorMode ? 'Combined odds multiply each leg. The published v1 sports package still accepts one fixture per offer.' : 'No house line. Your custom odds become the terms another wallet accepts on-chain.'}</span></div>
            <button type="button" onClick={onStage} disabled={!enabled || !validOdds || !validStake || isSubmitting || (accumulatorMode && !accumulatorValid)} className="lime-button betting-slip-submit mt-4 flex w-full items-center justify-center gap-2 px-4 py-4 text-[10px] font-bold uppercase tracking-[.14em]">
              {!enabled ? 'Sports settlement locked' : isSubmitting ? 'Waiting for confirmation' : accumulatorMode ? 'Accumulator rail not live yet' : account ? 'Publish this P2P offer' : 'Connect wallet to continue'} <WalletCards size={15} />
          </button>
           {!enabled && <p className="betting-slip-readonly mt-3"><Shield size={12} /> Live signing is safety-locked until the SuiBets Royale sports rail is verified.</p>}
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
  const [activeLeague, setActiveLeague] = useState('all');
  const [bettingRail, setBettingRail] = useState<BettingRail>('p2p');
  const [slipExpanded, setSlipExpanded] = useState(false);
  const [selectedFixture, setSelectedFixture] = useState<EspnFixture | null>(null);
  const [marketType, setMarketType] = useState<SportsMarketType>('match_winner');
  const [selection, setSelection] = useState<BetSelection>('home');
  const [legs, setLegs] = useState<BetLeg[]>([]);
  const [accumulatorMode, setAccumulatorMode] = useState(false);
  const [houseBoard, setHouseBoard] = useState<HouseSportsBoard | null>(null);
  const [houseBoardLoading, setHouseBoardLoading] = useState(true);
  const [houseBoardError, setHouseBoardError] = useState('');
  const [houseLinesSelected, setHouseLinesSelected] = useState<HouseMarketLine[]>([]);
  const [stake, setStake] = useState('0.10');
  const [odds, setOdds] = useState('1.80');
  const [currency, setCurrency] = useState<'SUI' | 'JASON'>('SUI');
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [walletModalNonce, setWalletModalNonce] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [feedNote, setFeedNote] = useState('');
  const [feedWarning, setFeedWarning] = useState(false);
  const [notice, setNotice] = useState('');
  const [offers, setOffers] = useState<OpenOffer[]>([]);
  const [offerNowMs, setOfferNowMs] = useState(() => Date.now());
  const [offersLoading, setOffersLoading] = useState(true);
  const [offersRefreshing, setOffersRefreshing] = useState(false);
  const [offersError, setOffersError] = useState('');
  const [settlementStatus, setSettlementStatus] = useState<SportsSettlementStatus | null>(null);
  const [settlementStatusError, setSettlementStatusError] = useState('');
  const [acceptingOfferId, setAcceptingOfferId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const fixtureScopeRef = useRef({ sport: activeSport, league: activeLeague });
  const walletModalRef = useRef<HTMLElement | null>(null);
  const submittingRef = useRef(false);
  fixtureScopeRef.current = { sport: activeSport, league: activeLeague };

  const availableOffers = useMemo(
    () => offers.filter((offer) => isOfferAvailableForAcceptance(offer, offerNowMs)),
    [offers, offerNowMs],
  );

  const loadFixtures = async (
    background = false,
    scope = { sport: activeSport, league: activeLeague },
  ) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    setFeedNote('');
    setFeedWarning(false);
    try {
      const result = await getUpcomingEspnFixtures(controller.signal, scope);
      if (!isCurrentRequest(requestRef.current, controller)) return;
      setFixtures((current) => mergeFixturesForFailedDays(current, result.fixtures, result.failedDayKeys));
      if (result.failedFeeds) {
        setFeedWarning(true);
        const limitNote = result.deadlineReached ? ' Some leagues are still loading.' : '';
        setFeedNote(`Showing fixtures from ${result.respondingFeeds} of ${result.feedCount} league schedules. Some requests failed or timed out; previously loaded fixtures are kept for affected dates.${limitNote}`);
      } else if (scope.sport === 'All sports' && scope.league === 'all') {
        setFeedNote('Featured leagues are shown first. Choose a sport or league to load its full schedule.');
      } else {
        setFeedNote(`Showing the next 7 days for ${scope.league === 'all' ? scope.sport : 'the selected league'}.`);
      }
    } catch (loadError) {
      if (isCurrentRequest(requestRef.current, controller)) {
        setError(loadError instanceof Error ? loadError.message : 'Could not load fixtures. Check your connection and retry.');
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  const loadOffers = async (background = false) => {
    if (background) setOffersRefreshing(true);
    else setOffersLoading(true);
    setOffersError('');
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/sports/offers?limit=50`, { cache: 'no-store' });
      const payload = await response.json() as { offers?: OpenOffer[]; error?: string };
      if (!response.ok) throw new Error(payload.error || 'The on-chain offer board is unavailable.');
      setOffers(Array.isArray(payload.offers) ? payload.offers : []);
    } catch (loadError) {
      setOffersError(loadError instanceof Error ? loadError.message : 'The on-chain offer board is unavailable.');
    } finally {
      setOffersLoading(false);
      setOffersRefreshing(false);
    }
  };

  const loadSettlementStatus = async () => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/sports/settlement-status`, { cache: 'no-store' });
      const payload = await response.json() as Partial<SportsSettlementStatus>;
      if (!response.ok || typeof payload.ready !== 'boolean') {
        throw new Error('The settlement service did not return a valid readiness status.');
      }
      setSettlementStatus({
        enabled: payload.enabled === true,
        ready: payload.ready,
        accumulatorReady: payload.accumulatorReady === true,
        accumulatorReadinessReason: payload.accumulatorReadinessReason || 'not_verified',
        houseReady: payload.houseReady === true,
        houseReadinessReason: payload.houseReadinessReason || 'not_verified',
        readinessReason: payload.readinessReason || 'not_verified',
        lastSuccessAt: payload.lastSuccessAt || null,
      });
      setSettlementStatusError('');
    } catch {
      setSettlementStatus(null);
      setSettlementStatusError('The settlement service status could not be verified.');
    }
  };

  const loadHouseBoard = async (background = false) => {
    if (!background) setHouseBoardLoading(true);
    setHouseBoardError('');
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/sports/house-board`, { cache: 'no-store' });
      const payload = await response.json() as Partial<HouseSportsBoard> & { error?: string };
      if (!response.ok) throw new Error(payload.error || 'The on-chain House sports board is unavailable.');
      setHouseBoard({
        configured: payload.configured === true,
        bookId: payload.bookId || null,
        bookPaused: payload.bookPaused !== false,
        lines: Array.isArray(payload.lines) ? payload.lines : [],
        banks: payload.banks || { SUI: null, JASON: null },
      });
    } catch (loadError) {
      setHouseBoardError(loadError instanceof Error ? loadError.message : 'The on-chain House sports board is unavailable.');
    } finally {
      setHouseBoardLoading(false);
    }
  };

  useEffect(() => {
    void loadFixtures();
    void loadOffers();
    void loadSettlementStatus();
    void loadHouseBoard();
    const interval = window.setInterval(
      () => void loadFixtures(true, fixtureScopeRef.current),
      refreshMs,
    );
    const offersInterval = window.setInterval(() => void loadOffers(true), refreshMs);
    const settlementStatusInterval = window.setInterval(() => void loadSettlementStatus(), refreshMs);
    const houseBoardInterval = window.setInterval(() => void loadHouseBoard(true), refreshMs);
    return () => {
      window.clearInterval(interval);
      window.clearInterval(offersInterval);
      window.clearInterval(settlementStatusInterval);
      window.clearInterval(houseBoardInterval);
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, []);

  useEffect(() => {
    const nextTransitionMs = offers
      .flatMap((offer) => [Number(offer.matchStartMs), Number(offer.expiresAtMs)])
      .filter((timestamp) => Number.isFinite(timestamp) && timestamp > offerNowMs)
      .sort((left, right) => left - right)[0];
    if (nextTransitionMs === undefined) return;

    const timeout = window.setTimeout(
      () => setOfferNowMs(Date.now()),
      Math.max(0, nextTransitionMs - Date.now() + 1),
    );
    return () => window.clearTimeout(timeout);
  }, [offers, offerNowMs]);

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

  const openWalletPicker = () => {
    setWalletModalNonce((current) => current + 1);
    setWalletPickerOpen(true);
  };

  const sports = useMemo(() => ['All sports', ...supportedSports], []);
  const sportCounts = useMemo(() => {
    const counts = new Map<string, number>();
    fixtures.forEach((fixture) => counts.set(fixture.sportLabel, (counts.get(fixture.sportLabel) || 0) + 1));
    return counts;
  }, [fixtures]);
  const leagueCounts = useMemo(() => {
    const counts = new Map<string, number>();
    fixtures.forEach((fixture) => {
      const id = getLeagueFilterId(fixture);
      counts.set(id, (counts.get(id) || 0) + 1);
    });
    return counts;
  }, [fixtures]);
  const leagueFilterGroups = useMemo(() => supportedSports
    .filter((sport) => activeSport === 'All sports' || activeSport === sport)
    .map((sport) => ({
      sport,
      leagues: supportedLeagues.filter((league) => league.sportLabel === sport),
    }))
    .filter((group) => group.leagues.length > 0), [activeSport]);
  const sportFixtures = useMemo(
    () => filterFixtures(fixtures, activeSport),
    [activeSport, fixtures],
  );
  const visibleFixtures = useMemo(
    () => filterFixtures(fixtures, activeSport, activeLeague),
    [activeLeague, activeSport, fixtures],
  );
  const fixtureGroups = useMemo(() => groupFixturesByLeague(visibleFixtures), [visibleFixtures]);
  const selectedLeague = useMemo(
    () => supportedLeagues.find((league) => getLeagueFilterId(league) === activeLeague),
    [activeLeague],
  );
  
  const chooseSport = (sport: string) => {
    setActiveSport(sport);
    setActiveLeague('all');
    void loadFixtures(true, { sport, league: 'all' });
  };
  const chooseLeague = (leagueId: string) => {
    setActiveLeague(leagueId);
    const league = supportedLeagues.find((item) => getLeagueFilterId(item) === leagueId);
    const sport = league?.sportLabel || activeSport;
    if (league) setActiveSport(sport);
    void loadFixtures(true, { sport, league: leagueId });
  };
  const isMainnet = network === mainnet;
  const sportsRailReady = BROWSER_WAGERING_ENABLED && jasonSportsConfig.enabled && settlementStatus?.ready === true;
  const houseRailReady = BROWSER_WAGERING_ENABLED
    && jasonSportsConfig.houseEnabled
    && settlementStatus?.houseReady === true
    && houseBoard?.configured === true
    && houseBoard?.bookPaused === false
    && houseBoard?.banks[currency]?.paused === false;
  const sportsRailUnavailableMessage = !BROWSER_WAGERING_ENABLED
    ? BROWSER_WAGERING_LOCK_REASON
    : !jasonSportsConfig.enabled
    ? jasonSportsConfig.error || 'The sports package is not configured.'
    : settlementStatusError
      ? settlementStatusError
      : settlementStatus?.readinessReason === 'disabled'
        ? 'The sports settlement worker is disabled. No sports wallet action is available.'
        : 'No recent verified settlement cycle is available. Sports wallet actions remain locked.';

  const selectFixture = (fixture: EspnFixture) => {
    if (!fixtureAvailability(fixture).selectable) {
      setNotice('This fixture has started, closed, or is too close to start. Choose a later matchup.');
      return;
    }
    const nextMarket: SportsMarketType = isSoccerFixture(fixture) ? marketType : 'match_winner';
    const nextSelection: BetSelection = nextMarket === 'total_goals_1_5' ? 'over_1_5' : 'home';
    const nextLeg = { fixture, marketType: nextMarket, selection: nextSelection, odds };
    const nextLegs = accumulatorMode
      ? legs.some((leg) => leg.fixture.id === fixture.id)
        ? legs
        : [...legs, nextLeg]
      : [nextLeg];
    setLegs(nextLegs);
    setSelectedFixture(fixture);
    setMarketType(nextMarket);
    setSelection(nextSelection);
    if (bettingRail === 'house') {
      const picks = accumulatorMode ? nextLegs : [nextLeg];
      const matchingLines = picks.map((leg) => findActiveHouseLine(
        houseBoard?.lines,
        leg.fixture,
        leg.marketType,
        leg.selection,
      ));
      const allLinesAvailable = matchingLines.length > 0 && matchingLines.every(Boolean);
      setHouseLinesSelected(allLinesAvailable
        ? matchingLines.filter((line): line is HouseMarketLine => Boolean(line))
        : []);
      setNotice(allLinesAvailable
        ? ''
        : 'No active House price matches every selected pick. Try another outcome or switch to P2P.');
    } else {
      setNotice('');
    }
    setSlipExpanded(true);
  };

  const changeRail = (nextRail: BettingRail) => {
    setBettingRail(nextRail);
    setSlipExpanded(true);
    if (nextRail !== 'house') {
      let conversionFailed = false;
      if (houseLinesSelected.length > 0) {
        const convertedLegs = houseLinesSelected.map((line) => {
          const fixture = fixtures.find((item) => item.id === line.eventId);
          return fixture
            ? { fixture, marketType: line.marketType, selection: selectionFromHouseLine(line), odds }
            : null;
        });
        if (convertedLegs.every(Boolean)) {
          const nextLegs = convertedLegs.filter((leg): leg is BetLeg => Boolean(leg));
          const visibleLegs = accumulatorMode ? nextLegs : nextLegs.slice(0, 1);
          const activeLeg = visibleLegs[visibleLegs.length - 1];
          setLegs(visibleLegs);
          setSelectedFixture(activeLeg?.fixture ?? null);
          if (activeLeg) {
            setMarketType(activeLeg.marketType);
            setSelection(activeLeg.selection);
          }
        } else conversionFailed = true;
      }
      setNotice(conversionFailed
        ? 'This House line is not in the loaded fixture feed, so it was not converted. Your existing P2P selection was kept.'
        : '');
      return;
    }

    const picks = accumulatorMode
      ? legs
      : selectedFixture
        ? [{ fixture: selectedFixture, marketType, selection, odds }]
        : [];
    const matchingLines = picks.map((leg) => findActiveHouseLine(
      houseBoard?.lines,
      leg.fixture,
      leg.marketType,
      leg.selection,
    ));
    const allLinesAvailable = matchingLines.length > 0 && matchingLines.every(Boolean);
    setHouseLinesSelected(allLinesAvailable
      ? matchingLines.filter((line): line is HouseMarketLine => Boolean(line))
      : []);
    setNotice(picks.length === 0
      ? 'Select a match first, then choose an available House line.'
      : allLinesAvailable
        ? ''
        : 'No active House price matches every selected pick. Try another outcome or switch to P2P.');
  };

  const changePick = (nextMarket: SportsMarketType, nextSelection: BetSelection) => {
    setMarketType(nextMarket);
    setSelection(nextSelection);
    if (bettingRail !== 'house' || !selectedFixture || accumulatorMode) return;

    const matchingLine = findActiveHouseLine(houseBoard?.lines, selectedFixture, nextMarket, nextSelection);
    setHouseLinesSelected(matchingLine ? [matchingLine] : []);
    setNotice(matchingLine
      ? ''
      : 'No active House price matches this exact pick. Choose another outcome or switch to P2P.');
  };

  const changeAccumulatorMode = (nextValue: boolean) => {
    if (nextValue) {
      if (selectedFixture) {
        const activeLeg: BetLeg = { fixture: selectedFixture, marketType, selection, odds };
        setLegs((current) => current.some((leg) => leg.fixture.id === selectedFixture.id)
          ? current.map((leg) => leg.fixture.id === selectedFixture.id ? activeLeg : leg)
          : [...current, activeLeg]);
      }
      setAccumulatorMode(true);
      return;
    }
    setAccumulatorMode(false);

    const remainingHouseLines = houseLinesForAccumulatorMode(houseLinesSelected, false);
    setHouseLinesSelected(remainingHouseLines);
    const firstHouseLine = bettingRail === 'house' ? remainingHouseLines[0] : undefined;
    if (firstHouseLine) {
      setLegs((current) => current.slice(0, 1));
      const fixture = fixtures.find((item) => item.id === firstHouseLine.eventId);
      if (fixture) {
        setLegs([{
          fixture,
          marketType: firstHouseLine.marketType,
          selection: selectionFromHouseLine(firstHouseLine),
          odds,
        }]);
        setSelectedFixture(fixture);
        setMarketType(firstHouseLine.marketType);
        setSelection(selectionFromHouseLine(firstHouseLine));
      }
      return;
    }

    const firstLeg = legs[0];
    if (firstLeg) {
      setLegs([firstLeg]);
      setSelectedFixture(firstLeg.fixture);
      setMarketType(firstLeg.marketType);
      setSelection(firstLeg.selection);
    }
    if (bettingRail === 'house' && firstLeg) {
      const matchingLine = findActiveHouseLine(
        houseBoard?.lines,
        firstLeg.fixture,
        firstLeg.marketType,
        firstLeg.selection,
      );
      setHouseLinesSelected(matchingLine ? [matchingLine] : []);
      setNotice(matchingLine
        ? ''
        : 'No active House price matches the remaining pick. Choose another outcome or switch to P2P.');
      return;
    }
    setHouseLinesSelected((current) => houseLinesForAccumulatorMode(current, false));
  };

  const toggleHouseLine = (line: HouseMarketLine) => {
    const isAlreadySelected = houseLinesSelected.some((item) => item.lineIndex === line.lineIndex);
    if (!isAlreadySelected && (!line.active || line.matchStartMs <= Date.now() || line.expiresAtMs <= Date.now())) {
      setNotice('This operator line is not active for selection. Only current, active House Book lines can enter a House ticket.');
      return;
    }
    setBettingRail('house');
    setSlipExpanded(true);
    setHouseLinesSelected((current) => toggleHouseLineSelection(current, line, accumulatorMode));
    setNotice('');
  };

  const removeHouseLine = (lineIndex: number) => {
    setHouseLinesSelected((current) => current.filter((item) => item.lineIndex !== lineIndex));
  };

  const removeLeg = (fixtureId: string) => {
    setLegs((current) => current.filter((leg) => leg.fixture.id !== fixtureId));
    setHouseLinesSelected((current) => current.filter((line) => line.eventId !== fixtureId));
    if (selectedFixture?.id === fixtureId) {
      const next = legs.find((leg) => leg.fixture.id !== fixtureId)?.fixture || null;
      setSelectedFixture(next);
    }
  };

  const changeLegOdds = (fixtureId: string, nextOdds: string) => {
    setLegs((current) => current.map((leg) => leg.fixture.id === fixtureId ? { ...leg, odds: nextOdds } : leg));
  };

  const openBet = () => {
    const firstSelectableFixture = visibleFixtures.find((fixture) => fixtureAvailability(fixture).selectable);
    if (firstSelectableFixture) selectFixture(firstSelectableFixture);
    document.getElementById('fixtures')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const stageOffer = async () => {
    if (!sportsRailReady) {
      setNotice(sportsRailUnavailableMessage);
      return;
    }
    if (accumulatorMode || legs.length > 1) {
      setNotice('Accumulator pricing is calculated correctly in the betslip, but the published sports contract only accepts one fixture per offer. No unsafe transaction was created.');
      return;
    }
    if (!account) {
      openWalletPicker();
      setNotice('Connect a Sui wallet before staging an SBR P2P offer.');
      return;
    }
    if (!isMainnet) {
      setNotice('SBR sports settlement is mainnet-only. Switch the connected wallet to Sui Mainnet.');
      return;
    }
    if (!selectedFixture) {
      setNotice('Choose a fixture before publishing an offer.');
      return;
    }
    if (submittingRef.current) return;

    const oddsBps = parseOddsBasisPoints(odds);
    const assetDecimals = currency === 'SUI' ? 9 : 6;
    const makerStake = parseTokenAmount(stake, assetDecimals);
    if (oddsBps === null) {
      setNotice('Use decimal odds between 1.01 and 10.00 with at most two decimal places.');
      return;
    }
    if (makerStake === null || makerStake <= 0n) {
      setNotice(`Enter a positive ${displayTokenSymbol(currency)} maker stake with at most ${assetDecimals} decimal places.`);
      return;
    }

    const nowMs = Date.now();
    const matchStartMs = Date.parse(selectedFixture.startTime);
    if (!Number.isFinite(matchStartMs) || matchStartMs <= nowMs + minimumFixtureLeadMs) {
      setNotice('This fixture starts too soon or has an invalid start time. Refresh the fixture board and choose a future fixture.');
      return;
    }
    if (matchStartMs > nowMs + sportsWindowMs) {
      setNotice('This fixture is outside the live seven-day offer window. Refresh the fixture board before trying again.');
      return;
    }
    const expiresAtMs = Math.min(matchStartMs - offerExpiryBufferMs, nowMs + 24 * 60 * 60 * 1000);
    if (expiresAtMs <= nowMs || expiresAtMs > matchStartMs) {
      setNotice('This fixture cannot receive a safe offer deadline. Refresh the fixture board and try again.');
      return;
    }

    const oddsDelta = oddsBps - 10_000n;
    const takerNumerator = makerStake * oddsDelta;
    if (takerNumerator % 10_000n !== 0n) {
      setNotice(`This stake and odds pair does not produce a whole ${displayTokenSymbol(currency)} base-unit taker amount. Adjust the stake or odds slightly.`);
      return;
    }
    const takerStake = takerNumerator / 10_000n;
    if (takerStake <= 0n) {
      setNotice('The calculated taker stake must be positive. Increase the maker stake or odds.');
      return;
    }

    const activeMarket: SportsMarketType = isSoccerFixture(selectedFixture) ? marketType : 'match_winner';
    const prediction = selectionToMoveCode(activeMarket, selection);
    const client = getWalletReadClient(mainnet);
    submittingRef.current = true;
    setIsSubmitting(true);
    setNotice(`Preparing wallet approval for exactly ${formatTokenAmount(makerStake, assetDecimals, 6)} ${displayTokenSymbol(currency)}.`);

    try {
      const freshSuiBalance = BigInt((await client.getBalance({ owner: account.address, coinType: suiCoinType })).balance.balance);
      if (freshSuiBalance < sportsGasBudgetMist) {
        throw new Error(`Keep at least ${formatTokenAmount(sportsGasBudgetMist, 9, 3)} SUI in the wallet for sports offer gas.`);
      }
      if (currency === 'SUI' && freshSuiBalance < makerStake + sportsGasBudgetMist) {
        throw new Error(`This SUI offer leaves less than ${formatTokenAmount(sportsGasBudgetMist, 9, 3)} SUI for gas. Choose a smaller maker stake.`);
      }

      const tx = new Transaction();
      tx.setGasBudget(sportsGasBudgetMist);
      let makerCoin;

      if (currency === 'SUI') {
        [makerCoin] = tx.splitCoins(tx.gas, [makerStake]);
      } else {
        makerCoin = tx.coin({ balance: makerStake, type: jasonSportsConfig.jasonCoinType });
      }
      tx.setSender(account.address);

      tx.moveCall({
        // Jason's own sports package uses the same safe generic Coin<T> PTB
        // pattern as the reference transaction, but remains the live target.
        target: `${jasonSportsConfig.packageId}::sports::create_offer`,
        typeArguments: [currency === 'SUI' ? suiCoinType : jasonSportsConfig.jasonCoinType],
        arguments: [
          tx.pure.vector('u8', textVector(selectedFixture.id)),
           tx.pure.vector('u8', textVector(selectedFixture.name)),
           tx.pure.vector('u8', textVector(selectedFixture.home)),
           tx.pure.vector('u8', textVector(selectedFixture.away)),
          tx.pure.vector('u8', textVector(selectedFixture.leagueLabel)),
          tx.pure.vector('u8', textVector(selectedFixture.sport)),
          tx.pure.vector('u8', textVector(activeMarket)),
          tx.pure.u8(prediction),
           tx.pure.u64(oddsBps),
           tx.pure.u64(BigInt(matchStartMs)),
           tx.pure.u64(BigInt(expiresAtMs)),
           tx.pure.u64(takerStake),
           makerCoin,
          tx.object('0x6'),
        ],
      });

      // Build against the same live mainnet client used for balance checks
      // before handing the PTB to the wallet. `toJSON({ client })` preserves
      // unresolved object inputs in SDK v2; some wallet extensions then try to
      // infer Coin<T>/Clock types themselves and reject them as "invalid
      // datatype". Building to BCS resolves every object reference first.
      const resolvedTransaction = Transaction.from(await tx.build({ client }));
      assertBuiltStakeAmount(resolvedTransaction, makerStake);
      // Pass a string so dApp Kit does not serialize this transaction a second
      // time with its own client. The BCS round-trip above has already
      // resolved every owned/shared object reference, including Coin<JASON>.
      const resolvedTransactionJson = await resolvedTransaction.toJSON();
      const result = await dAppKit.signAndExecuteTransaction({ transaction: resolvedTransactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'Sui rejected the sports offer transaction.');
      }
      const digest = result.Transaction.digest;
      const confirmationResult = await client.waitForTransaction({
        digest,
        include: { events: true },
      });
      if (!('Transaction' in confirmationResult) || !confirmationResult.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final status.`);
      }
      const confirmedEvents = confirmationResult.Transaction.events || [];
      const createdEvent = confirmedEvents.find((event) => event.eventType.endsWith('::OfferCreatedEvent'));
      const createdData = createdEvent ? eventJson(createdEvent) : null;
      if (!createdData) throw new Error(`Transaction ${digest} confirmed without Jason's OfferCreatedEvent.`);
      const createdMakerStake = parseEventBigInt(createdData.maker_stake);
      const createdTakerStake = parseEventBigInt(createdData.taker_stake);
      const createdOddsBps = parseEventBigInt(createdData.odds_bps);
      if (createdData.offer_id === undefined || createdData.offer_id === null || createdMakerStake !== makerStake || createdTakerStake !== takerStake || createdOddsBps !== oddsBps) {
        throw new Error(`Transaction ${digest} returned an OfferCreatedEvent that does not match the requested terms.`);
      }
      setNotice(`Offer confirmed on-chain. Digest ${digest.slice(0, 10)}…${digest.slice(-6)} · creator stake ${formatTokenAmount(makerStake, assetDecimals, 6)} ${displayTokenSymbol(currency)}.`);
      await loadOffers(true);
    } catch (submitError) {
      setNotice(submitError instanceof Error ? submitError.message : 'The sports offer transaction did not complete.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const placeHouseBet = async () => {
    if (!houseRailReady) {
      setNotice('House-funded sports wagering remains safety-locked until the v2 sportsbook ABI, House bankrolls, settlement worker, and testnet wallet previews are verified.');
      return;
    }
    if (!account) {
      openWalletPicker();
      setNotice('Connect a Sui wallet before placing a House-backed bet.');
      return;
    }
    if (!isMainnet) {
      setNotice('House sports settlement is mainnet-only. Switch the connected wallet to Sui Mainnet.');
      return;
    }
    if (houseLinesSelected.length === 0 || (accumulatorMode && houseLinesSelected.length < 2)) {
      setNotice(accumulatorMode
        ? 'Select at least two unique operator-listed fixtures for a House accumulator.'
        : 'Select an active operator-listed line from the House Book.');
      return;
    }
    if (submittingRef.current) return;

    const bankId = currency === 'SUI' ? jasonSportsConfig.houseSuiBankId : jasonSportsConfig.houseJasonBankId;
    const bookId = jasonSportsConfig.houseMarketBookId;
    const assetDecimals = currency === 'SUI' ? 9 : 6;
    const stakeBaseUnits = parseTokenAmount(stake, assetDecimals);
    const combinedOddsBps = computeHouseCombinedOddsBps(houseLinesSelected.map((line) => line.oddsBps));
    const liability = stakeBaseUnits && combinedOddsBps
      ? computeHouseBetLiability(stakeBaseUnits, combinedOddsBps)
      : null;
    const activeBank = houseBoard?.banks[currency];
    if (!bankId || !bookId || !activeBank) {
      setNotice(`The ${displayTokenSymbol(currency)} House bankroll is not configured.`);
      return;
    }
    if (!stakeBaseUnits || stakeBaseUnits <= 0n || !combinedOddsBps || !liability) {
      setNotice('Enter a valid stake and operator-listed selection within contract odds bounds.');
      return;
    }
    if (stakeBaseUnits > BigInt(activeBank.maxBet)) {
      setNotice(`Stake exceeds the ${displayTokenSymbol(currency)} House max bet.`);
      return;
    }
    if (liability > BigInt(activeBank.availableLiquidity)) {
      setNotice(`House liability exceeds available ${displayTokenSymbol(currency)} bankroll reserve.`);
      return;
    }

    const client = getWalletReadClient(mainnet);
    submittingRef.current = true;
    setIsSubmitting(true);
    setNotice(`Preparing House bet approval for ${formatTokenAmount(stakeBaseUnits, assetDecimals, 6)} ${displayTokenSymbol(currency)}.`);

    try {
      const tx = new Transaction();
      tx.setGasBudget(sportsGasBudgetMist);
      const stakeCoin = currency === 'SUI'
        ? tx.splitCoins(tx.gas, [stakeBaseUnits])[0]
        : tx.coin({ balance: stakeBaseUnits, type: jasonSportsConfig.jasonCoinType });
      tx.setSender(account.address);

      const coinTypeArg = currency === 'SUI' ? suiCoinType : jasonSportsConfig.jasonCoinType;
      if (houseLinesSelected.length === 1) {
        tx.moveCall({
          target: `${jasonSportsConfig.packageId}::sports::place_house_bet`,
          typeArguments: [coinTypeArg],
          arguments: [
            tx.object(bankId),
            tx.object(bookId),
            tx.pure.u64(BigInt(houseLinesSelected[0].lineIndex)),
            stakeCoin,
            tx.object('0x6'),
          ],
        });
      } else {
        tx.moveCall({
          target: `${jasonSportsConfig.packageId}::sports::place_house_accumulator`,
          typeArguments: [coinTypeArg],
          arguments: [
            tx.object(bankId),
            tx.object(bookId),
            tx.pure.vector('u64', houseLinesSelected.map((line) => BigInt(line.lineIndex))),
            stakeCoin,
            tx.object('0x6'),
          ],
        });
      }

      const resolvedTransaction = Transaction.from(await tx.build({ client }));
      assertBuiltStakeAmount(resolvedTransaction, stakeBaseUnits);
      const result = await dAppKit.signAndExecuteTransaction({ transaction: await resolvedTransaction.toJSON() });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'Sui rejected the House bet transaction.');
      }
      const digest = result.Transaction.digest;
      setNotice(`House bet confirmed on-chain. Digest ${digest.slice(0, 10)}…${digest.slice(-6)}.`);
      await loadHouseBoard(true);
    } catch (submitError) {
      setNotice(submitError instanceof Error ? submitError.message : 'The House bet transaction did not complete.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const acceptOffer = async (offer: OpenOffer) => {
    if (!isOfferAvailableForAcceptance(offer)) {
      setOffers((current) => current.filter((item) => item.offerId !== offer.offerId));
      setOfferNowMs(Date.now());
      setNotice('This match has started or the offer has expired. It is no longer available to accept.');
      return;
    }
    if (!sportsRailReady) {
      setNotice(sportsRailUnavailableMessage);
      return;
    }
    if (!account) {
      setWalletPickerOpen(true);
      setNotice('Connect a Sui wallet before accepting an offer.');
      return;
    }
    if (!isMainnet) {
      setNotice('Sports offers are mainnet-only. Switch the connected wallet to Sui Mainnet.');
      return;
    }
    if (offer.creator.toLowerCase() === account.address.toLowerCase()) {
      setNotice('You cannot accept your own offer.');
      return;
    }
    if (acceptingOfferId) return;

    const takerStake = BigInt(offer.takerStakeRequired);
    const asset = offerAsset(offer);
    const assetDecimals = asset === 'SUI' ? 9 : 6;
    const client = getWalletReadClient(mainnet);
    setAcceptingOfferId(offer.offerId);
    setNotice(`Rechecking the live ${asset} offer before wallet approval…`);

    try {
      const current = await client.getObject({ objectId: offer.offerId, include: { json: true } });
      const currentJson = current.object.json as Record<string, unknown> | null | undefined;
      if (!currentJson || current.object.type !== `${jasonSportsConfig.packageId}::sports::Offer<${offer.offerType}>`) {
        throw new Error('This offer changed or is no longer a SuiBets Royale sports offer. Refresh the board.');
      }
      if (String(currentJson.status) !== '0') throw new Error('This offer is no longer open.');
      if (BigInt(String(currentJson.match_start_ms)) <= BigInt(Date.now())) {
        setOffers((currentOffers) => currentOffers.filter((item) => item.offerId !== offer.offerId));
        setOfferNowMs(Date.now());
        throw new Error('This match has started. The offer was removed from the board.');
      }
      if (BigInt(String(currentJson.taker_stake_required)) !== takerStake) throw new Error('The required taker stake changed. Refresh the board.');
      if (BigInt(String(currentJson.expires_at_ms)) <= BigInt(Date.now())) throw new Error('This offer has expired.');

      const freshSuiBalance = BigInt((await client.getBalance({ owner: account.address, coinType: suiCoinType })).balance.balance);
      if (freshSuiBalance < sportsGasBudgetMist) {
        throw new Error(`Keep at least ${formatTokenAmount(sportsGasBudgetMist, 9, 3)} SUI in the wallet for offer gas.`);
      }
      if (asset === 'SUI' && freshSuiBalance < takerStake + sportsGasBudgetMist) {
        throw new Error(`This wallet needs ${formatTokenAmount(takerStake + sportsGasBudgetMist, 9, 6)} SUI including gas.`);
      }

      const tx = new Transaction();
      tx.setGasBudget(sportsGasBudgetMist);
      let takerCoin;
      if (asset === 'SUI') {
        [takerCoin] = tx.splitCoins(tx.gas, [takerStake]);
      } else {
        takerCoin = tx.coin({ balance: takerStake, type: offer.offerType });
      }
      tx.moveCall({
        target: `${jasonSportsConfig.packageId}::sports::accept_offer`,
        typeArguments: [offer.offerType],
        arguments: [tx.object(offer.offerId), takerCoin, tx.object('0x6')],
      });
      tx.setSender(account.address);
      const resolvedTransaction = Transaction.from(await tx.build({ client }));
      const result = await dAppKit.signAndExecuteTransaction({ transaction: await resolvedTransaction.toJSON() });
      if ('FailedTransaction' in result) throw new Error(result.FailedTransaction?.status.error?.message || 'Sui rejected the offer acceptance.');
      const digest = result.Transaction.digest;
      const confirmation = await client.waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) throw new Error(`Transaction ${digest} did not return a final status.`);
      const acceptedEvent = (confirmation.Transaction.events || []).find((event) => event.eventType.endsWith('::OfferAcceptedEvent'));
      const acceptedData = acceptedEvent ? eventJson(acceptedEvent) : null;
      if (!acceptedData || String(acceptedData.offer_id).toLowerCase() !== offer.offerId.toLowerCase() || parseEventBigInt(acceptedData.taker_stake) !== takerStake) {
        throw new Error(`Transaction ${digest} confirmed without matching acceptance terms.`);
      }
      setNotice(`Offer accepted on-chain. Digest ${digest.slice(0, 10)}…${digest.slice(-6)} · ${formatTokenAmount(takerStake, assetDecimals, 6)} ${displayTokenSymbol(asset)}.`);
      await loadOffers(true);
    } catch (acceptError) {
      setNotice(acceptError instanceof Error ? acceptError.message : 'The offer acceptance did not complete.');
    } finally {
      setAcceptingOfferId('');
    }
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
      <section className="betting-art-frame" aria-label="SuiBets Royale sports betting desk">
        <a href={import.meta.env.BASE_URL} className="betting-art-home" data-testid="link-betting-home" aria-label="Return to homepage" title="Return to homepage"><Home size={18} /></a>
          <button type="button" onClick={() => account ? void changeWallet() : openWalletPicker()} className="betting-art-wallet-hotspot inline-flex items-center justify-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.1em]" data-testid="button-betting-connect" aria-label={account ? `Change wallet ${shortenAddress(account.address)}` : 'Connect wallet'}>
          <WalletCards size={14} />
          <span>{account ? shortenAddress(account.address) : 'Connect wallet'}</span>
        </button>
        <ConnectModal key={walletModalNonce} ref={(element) => { walletModalRef.current = element; }} open={walletPickerOpen && !account} />
        <div className="betting-art-panel">
          <div className="betting-panel-intro">
            <div className="flex flex-wrap items-center gap-2"><span className="betting-kicker"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" /> LIVE SPORTS</span><span className="mono text-[9px] text-[#73878b]">SUIBETS ROYALE / P2P SPORTS BOARD</span></div>
            <a href="#offers" className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-view-offers">Open offers <span className="text-[#ddff3f]">{availableOffers.length}</span> <ArrowUpRight size={13} /></a>
            <a href="#fixtures" className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-open-bet">Open a Bet <ArrowUpRight size={13} /></a>
          </div>
          <div className="betting-desk-hero">
            <div className="betting-desk-copy">
              <span className="betting-desk-index">THE SPORTS DESK <i aria-hidden="true" /></span>
              <h1 className="display">MAKE THE<br /><em>FIRST MOVE.</em></h1>
              <p>Real fixtures. Your price. Another wallet takes the other side.</p>
            </div>
            <div className="betting-hero-console" aria-label="Live sports feed status">
              <div className="betting-hero-orbit" aria-hidden="true">
                <span className="betting-hero-orbit-ring betting-hero-orbit-ring-one" />
                <span className="betting-hero-orbit-ring betting-hero-orbit-ring-two" />
                <span className="betting-hero-orbit-core">SBR</span>
                <span className="betting-hero-orbit-satellite" />
              </div>
              <div className="betting-hero-console-data">
                <div className="betting-hero-console-status">
                  <span>ESPN FIXTURE FEED</span>
                  <strong className={loading ? 'is-loading' : error ? 'is-offline' : 'is-online'}>
                    {loading ? 'SYNCING' : error ? 'OFFLINE' : 'CONNECTED'}
                  </strong>
                </div>
                <div className="betting-hero-fixture-count">
                  <strong>{fixtures.length.toString().padStart(2, '0')}</strong>
                  <span>FIXTURES / NEXT 7 DAYS</span>
                </div>
                <div className="betting-hero-console-stats">
                  <div><span>OPEN OFFERS</span><strong>{availableOffers.length.toString().padStart(2, '0')}</strong></div>
                  <div><span>HOUSE BOOK</span><strong>{houseBoard?.configured ? 'ONLINE' : 'LOCKED'}</strong></div>
                </div>
              </div>
            </div>
          </div>

      <OpenOffersSection
        offers={availableOffers}
        loading={offersLoading}
        error={offersError}
        refreshing={offersRefreshing}
        acceptingOfferId={acceptingOfferId}
        enabled={sportsRailReady}
        visibleFixturesCount={visibleFixtures.length}
        onAccept={(offer) => void acceptOffer(offer)}
        onOpenBet={openBet}
        onRefresh={() => void loadOffers(true)}
      />

      <section id="house-book" className="betting-offers-section betting-panel-section scroll-mt-24" data-testid="house-book-section">
        <div className="betting-offers-head">
          <div>
            <span className="mono text-[9px] text-[#67c7ff]">01B / OPERATOR-PRICED RAIL</span>
            <h2 className="display">HOUSE BOOK</h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="mono text-[9px] text-[#73878b]">
              {houseBoard?.configured ? `${houseBoard.lines.filter((line) => line.active && line.matchStartMs > Date.now() && line.expiresAtMs > Date.now()).length} ACTIVE LINES` : 'LOCKED / NOT CONFIGURED'}
            </span>
            <button type="button" onClick={() => void loadHouseBoard(true)} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]">
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
        </div>
        <div className="betting-offers-layout">
          {houseBoardLoading && !houseBoard ? (
            <div className="betting-offers-skeletons" aria-label="Loading House book" aria-busy="true">
              {[1, 2].map((item) => <div className="betting-offer-skeleton" key={item} />)}
            </div>
          ) : houseBoardError ? (
            <div className="betting-offer-empty">
              <CircleAlert size={18} className="text-[#ff6955]" />
              <div>
                <span className="mono text-[9px] text-[#ff6955]">HOUSE BOOK UNAVAILABLE</span>
                <p className="mt-1 text-xs text-[#9eadaf]">{houseBoardError}</p>
              </div>
            </div>
          ) : houseBoard && houseBoard.configured && houseBoard.lines.length > 0 ? (
            <div className="betting-offers-list" role="region" aria-label="Operator-listed House lines" tabIndex={0}>
              {houseBoard.lines.map((line) => {
                const isSelected = houseLinesSelected.some((item) => item.lineIndex === line.lineIndex);
                const lineAvailable = line.active && line.matchStartMs > Date.now() && line.expiresAtMs > Date.now();
                return (
                  <article key={`${line.lineIndex}-${line.eventId}`} className="betting-open-offer-card">
                    <div className="betting-open-offer-heading">
                      <span className="betting-open-offer-league">{line.sportName} / {line.leagueName}</span>
                      <span className="betting-live-pill">{lineAvailable ? (line.marketType === 'total_goals_1_5' ? 'O/U 1.5' : 'WINNER') : 'INACTIVE'}</span>
                    </div>
                    <h3 className="betting-open-offer-match">{line.awayTeam} at {line.homeTeam}</h3>
                    <div className="betting-open-offer-details">
                      <div><span>PICK</span><strong>{formatSelectionLabel(line.marketType, line.selection, line.homeTeam, line.awayTeam)}</strong></div>
                      <div><span>HOUSE PRICE</span><strong>{(Number(line.oddsBps) / 10_000).toFixed(2)}x</strong></div>
                    </div>
                    <div className="betting-open-offer-footer">
                      <span className="betting-open-offer-time">MATCH {formatFixtureTime(new Date(line.matchStartMs).toISOString())}</span>
                      <button type="button" onClick={() => toggleHouseLine(line)} disabled={!lineAvailable && !isSelected} className="lime-button inline-flex items-center justify-center gap-2">
                        {isSelected ? 'Selected' : lineAvailable ? 'Add exact line' : 'Line unavailable'} <ArrowUpRight size={13} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="betting-offer-empty">
              <Shield size={18} className="text-[#67c7ff]" />
              <div>
                <span className="mono text-[9px] text-[#67c7ff]">HOUSE SPORTSBOOK SAFETY-LOCKED</span>
                <p className="mt-1 text-xs text-[#9eadaf]">
                  Separate SUI and {displayTokenSymbol('JASON')} House bankrolls, Match Winner, Soccer Over/Under 1.5 Goals, and House Accumulators (up to 100x) are ready in source. Live placement stays locked until the upgraded package ABI, bankrolls, and testnet wallet previews are verified.
                </p>
              </div>
              <button type="button" onClick={() => changeRail('house')} className="outline-button ml-auto inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]">
                Preview House slip <ArrowUpRight size={13} />
              </button>
            </div>
          )}
        </div>
      </section>

      <section id="fixtures" className="betting-panel-section scroll-mt-24 pb-8">
        <div className="betting-section-head">
           <div><span className="mono text-[9px] text-[#ff2dbd]">02 / LIVE FIXTURES</span><h2 className="display mt-3 text-5xl text-[#f7f8ff] sm:text-7xl">THE BOARD</h2><p className="betting-section-subtitle mt-3">Find a matchup, name your price, let the other side come to you.</p></div>
          <button type="button" onClick={() => void loadFixtures(true)} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" disabled={refreshing}><RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh</button>
        </div>
        <div className="betting-filter-toolbar mt-7">
          <div className="betting-sport-filter">
            <span className="betting-control-label"><Filter size={14} /> Sport</span>
            <div className="betting-filter-row">
              {sports.map((sport) => {
                const count = sport === 'All sports' ? fixtures.length : sportCounts.get(sport) || 0;
                return (
                  <button
                    key={sport}
                    type="button"
                    onClick={() => chooseSport(sport)}
                    className={`betting-filter ${activeSport === sport ? 'is-active' : ''}`}
                    aria-pressed={activeSport === sport}
                    data-testid={`filter-sport-${sport.toLowerCase().replaceAll(' ', '-')}`}
                  >
                    {sport}<span className="betting-filter-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <label className="betting-league-picker" htmlFor="fixture-league-filter">
            <span className="betting-control-label">League</span>
            <select
              id="fixture-league-filter"
              className="betting-league-select"
              value={activeLeague}
              onChange={(event) => chooseLeague(event.target.value)}
              data-testid="filter-fixture-league"
            >
              <option value="all">All leagues ({sportFixtures.length})</option>
              {leagueFilterGroups.map((group) => (
                <optgroup key={group.sport} label={group.sport}>
                  {group.leagues.map((league) => {
                    const id = getLeagueFilterId(league);
                    return <option key={id} value={id}>{league.leagueLabel} ({leagueCounts.get(id) || 0})</option>;
                  })}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
        <div className="betting-results-summary" role="status" aria-live="polite" data-testid="fixture-results-summary">
          <span><strong>{visibleFixtures.length}</strong> {visibleFixtures.length === 1 ? 'fixture' : 'fixtures'}</span>
          <span><strong>{fixtureGroups.length}</strong> {fixtureGroups.length === 1 ? 'league' : 'leagues'}</span>
          <span>{activeLeague === 'all' ? activeSport : selectedLeague?.leagueLabel}</span>
          <span>Next 7 days</span>
        </div>
        <div className="betting-board-layout mt-8">
          <div className="betting-board-feed">
            {feedNote && <p className={`flex items-center gap-2 text-[11px] ${feedWarning ? 'text-[#ffdf5d]' : 'text-[#73878b]'}`} role={feedWarning ? 'status' : undefined}>{feedWarning ? <CircleAlert size={13} className="shrink-0 text-[#ffdf5d]" /> : <Check size={13} className="shrink-0 text-[#ddff3f]" />} {feedNote}</p>}
            {error && <div className="betting-state betting-state-error mt-5"><CircleAlert size={20} className="text-[#ff6955]" /><div><strong>Fixture feed offline</strong><p>{error}</p></div><button type="button" onClick={() => void loadFixtures()} className="outline-button ml-auto px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]">Retry</button></div>}
            {loading && <div className="grid gap-4 pt-5 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="betting-skeleton" />)}</div>}
            {!loading && !error && visibleFixtures.length === 0 && <div className="betting-state mt-5" data-testid="fixture-empty-state"><CalendarDays size={22} className="shrink-0 text-[#67c7ff]" /><div><strong>{selectedLeague ? `No upcoming ${selectedLeague.leagueLabel} fixtures in the seven-day window.` : activeSport === 'All sports' ? 'No upcoming fixtures in the seven-day window.' : `No upcoming ${activeSport} fixtures in the seven-day window.`}</strong><p>Try another league or refresh the fixture schedule.</p></div></div>}
            {!loading && visibleFixtures.length > 0 && <div className="betting-league-groups pt-5">{fixtureGroups.map((group) => <section key={group.id} className="betting-league-group" aria-label={`${group.leagueLabel} fixtures`} data-testid={`league-group-${group.id.replace(/[^a-z0-9]+/gi, '-')}`}><header className="betting-league-group-head"><div><span className="betting-league-sport">{group.sportLabel}</span><h3 className="betting-league-title">{group.leagueLabel}</h3></div><span className="betting-league-count">{group.fixtures.length} {group.fixtures.length === 1 ? 'fixture' : 'fixtures'}</span></header><div className="betting-fixtures-grid grid gap-4 md:grid-cols-2 xl:grid-cols-3">{group.fixtures.map((fixture) => <FixtureCard key={fixture.id} fixture={fixture} onSelect={selectFixture} selected={legs.some((leg) => leg.fixture.id === fixture.id)} />)}</div></section>)}</div>}
          </div>
           <Betslip
             rail={bettingRail}
              setRail={changeRail}
             fixture={selectedFixture}
             marketType={marketType}
             selection={selection}
              onPickChange={changePick}
             odds={odds}
             setOdds={setOdds}
             stake={stake}
             setStake={setStake}
             currency={currency}
             setCurrency={setCurrency}
             account={account}
             notice={notice}
             onStage={() => void stageOffer()}
             onPlaceHouseBet={() => void placeHouseBet()}
             enabled={sportsRailReady}
             houseEnabled={houseRailReady}
             isSubmitting={isSubmitting}
             legs={legs}
             accumulatorMode={accumulatorMode}
              onAccumulatorModeChange={changeAccumulatorMode}
             onRemoveLeg={removeLeg}
             onLegOddsChange={changeLegOdds}
             houseBoard={houseBoard}
             houseLinesSelected={houseLinesSelected}
             setHouseLinesSelected={setHouseLinesSelected}
             onRemoveHouseLine={removeHouseLine}
              slipExpanded={slipExpanded}
              onToggleSlip={() => setSlipExpanded((current) => !current)}
           />
        </div>
      </section>

      <section className="betting-market-strip border-y border-white/10">
        <div className="betting-panel-section grid gap-8 py-8 lg:grid-cols-[1fr_auto] lg:items-center">
           <div><span className="mono text-[9px] text-[#67c7ff]">03 / SBR P2P MARKETS</span><h2 className="display mt-3 text-5xl text-[#f7f8ff]">YOUR CALL.<br /><span className="text-[#ff2dbd]">YOUR TERMS.</span></h2><p className="mt-5 max-w-xl text-sm leading-relaxed text-[#9eadaf]">This desk is connected to the real fixture feed. New offers and offer acceptance stay read-only in the browser until the package and settlement flow pass release review.</p></div>
           <div className="betting-market-status"><Sparkles size={24} className="text-[#ddff3f]" /><div><span className="mono text-[9px] text-[#ddff3f]">MARKET STATUS</span><strong className="mt-2 block text-2xl text-[#f7f8ff]">{sportsRailReady ? 'Mainnet rail configured' : 'Browser signing paused'}</strong><span className="mt-2 block text-xs leading-relaxed text-[#9eadaf]">{sportsRailReady ? 'SuiBets Royale sports package verified for wallet actions' : sportsRailUnavailableMessage}</span></div></div>
        </div>
      </section>
        </div>
      </section>

    </main>
  );
}