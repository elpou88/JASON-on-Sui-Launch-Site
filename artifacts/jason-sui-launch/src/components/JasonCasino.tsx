import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  Check,
  CircleDollarSign,
  CircleDot,
  Dices,
  Gamepad2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Spade,
  Users,
  WalletCards,
  X,
  Zap,
} from 'lucide-react';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import type { SuiClientTypes } from '@mysten/sui/client';
import { Transaction, type TransactionArgument } from '@mysten/sui/transactions';
import { Link } from 'wouter';
import slotRoomAfterburnArt from '@/assets/slot-rooms/afterburn.jpg';
import slotRoomChronodriftArt from '@/assets/slot-rooms/chronodrift.jpg';
import slotRoomJadefireArt from '@/assets/slot-rooms/jadefire.jpg';
import slotRoomSunforgeArt from '@/assets/slot-rooms/sunforge.jpg';
import slotRoomTidalVaultArt from '@/assets/slot-rooms/tidal-vault.jpg';
import houseSicboArt from '@/assets/upcoming-games/sicbo.png';
import houseCrapsArt from '@/assets/upcoming-games/craps.png';
import houseWarArt from '@/assets/upcoming-games/war.png';
import houseDragonTigerArt from '@/assets/upcoming-games/dragon-tiger.png';
import houseBingoArt from '@/assets/upcoming-games/bingo.png';
import houseDartsArt from '@/assets/upcoming-games/darts.png';
import houseThreeDoorsArt from '@/assets/upcoming-games/three-doors.png';
import houseTeddyPickerArt from '@/assets/upcoming-games/teddy-picker.png';
import houseDuckRaceArt from '@/assets/upcoming-games/duck-race.png';
import battlefieldArt from '@/assets/upcoming-games/battlefield.png';
import dominoesArt from '@/assets/upcoming-games/dominoes.png';
import hangmanArt from '@/assets/upcoming-games/hangman.png';
import { getReadClient, getWalletReadClient } from '@/lib/dapp-kit';
import { displayTokenSymbol } from '@/lib/brand';
import { LiveCasinoChat } from '@/components/LiveCasinoChat';
import { BlackjackArenaDemo } from '@/components/BlackjackArenaDemo';
import { LiveAvatar } from '@/components/LiveAvatar';
import { PokerTableOnchain } from '@/components/PokerTableOnchain';
import PracticeGamePack, { type PracticeGameId } from '@/components/PracticeGamePack';
import { JasonPaidBingoRoom } from '@/components/JasonPaidBingoRoom';
import RoyalVipPassport from '@/components/RoyalVipPassport';
import SharedGamesRoom from '@/components/SharedGamesRoom';
import { BROWSER_WAGERING_ENABLED } from '@/lib/browser-wagering';
import './jason-casino-games.css';
import './jason-casino-premium.css';
import {
  expectedStructType,
  buildCasinoTarget,
  paidBingoPendingReleaseChecks,
  houseGamesPendingReleaseChecks,
  loadCasinoConfig,
  parseHouseObject,
  parseRevenueConfig,
  requiredLiquidityMist,
  type ValidatedHouse,
  worstCasePayoutPercent,
} from '@/lib/casino-config';
import {
  normalizeSuiAddress,
  readFungibleBalance,
} from '@/lib/sui-coin-discovery';
import {
  HOUSE_GAME_IDS,
  decodeSicBoOutcome,
  expectedHouseGamePayoutBps,
  expectedHouseGameWin,
  formatSicBoOutcome,
  houseGameOutcomeBounds,
  isHouseGameId,
  isHouseGamePayoutCapSufficient,
  isValidHouseGameOutcome,
  requiredHouseGamePayoutBps,
} from '@/lib/house-game-rules';

type GameId =
  | 'jackpot' | 'wheel' | 'dice' | 'blackjack' | 'plinko' | 'poker'
  | 'coinflip' | 'rps' | 'limbo' | 'mines' | 'keno' | 'hilo' | 'range' | 'tower' | 'baccarat'
  | 'crash' | 'sicbo' | 'craps' | 'casinoWar' | 'dragonTiger' | 'bingo' | 'darts' | 'threeDoors' | 'teddyPicker' | 'duckRace';
type PlinkoRisk = 'low' | 'medium' | 'high';
type PlinkoDropState = 'ready' | 'dropping' | 'settled';
type WagerAsset = 'sui' | 'jason';
type SubmittedRound = { game: string; digest: string };
type PendingCasinoCommitment = {
  id: string | null;
  asset: WagerAsset;
  game: GameId;
  stake: bigint;
  target: number;
  above: boolean;
  deadlineMs: bigint | null;
  digest?: string;
};
type StoredCasinoCommitmentIntent = {
  owner: string;
  network: string;
  packageId: string;
  asset: WagerAsset;
  game: GameId;
  stake: string;
  target: number;
  above: boolean;
  commitmentId: string | null;
  commitDigest: string | null;
  revealDigest: string | null;
  deadlineMs: string | null;
  createdAt: number;
};
type PlaySettlement = {
  digest: string;
  game: GameId;
  asset: WagerAsset;
  target: number;
  stake: bigint;
  fee: bigint;
  outcome: number;
  payout: bigint;
  won: boolean;
};
type PayoutClaim = {
  id: string;
  asset: WagerAsset;
  amount: bigint;
};
type ArcadeReveal = {
  game: GameId;
  target: number;
  outcome: number;
  stake: bigint;
  payout: bigint;
  won: boolean;
  phase: 'revealing' | 'revealed';
};
type BlackjackSessionView = {
  id: string;
  player: string;
  wager: bigint;
  playerCards: number[];
  dealerCards: number[];
  playerTotal: number;
  dealerTotal: number;
  status: number;
};
type JasonBlackjackTableSeatView = {
  occupied: boolean;
  ready: boolean;
  player: string;
  stake: bigint;
  playerCards: number[];
  status: number;
  result: number;
  payout: bigint;
  fee: bigint;
  actionSeq: bigint;
  timedOut: boolean;
};
type JasonBlackjackTableView = {
  id: string;
  objectVersion: bigint;
  schemaVersion: bigint;
  host: string;
  phase: number;
  round: bigint;
  actionSeq: bigint;
  turnSeat: number;
  turnDeadlineMs: bigint;
  lobbyDeadlineMs: bigint;
  dealerCards: number[];
  dealerResolved: boolean;
  seats: JasonBlackjackTableSeatView[];
};
type JasonBlackjackLobbyView = JasonBlackjackTableView;
type CasinoLeaderboardEntry = {
  rank: number;
  playerAddress: string;
  gamesPlayed: number;
  wins: number;
  winRate: number;
  totalStaked: string;
  totalPayout: string;
  bestPayout: string;
  lastPlayedAt: string | null;
};
type CasinoRoundHistoryEntry = {
  digest: string;
  playerAddress: string;
  network: string;
  packageId: string;
  game: GameId;
  asset: WagerAsset;
  outcome: number;
  stake: string;
  payout: string;
  net: string;
  fee: string;
  won: boolean;
  chainRound: string | null;
  createdAt: string;
};
type HouseStatus = ValidatedHouse & {
  checkedNetwork: string;
  checkedAt: Date;
};
type JasonCoinClient = Pick<SuiClientTypes.TransportMethods, 'getBalance'>;
type WalletBalances = {
  asset: bigint;
  sui: bigint;
};

const casinoConfig = loadCasinoConfig();
const mistPerSui = 1_000_000_000n;
// Keep this budget explicit instead of relying on the wallet extension's
// estimate. A repeat round must leave enough SUI in the wallet for its own
// gas, even when the wager is paid in JASON.
const casinoGasBudgetMist = 100_000_000n;
// A wallet can return as soon as the signature is accepted while the gRPC
// index is still catching up. The old unbounded wait made a successful
// approval look frozen forever. Keep the wait bounded and front-load the
// polls so normal rounds advance quickly without polling the network forever.
const casinoTransactionTimeoutMs = 45_000;
const casinoTransactionPollScheduleMs = [0, 250, 600, 1_200, 2_500, 5_000, 9_000, 15_000];
const wheelSpinDurationMs = 2_400;
const wheelSettleDurationMs = 650;
const diceResultRevealDurationMs = 1_200;
const arcadeResultRevealDurationMs = 1_600;
const arcadeResultHoldDurationMs = 700;
const sharedBlackjackLobbyPollMs = 4_000;
const sharedBlackjackLivePollMs = 750;
const sharedBlackjackTurnSeconds = 60;
const casinoMainnetWageringPaused = casinoConfig.network === 'mainnet';
// The browser only enables this rail when both staged settlement and the
// separate payout claim are explicitly configured. The live package must be
// checked independently because a package can expose reveal_* without the
// payout-neutral claim_* entrypoints.
const casinoWalletPreviewPlayPaused = !BROWSER_WAGERING_ENABLED || casinoMainnetWageringPaused || (casinoConfig.claimablePlayEnabled
  ? !casinoConfig.payoutClaimEnabled
  : !casinoConfig.commitRevealEnabled || !casinoConfig.payoutClaimEnabled);
const casinoFairOddsPlayPaused = !casinoConfig.fairOddsEnabled;
const allGameOptions: Array<{ id: GameId; label: string; kicker: string; description: string; icon: typeof Dices; risk: string; art: string }> = [
  { id: 'jackpot', label: 'Jackpot', kicker: '01 / slot machine', description: 'Three reels. One clean pull. Every payout is disclosed before signing.', icon: Gamepad2, risk: '6.04% edge', art: 'jason-casino-jackpot.png' },
  { id: 'wheel', label: 'Roulette Wheel', kicker: '02 / fortune wheel', description: 'Pick a stake, spin the signal, and let the on-chain outcome decide the payout.', icon: RefreshCw, risk: '5% edge', art: 'jason-casino-wheel.png' },
  { id: 'dice', label: 'High / Low', kicker: '03 / dice run', description: 'Set the line, choose your side, and roll against secure Sui randomness.', icon: Dices, risk: 'Your odds', art: 'jason-casino-dice.png' },
  { id: 'blackjack', label: 'Blackjack', kicker: '04 / full house hand', description: 'Deal a hand on-chain, then choose Hit to draw again or Stand to settle against the dealer.', icon: Spade, risk: '5% baseline edge', art: 'jason-casino-blackjack.png' },
  { id: 'plinko', label: 'Plinko', kicker: '05 / risk board', description: 'Choose a volatility lane, release the ball, and verify the landing bin on-chain.', icon: CircleDot, risk: 'Volatility', art: 'jason-casino-plinko.png' },
  { id: 'poker', label: 'Poker', kicker: '06 / no-limit arena', description: 'Open or join a shared table, fund your seat, and settle every turn through the published PokerTable contract.', icon: Spade, risk: 'Shared table', art: 'jason-casino-poker.png' },
  { id: 'coinflip', label: 'Coinflip', kicker: '07 / binary signal', description: 'Call heads or tails, then verify the coin result from the existing game package.', icon: CircleDot, risk: '5% edge', art: 'jason-casino-coinflip.png' },
  { id: 'rps', label: 'RPS', kicker: '08 / three-way duel', description: 'Choose rock, paper, or scissors. The Move event resolves the opponent and payout.', icon: Sparkles, risk: '5% edge', art: 'jason-casino-rps.png' },
  { id: 'limbo', label: 'Limbo', kicker: '09 / target run', description: 'Set a low target for a sharper multiplier and let protocol randomness pick the result.', icon: Zap, risk: 'Variable odds', art: 'jason-casino-limbo.png' },
  { id: 'mines', label: 'Mines', kicker: '10 / safe tiles', description: 'Choose one box from the 100-tile board and let the chain verify whether it is safe.', icon: ShieldAlert, risk: '25 mines / 5.5% edge', art: 'jason-casino-mines.png' },
  { id: 'keno', label: 'Keno', kicker: '11 / number draw', description: 'Pick one number from ten lanes and wait for the confirmed draw.', icon: Dices, risk: '5% edge', art: 'jason-casino-keno.png' },
  { id: 'hilo', label: 'Hi / Lo', kicker: '12 / card call', description: 'Call low or high against a protocol-random card from the live House.', icon: Spade, risk: '1.96x max', art: 'jason-casino-hilo.png' },
  { id: 'range', label: 'Range', kicker: '13 / target band', description: 'Choose the width of your winning band around the center and verify the roll.', icon: RefreshCw, risk: 'Your odds', art: 'jason-casino-range.png' },
  { id: 'tower', label: 'Tower', kicker: '14 / floor pick', description: 'Choose a floor and see whether the on-chain signal reaches your level.', icon: Gamepad2, risk: '5% edge', art: 'jason-casino-tower.png' },
  { id: 'baccarat', label: 'Baccarat', kicker: '15 / player vs banker', description: 'Call Player or Banker and settle the hand from two protocol-random draws.', icon: Spade, risk: '4.5% edge', art: 'jason-casino-baccarat.png' },
  { id: 'crash', label: 'Crash', kicker: '16 / cash-out run', description: 'Choose a cash-out multiplier, then check the on-chain crash point.', icon: Zap, risk: 'Up to 4.75×', art: 'jason-casino-crash.png' },
  { id: 'sicbo', label: 'Sic Bo', kicker: '17 / three dice', description: 'Call low or high on three Sui-random dice.', icon: Dices, risk: '1.90× gross', art: 'jason-casino-dice.png' },
  { id: 'craps', label: 'Craps', kicker: '18 / pass line', description: 'Take the pass line through a bounded, fully on-chain dice sequence.', icon: Dices, risk: '1.89× gross', art: 'jason-casino-dice.png' },
  { id: 'casinoWar', label: 'Casino War', kicker: '19 / high card', description: 'Choose your side; the tied-card rule returns the stake.', icon: Spade, risk: '1.89× gross', art: 'jason-casino-blackjack.png' },
  { id: 'dragonTiger', label: 'Dragon Tiger', kicker: '20 / rank duel', description: 'Back Dragon or Tiger and verify both ranks from Move events.', icon: Spade, risk: '1.89× gross', art: 'jason-casino-baccarat.png' },
  { id: 'bingo', label: 'Bingo', kicker: '21 / 100-number cards', description: 'The planned paid table uses 100-number cards, 20 calls, and a ten-hit win rule. On-chain card purchases need a contract upgrade.', icon: CircleDot, risk: 'Upgrade required', art: 'jason-casino-keno.png' },
  { id: 'darts', label: 'Darts', kicker: '22 / target zones', description: 'Call one of four zones before the on-chain dart lands.', icon: CircleDot, risk: '3.80× gross', art: 'jason-casino-plinko.png' },
  { id: 'threeDoors', label: 'Three Doors', kicker: '23 / prize reveal', description: 'Choose a door. One pays 2.85×; the other two are busts.', icon: ShieldAlert, risk: '2.85× gross', art: 'jason-casino-jackpot.png' },
  { id: 'teddyPicker', label: 'Teddy Picker', kicker: '24 / capsule machine', description: 'Pick a capsule and reveal a fixed token-prize tier with collectible teddy artwork.', icon: Sparkles, risk: '95% gross return schedule', art: 'jason-casino-jackpot.png' },
  { id: 'duckRace', label: 'Duck Race', kicker: '25 / four-lane sprint', description: 'Choose a duck lane and reveal the Sui-random winner. This is a solo prediction, not a pooled race.', icon: Zap, risk: '3.80× gross', art: 'jason-casino-crash.png' },
];
const modernRoomInstructions: Partial<Record<GameId, string>> = {
  coinflip: 'Choose HEADS or TAILS. Your signed round reveals the coin result.',
  rps: 'Choose ROCK, PAPER, or SCISSORS. The contract generates one house throw; a matching throw returns your stake.',
  limbo: 'Choose a signal threshold from 2% to 50%. Lower thresholds are rarer and pay more when cleared.',
  mines: 'Choose one box. The signed round uses that box against a fixed 25-mine board.',
  keno: 'Choose one number from 0 to 9. The house draw is revealed after settlement.',
  hilo: 'Choose LOW for ranks 1–6 or HIGH for ranks 8–13. Rank 7 is a house loss.',
  range: 'Choose an integer band width around 50. The roll must land inside the inclusive band.',
  tower: 'Choose one of three equally likely floors. Every winning floor returns 2.85x gross.',
  baccarat: 'Choose PLAYER or BANKER. The contract compares one random 0–9 score per side; a tie returns your stake.',
  crash: 'Choose a 2×–5× cash-out. A discrete crash point is generated by Sui randomness; a successful cash-out returns 95% of the selected multiplier.',
  sicbo: 'Choose LOW (sum 4–10) or HIGH (sum 11–17). Three protocol-random dice are rolled; every triple loses.',
  craps: 'Play the pass line. Come-out 7 or 11 wins; 2, 3, or 12 loses. Other totals set a point that must repeat before a seven.',
  casinoWar: 'Choose PLAYER or HOUSE. The higher protocol-random rank wins; equal ranks push and return the stake.',
  dragonTiger: 'Choose DRAGON (player rank) or TIGER (house rank). Higher rank wins; equal ranks push.',
  bingo: 'Planned paid rules: choose up to 100 cards, each with 100 unique numbers from 1–200. The round draws 20 numbers; cards with at least 10 hits win at 1.60× gross. This paid-card contract is not live yet.',
  darts: 'Choose one of four marked target zones. Sui randomness selects the hit zone; an exact match returns 3.80× gross.',
  threeDoors: 'Choose A, B, or C. The contract selects the prize door; a match returns 2.85× gross.',
  teddyPicker: 'Choose a capsule lane. The prize table is fixed on-chain: 35% empty, 30% standard, 20% rare, 10% premium, and 5% legendary.',
  duckRace: 'Pick one of four lanes before signing. Move selects the winner uniformly; an exact match returns 3.80× gross. This is a single-player prediction, not a shared pool.',
};
const modernRoomRules: Partial<Record<GameId, string>> = {
  jackpot: 'RULE / 1,000 equal reel results · published RTP 93.96% · house edge 6.04%',
  wheel: 'RULE / 12 equal slots · five slots pay 1.50x, one pays 3.90x · RTP 95%',
  dice: 'RULE / UNDER wins on roll ≤ line · ABOVE wins on roll > line',
  blackjack: 'TURN-BASED / Hit draws one card · Stand reveals the dealer and settles the hand · natural returns 2.30x',
  plinko: 'RULE / eight binary bounces · one of nine bins · payout follows the selected risk lane',
   coinflip: 'RULE / 50% hit chance · matching side returns 1.90x gross · RTP 95%',
   rps: 'RULE / 1/3 push, 1/3 loss, 1/3 win · win returns 1.85x · RTP 95%',
   limbo: 'RULE / signal 1–100 ≤ threshold · gross return 95 ÷ threshold · RTP ≤95%',
  mines: 'RULE / 100 boxes · 25 fixed mines · selected safe box returns 1.26x gross · RTP 94.5%',
  keno: 'RULE / exact match on one of ten numbers · winning return is 9.50x gross · RTP 95%',
  hilo: 'RULE / LOW is 1–6 · HIGH is 8–13 · rank 7 returns 0x',
   range: 'RULE / 100 equal rolls · band contains exactly the selected width · payout is 95 ÷ width',
   tower: 'RULE / exact floor match · each floor returns 2.85x · RTP 95%',
   baccarat: 'RULE / higher single digit wins · PLAYER 1.90x · BANKER 1.90x · tie push',
  crash: 'RULE / cash-out 2×–5× · chance is 1 ÷ multiplier · scheduled return 95% before the fee',
   sicbo: 'RULE / three six-sided dice · LOW 4–10 · HIGH 11–17 · every triple loses · payout 1.90×',
  craps: 'RULE / pass line · bounded to 32 point rolls · pass payout 1.89×',
  casinoWar: 'RULE / two 13-rank cards · high rank wins · ties push · payout 1.89×',
  dragonTiger: 'RULE / two 13-rank cards · higher side wins · ties push · payout 1.89×',
  bingo: 'PLANNED PAID RULE / 100 unique numbers per card · 1–200 pool · 20 calls · 10 hits · 1.60× gross · contract upgrade required',
  darts: 'RULE / one of four marked zones hit uniformly · exact match pays 3.80× gross',
  threeDoors: 'RULE / one prize door of three · exact match pays 2.85× gross',
  teddyPicker: 'RULE / 100 fixed prize slots · 35 empty · 30 standard · 20 rare · 10 premium · 5 legendary',
  duckRace: 'RULE / four lanes with equal odds · exact winner prediction pays 3.80× gross · no shared pool',
};
const wheelSegments = [
  { label: 'BLUE', multiplier: '1.50X', color: '#67c7ff' },
  { label: 'HOUSE', multiplier: '0X', color: '#182b42' },
  { label: 'GREEN', multiplier: '1.50X', color: '#58d7ca' },
  { label: 'HOUSE', multiplier: '0X', color: '#182b42' },
  { label: 'PURPLE', multiplier: '1.50X', color: '#9a8cff' },
  { label: 'HOUSE', multiplier: '0X', color: '#182b42' },
  { label: 'RED', multiplier: '1.50X', color: '#ff5d6c' },
  { label: 'HOUSE', multiplier: '0X', color: '#182b42' },
  { label: 'BLUE', multiplier: '1.50X', color: '#67c7ff' },
  { label: 'HOUSE', multiplier: '0X', color: '#182b42' },
  { label: 'YELLOW', multiplier: '3.90X', color: '#f6d777' },
  { label: 'HOUSE', multiplier: '0X', color: '#182b42' },
];
// The published Move package generates twelve wheel outcomes (0–11).
// Keep the animation aligned with the event's slot numbering.
const wheelArtworkSegmentDegrees = 360 / wheelSegments.length;

function shortenAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function normalizedSuiAddress(address: string | undefined) {
  if (!address) return '';
  const value = address.trim().toLowerCase().replace(/^0x/, '');
  return /^[0-9a-f]+$/.test(value) ? value.padStart(64, '0') : value;
}

function sameSuiAddress(left: string | undefined, right: string | undefined) {
  return Boolean(left && right && normalizedSuiAddress(left) === normalizedSuiAddress(right));
}

function gameCode(game: GameId) {
  if (game === 'poker') throw new Error('Poker preview is not connected to a settlement contract.');
  const codes: Record<Exclude<GameId, 'poker'>, number> = {
    jackpot: 0, wheel: 1, dice: 2, blackjack: 3, plinko: 4,
    coinflip: 5, rps: 6, limbo: 7, mines: 8, keno: 9,
    hilo: 10, range: 11, tower: 12, baccarat: 13,
    crash: 14, sicbo: 15, craps: 16, casinoWar: 17, dragonTiger: 18,
    bingo: 19, darts: 20, threeDoors: 21, teddyPicker: 22, duckRace: 23,
  };
  return codes[game];
}

function gameFromCode(code: number): GameId | null {
  return allGameOptions.find((option) => {
    try {
      return gameCode(option.id) === code;
    } catch {
      return false;
    }
  })?.id ?? null;
}

function normalizeMoveType(value: string) {
  return value
    .replace(/0x([0-9a-f]{1,64})/gi, (_match, address: string) => `0x${address.padStart(64, '0')}`)
    .replace(/\s+/g, '')
    .toLowerCase();
}

function casinoCommitmentStorageKey(network: string, packageId: string, owner: string) {
  return `jason-casino-pending-commitment:${network}:${packageId.toLowerCase()}:${normalizedSuiAddress(owner)}`;
}

function readStoredCasinoCommitment(key: string): StoredCasinoCommitmentIntent | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredCasinoCommitmentIntent>;
    if (
      typeof value.owner !== 'string'
      || typeof value.network !== 'string'
      || typeof value.packageId !== 'string'
      || (value.asset !== 'sui' && value.asset !== 'jason')
      || typeof value.game !== 'string'
      || typeof value.stake !== 'string'
      || !Number.isInteger(value.target)
      || typeof value.above !== 'boolean'
      || typeof value.createdAt !== 'number'
    ) return null;
    return {
      owner: value.owner,
      network: value.network,
      packageId: value.packageId,
      asset: value.asset,
      game: value.game as GameId,
      stake: value.stake,
      target: value.target!,
      above: value.above,
      commitmentId: typeof value.commitmentId === 'string' ? value.commitmentId : null,
      commitDigest: typeof value.commitDigest === 'string' ? value.commitDigest : null,
      revealDigest: typeof value.revealDigest === 'string' ? value.revealDigest : null,
      deadlineMs: typeof value.deadlineMs === 'string' ? value.deadlineMs : null,
      createdAt: value.createdAt,
    };
  } catch {
    return null;
  }
}

function saveStoredCasinoCommitment(key: string, intent: StoredCasinoCommitmentIntent) {
  try {
    window.localStorage.setItem(key, JSON.stringify(intent));
  } catch (error) {
    console.warn('Could not persist the pending casino commitment in this browser.', error);
  }
}

async function loadOwnedCasinoCommitments(
  network: NonNullable<typeof casinoConfig.network>,
  owner: string,
): Promise<PendingCasinoCommitment[]> {
  const client = getWalletReadClient(network);
  const pending: PendingCasinoCommitment[] = [];
  let cursor: string | null = null;

  do {
    const page: SuiClientTypes.ListOwnedObjectsResponse<{ json: true }> = await client.listOwnedObjects({
      owner,
      limit: 50,
      cursor,
      include: { json: true } as const,
    });
    for (const owned of page.objects) {
      const type = normalizeMoveType(owned.type);
      const asset = (['sui', 'jason'] as const).find((candidate) => {
        const coinType = candidate === 'sui' ? '0x2::sui::SUI' : casinoConfig.jasonCoinType;
        return type === normalizeMoveType(`${casinoConfig.packageId}::casino::RoundCommitment<${coinType}>`);
      });
      if (!asset) continue;
      const fields = owned.json && typeof owned.json === 'object'
        ? ('fields' in owned.json && owned.json.fields && typeof owned.json.fields === 'object'
          ? owned.json.fields as Record<string, unknown>
          : owned.json as Record<string, unknown>)
        : {};
      const game = gameFromCode(eventNumber(fields.game));
      const stake = parseEventBigInt(fields.wager);
      const target = eventNumber(fields.target);
      const aboveValue = moveScalar(fields.above);
      const above = aboveValue === true || aboveValue === 'true';
      if (
        !sameSuiAddress(typeof fields.player === 'string' ? fields.player : undefined, owner)
        || !game
        || stake === null
        || !Number.isInteger(target)
        || (aboveValue !== true && aboveValue !== false && aboveValue !== 'true' && aboveValue !== 'false')
      ) {
        throw new Error('A wallet-owned casino commitment has invalid owner or wager data. It remains locked for safety.');
      }
      const deadlineMs = parseEventBigInt(fields.reveal_deadline_ms);
      pending.push({
        id: owned.objectId,
        asset,
        game,
        stake,
        target,
        above,
        deadlineMs,
      });
    }
    cursor = page.hasNextPage ? page.cursor : null;
    if (page.hasNextPage && !cursor) {
      throw new Error('The wallet returned an incomplete casino commitment list.');
    }
  } while (cursor);

  return pending;
}

const plinkoRiskTargets: Record<PlinkoRisk, number> = { low: 0, medium: 1, high: 2 };
const plinkoRiskLabels: Record<PlinkoRisk, string> = { low: 'LOW', medium: 'MEDIUM', high: 'HIGH' };
const plinkoAdvertisedMaxPayoutBps = 500n;
const plinkoBins = Array.from({ length: 9 }, (_, index) => index);
const minesFixedMineCount = 25;

function plinkoPayoutBps(risk: PlinkoRisk, bin: number) {
  if (risk === 'low') {
    return [270, 135, 110, 90, 70, 90, 110, 135, 270][bin] ?? 0;
  }
  if (risk === 'medium') {
    return [500, 250, 150, 75, 0, 75, 150, 250, 500][bin] ?? 0;
  }
  return [500, 300, 120, 0, 0, 0, 120, 300, 500][bin] ?? 0;
}

function plinkoMultiplierLabel(risk: PlinkoRisk, bin: number) {
  return `${(plinkoPayoutBps(risk, bin) / 100).toFixed(2)}x`;
}

function gameTarget(game: GameId, diceLine: number, plinkoRisk: PlinkoRisk, arcadeChoice = 0) {
  if (game === 'poker') throw new Error('Poker preview is not connected to a settlement contract.');
  if (game === 'dice') return diceLine;
  if (game === 'plinko') return plinkoRiskTargets[plinkoRisk];
  if (game === 'limbo' || game === 'range' || game === 'crash') return arcadeChoice;
  return arcadeChoice;
}

const housePackGameIds: GameId[] = HOUSE_GAME_IDS.filter((game) => game !== 'bingo');
const houseGameArtwork: Partial<Record<GameId, string>> = {
  sicbo: houseSicboArt,
  craps: houseCrapsArt,
  casinoWar: houseWarArt,
  dragonTiger: houseDragonTigerArt,
  bingo: houseBingoArt,
  darts: houseDartsArt,
  threeDoors: houseThreeDoorsArt,
  teddyPicker: houseTeddyPickerArt,
  duckRace: houseDuckRaceArt,
};
const sharedRoomOptions = [
  {
    id: 'shared-horse',
    room: 'horse' as const,
    label: 'Horse-Race Pools',
    kicker: 'SHARED POOL / HORSE-RACE',
    description: 'Enter a public pool, pick a runner, and inspect entries before any move.',
    icon: Dices,
  },
  {
    id: 'shared-tic',
    room: 'tic' as const,
    label: 'Tic-Tac-Toe',
    kicker: 'HEAD-TO-HEAD / SHARED TABLE',
    description: 'Join an open table and inspect both seats, turns, and the board state.',
    icon: Users,
  },
];
const hiddenPracticeOptions: Array<{
  id: PracticeGameId;
  label: string;
  kicker: string;
  description: string;
  icon: typeof Dices;
  art: string;
}> = [
  {
    id: 'battlefield-pvp',
    label: 'Battlefield',
    kicker: 'LOCAL PRACTICE / HIDDEN-FLEET',
    description: 'Play a private hot-seat prototype on this device.',
    icon: ShieldAlert,
    art: battlefieldArt,
  },
  {
    id: 'dominoes',
    label: 'Dominoes',
    kicker: 'LOCAL PRACTICE / PRIVATE-HAND',
    description: 'Draw, match, and empty a domino hand in local practice.',
    icon: Dices,
    art: dominoesArt,
  },
  {
    id: 'hangman',
    label: 'Hangman',
    kicker: 'LOCAL PRACTICE / WORD GUESS',
    description: 'Solve a practice word before the guesses run out.',
    icon: Gamepad2,
    art: hangmanArt,
  },
];
const practiceGameLabel = (gameId: PracticeGameId) =>
  hiddenPracticeOptions.find((game) => game.id === gameId)?.label
  || allGameOptions.find((game) => game.id === gameId)?.label
  || 'Practice room';
const newGameIds: GameId[] = ['coinflip', 'rps', 'limbo', 'mines', 'keno', 'hilo', 'range', 'tower', 'baccarat', ...housePackGameIds];
const gameOptions = allGameOptions.filter((game) =>
  housePackGameIds.includes(game.id)
  || casinoConfig.newGamesEnabled
  || !newGameIds.includes(game.id),
);
const casinoUiGameOptions = gameOptions.filter((game) => game.id !== 'poker');
const arcadeChoiceOptions: Record<string, string[]> = {
  coinflip: ['HEADS', 'TAILS'],
  rps: ['ROCK', 'PAPER', 'SCISSORS'],
  limbo: ['2%', '5%', '10%', '20%', '50%'],
  mines: Array.from({ length: 100 }, (_, index) => `BOX ${String(index + 1).padStart(2, '0')}`),
  keno: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
  hilo: ['LOW', 'HIGH'],
  range: ['5%', '10%', '20%', '30%', '40%', '50%'],
  tower: ['FLOOR 1', 'FLOOR 2', 'FLOOR 3'],
  baccarat: ['PLAYER', 'BANKER'],
  crash: ['2× CASH-OUT', '3× CASH-OUT', '4× CASH-OUT', '5× CASH-OUT'],
  sicbo: ['LOW · 4–10', 'HIGH · 11–17'],
  craps: ['PASS LINE'],
  casinoWar: ['PLAYER', 'HOUSE'],
  dragonTiger: ['DRAGON', 'TIGER'],
  bingo: ['CELL A', 'CELL B', 'CELL C', 'CELL D'],
  darts: ['BULL', 'TRIPLE 20', 'TRIPLE 19', 'OUTER RING'],
  threeDoors: ['DOOR A', 'DOOR B', 'DOOR C'],
  teddyPicker: ['CAPSULE 01', 'CAPSULE 02', 'CAPSULE 03', 'CAPSULE 04'],
  duckRace: ['DUCK 01', 'DUCK 02', 'DUCK 03', 'DUCK 04'],
};

const slotRooms = [
  { id: 'afterburn', title: 'Neon Afterburn', subtitle: '01 / IGNITION', feature: 'Expanding-wild free spins', tagline: 'BURN BRIGHT', accent: '#ff5b8d', artwork: slotRoomAfterburnArt },
  { id: 'tidal-vault', title: 'Tidal Vault', subtitle: '02 / DEEP CURRENT', feature: 'Three protocol-random treasure reveals', tagline: 'DIVE DEEP', accent: '#63d9dc', artwork: slotRoomTidalVaultArt },
  { id: 'sunforge', title: 'Sunforge Reels', subtitle: '03 / SOLAR FLARE', feature: 'Expanded-reel bonus spins', tagline: 'FORGE YOUR FATE', accent: '#ffc66b', artwork: slotRoomSunforgeArt },
  { id: 'chronodrift', title: 'Chronodrift', subtitle: '04 / TIME SLIP', feature: 'Three multiplier-step free spins', tagline: 'BEND THE MOMENT', accent: '#a99aff', artwork: slotRoomChronodriftArt },
  { id: 'jadefire-fortune', title: 'Jadefire Fortune', subtitle: '05 / GREEN EMBER', feature: 'Free-spin chain with retriggers', tagline: 'FOLLOW THE EMBER', accent: '#b5db79', artwork: slotRoomJadefireArt },
] as const;

function arcadeChoiceValue(game: GameId, choice: number) {
  if (game === 'limbo') return [2, 5, 10, 20, 50][choice] ?? 2;
  if (game === 'range') return [5, 10, 20, 30, 40, 50][choice] ?? 5;
  if (game === 'crash') return [2, 3, 4, 5][choice] ?? 2;
  return choice;
}

function grossReturnMultiplierLabel(payout: bigint, stake: bigint) {
  if (stake <= 0n || payout <= 0n) return '0.00×';
  const payoutBps = payout * 100n / stake;
  const whole = payoutBps / 100n;
  const fractional = String(payoutBps % 100n).padStart(2, '0');
  return `${whole}.${fractional}×`;
}

function arcadeOutcomeBounds(game: GameId): [number, number] {
  if (isHouseGameId(game)) return houseGameOutcomeBounds(game);
  if (game === 'coinflip') return [0, 1];
  if (game === 'rps' || game === 'tower' || game === 'baccarat') return [0, 2];
  if (game === 'limbo') return [1, 100];
  if (game === 'mines') return [0, 99];
  if (game === 'keno') return [0, 9];
  if (game === 'hilo') return [1, 13];
  if (game === 'range') return [0, 99];
  return [0, 0];
}

function blackjackTotalIsValid(total: number) {
  // The single-transaction contract deals exactly two cards. Resolved
  // two-card totals cannot be below 4 or above 21.
  return Number.isInteger(total) && total >= 4 && total <= 21;
}

function expectedArcadeWin(game: GameId, target: number, outcome: number) {
  if (isHouseGameId(game)) return expectedHouseGameWin(game, target, outcome);
  if (game === 'coinflip') return outcome === target;
  if (game === 'rps') return outcome === target || outcome === (target + 2) % 3;
  if (game === 'limbo') return outcome <= target;
  if (game === 'mines') return ((target + outcome) % 100) >= minesFixedMineCount;
  if (game === 'keno') return outcome === target;
  if (game === 'hilo') return target === 0 ? outcome <= 6 : outcome >= 8;
  if (game === 'range') {
    const lower = 50 - Math.floor(target / 2);
    const upper = lower + target - 1;
    return outcome >= lower && outcome <= upper;
  }
  if (game === 'tower') return outcome === target;
  if (game === 'baccarat') return outcome === target || outcome === 2;
  return null;
}

function arcadeOutcomeLabel(game: GameId, outcome: number, target: number) {
  if (game === 'coinflip') return outcome === 0 ? 'HEADS' : 'TAILS';
  if (game === 'rps') return ['ROCK', 'PAPER', 'SCISSORS'][outcome] || `THROW ${outcome}`;
  if (game === 'limbo') return `SIGNAL ${outcome}/100 · ${outcome <= target ? 'CLEARED' : 'MISSED'}`;
  if (game === 'mines') return `BOX ${target + 1} · ${expectedArcadeWin(game, target, outcome) ? 'SAFE BOX' : 'MINE'}`;
  if (game === 'keno') return `NUMBER ${outcome}`;
  if (game === 'hilo') return `CARD ${['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][outcome - 1] || outcome}`;
  if (game === 'range') {
    const lower = 50 - Math.floor(target / 2);
    const upper = lower + target - 1;
    return `ROLL ${outcome}/100 · ${outcome >= lower && outcome <= upper ? 'IN RANGE' : 'OUTSIDE'}`;
  }
  if (game === 'tower') return `FLOOR ${outcome + 1}`;
  if (game === 'baccarat') return ['PLAYER', 'BANKER', 'TIE'][outcome] || `RESULT ${outcome}`;
  if (game === 'crash') {
    const crashPoint = 100 / outcome;
    return `CRASH POINT ${crashPoint.toFixed(2)}× · ${crashPoint >= target ? 'CASH-OUT CLEARED' : 'BUST'}`;
  }
  if (game === 'sicbo') return formatSicBoOutcome(outcome);
  if (game === 'craps') return `COME-OUT ${Math.floor(outcome / 100)} · FINAL ${outcome % 100}`;
  if (game === 'casinoWar' || game === 'dragonTiger') {
    const playerRank = Math.floor(outcome / 100);
    const houseRank = outcome % 100;
    const cardRank = (rank: number) => ['?', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][rank] || String(rank);
    return `${game === 'casinoWar' ? 'PLAYER' : 'DRAGON'} ${cardRank(playerRank)} · ${game === 'casinoWar' ? 'HOUSE' : 'TIGER'} ${cardRank(houseRank)}`;
  }
  if (game === 'bingo') return `DRAW CELL ${['A', 'B', 'C', 'D'][outcome] || outcome}`;
  if (game === 'darts') return `DART HIT ${['BULL', 'TRIPLE 20', 'TRIPLE 19', 'OUTER RING'][outcome] || outcome}`;
  if (game === 'threeDoors') return `PRIZE BEHIND DOOR ${['A', 'B', 'C'][outcome] || outcome}`;
  if (game === 'teddyPicker') {
    const tier = outcome < 35 ? 'EMPTY' : outcome < 65 ? 'STANDARD TOKEN PRIZE' : outcome < 85 ? 'RARE TOKEN PRIZE' : outcome < 95 ? 'PREMIUM TOKEN PRIZE' : 'LEGENDARY TOKEN PRIZE';
    return `CAPSULE ${tier}`;
  }
  if (game === 'duckRace') return `DUCK ${String(outcome + 1).padStart(2, '0')} WINS`;
  if (game === 'jackpot') return `REELS ${String(outcome).padStart(3, '0')}`;
  if (game === 'wheel') return wheelSegments[outcome] ? `SLOT ${outcome} / ${wheelSegments[outcome].label}` : `SLOT ${outcome}`;
  return String(outcome);
}

function minesBoxIsMine(box: number, seed: number | null) {
  return seed !== null && ((box + seed) % 100) < minesFixedMineCount;
}

function arcadeResultExplanation(
  game: GameId,
  choice: number,
  target: number,
  outcome: number,
  won: boolean,
  payout: bigint,
  stake: bigint,
) {
  const choiceLabels = arcadeChoiceOptions[game] || [];
  const selected = choiceLabels[choice] || String(choice);
  const outcomeLabel = arcadeOutcomeLabel(game, outcome, target);
  const result = payout === stake ? 'Your stake was returned.' : won ? 'The settled return is above your stake.' : 'The settled return is below your stake.';
  if (game === 'coinflip') return `You called ${selected}. The chain returned ${outcomeLabel}; ${result}`;
  if (game === 'rps') return `You threw ${selected}. The house resolved ${outcomeLabel}; ${result}`;
  if (game === 'limbo') return `Your signal threshold was ${target}% and the chain signal was ${outcome}/100 (${outcome <= target ? 'cleared' : 'missed'}). Gross return: ${grossReturnMultiplierLabel(payout, stake)}; ${result}`;
  if (game === 'mines') return `You selected ${selected}. The confirmed on-chain result for that box was ${expectedArcadeWin(game, target, outcome) ? 'safe' : 'a mine'}; ${result}`;
  if (game === 'keno') return `You picked number ${selected}. The house drew ${outcome}; ${outcome === choice ? 'your number hit' : 'your number missed'} and ${result.toLowerCase()}`;
  if (game === 'hilo') return `You called ${selected}. The house card was ${outcomeLabel}; ${result}`;
  if (game === 'range') {
    const lower = 50 - Math.floor(target / 2);
    const upper = lower + target - 1;
    return `Your winning band was ${lower}–${upper}. The roll was ${outcome}; ${result}`;
  }
  if (game === 'tower') return `You picked ${selected}. The signal reached ${outcomeLabel}; ${result}`;
  if (game === 'baccarat') return `You backed ${selected}. The hand resolved to ${outcomeLabel}; ${result}`;
  if (game === 'crash') return `You set a ${target}× cash-out. The confirmed crash point was ${outcomeLabel}; ${result}`;
  if (game === 'sicbo') return `You called ${selected}. ${outcomeLabel}; ${result}`;
  if (game === 'craps') return `You played the pass line. ${outcomeLabel}; the point sequence is capped at 32 rolls; ${result}`;
  if (game === 'casinoWar' || game === 'dragonTiger') return `You backed ${selected}. ${outcomeLabel}; ${result}`;
  if (game === 'bingo' || game === 'darts' || game === 'threeDoors') return `You selected ${selected}. ${outcomeLabel}; ${result}`;
  if (game === 'teddyPicker') return `You selected ${selected}. The fixed prize schedule revealed ${outcomeLabel}; ${result}`;
  return `${outcomeLabel}; ${result}`;
}

function formatBlackjackEncoding(outcome: number) {
  return `0x${outcome.toString(16).padStart(2, '0').toUpperCase()}`;
}

function decodeBlackjackOutcome(outcome: number) {
  return {
    playerTotal: Math.floor(outcome / 100),
    dealerTotal: outcome % 100,
  };
}

type BlackjackComparison = 'loss' | 'push' | 'win' | 'natural';

function compareBlackjackTotals(playerTotal: number, dealerTotal: number): BlackjackComparison {
  if (playerTotal > 21) return 'loss';
  if (dealerTotal > 21) return 'win';
  if (playerTotal === dealerTotal) return 'push';
  if (playerTotal > dealerTotal) return playerTotal === 21 ? 'natural' : 'win';
  return 'loss';
}

function blackjackSettlementLabel(settlement: PlaySettlement) {
  if (settlement.payout === settlement.stake) return 'PUSH';
  return settlement.payout > settlement.stake ? 'WIN' : 'LOSS';
}

function settlementOutcomeLabel(settlement: PlaySettlement) {
  if (settlement.game === 'blackjack') {
    const { playerTotal, dealerTotal } = decodeBlackjackOutcome(settlement.outcome);
    return `PLAYER ${playerTotal} / DEALER ${dealerTotal}`;
  }
  if (settlement.game === 'plinko') {
    const { risk, bin } = decodePlinkoOutcome(settlement.outcome);
    return `RISK ${risk + 1} / BIN ${bin + 1}`;
  }
  return arcadeOutcomeLabel(settlement.game, settlement.outcome, settlement.target);
}

function settlementTokenSymbol(settlement: Pick<PlaySettlement, 'asset'>) {
  return displayTokenSymbol(settlement.asset === 'jason' ? 'JASON' : 'SUI');
}

function decodePlinkoOutcome(outcome: number) {
  return {
    risk: Math.floor(outcome / 10),
    bin: outcome % 10,
  };
}

const plinkoBinCenters = [29.4, 36.3, 43.2, 50.1, 57, 63.9, 70.8, 77.7, 84.6];

function plinkoBinCenter(bin: number) {
  return plinkoBinCenters[bin] ?? plinkoBinCenters[4];
}

function plinkoSettlementTone(settlement: PlaySettlement | null) {
  if (!settlement) return 'pending';
  const net = settlement.payout - settlement.stake;
  return net > 0n ? 'win' : net === 0n ? 'push' : 'loss';
}

function settlementHeadline(settlement: PlaySettlement) {
  if (settlement.payout === settlement.stake) return 'PUSH / STAKE RETURNED';
  if (settlement.payout > settlement.stake) {
    return 'WIN VERIFIED';
  }
  return 'LOSS SETTLED';
}

function playingCardLabel(rank: number) {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

function playingCardDescriptor(rank: number) {
  if (rank === 1) return 'ACE';
  if (rank === 11) return 'JACK';
  if (rank === 12) return 'QUEEN';
  if (rank === 13) return 'KING';
  return `RANK ${rank}`;
}

function BlackjackPlayingCard({
  rank,
  variant,
  hidden = false,
  cardIndex = 0,
}: {
  rank?: number;
  variant: 'house' | 'player';
  hidden?: boolean;
  cardIndex?: number;
}) {
  const cardStyle = { '--card-index': cardIndex } as CSSProperties;

  if (hidden) {
    return (
      <span className="casino-playing-card casino-playing-card-hidden" style={cardStyle} aria-label="Hidden dealer card">
        <span className="casino-playing-card-back-mark" aria-hidden="true">?</span>
        <small className="casino-playing-card-back-label mono">HOUSE</small>
      </span>
    );
  }

  if (rank === undefined) return null;
  const label = playingCardLabel(rank);
  /*
  const renderCasinoShell = () => (
    <main className="casino-page jason-casino-v2 min-h-[100dvh] text-[#f7f8ff]">
      {winCelebrationOpen && lastSettlement && <div className={`casino-payout-celebration ${lastSettlement.payout > 0n ? 'is-cash-out' : 'is-loss'}`} role="dialog" aria-modal="true" aria-labelledby="casino-payout-title">
        <div className="casino-payout-card">
          <button type="button" className="casino-payout-close" onClick={() => setWinCelebrationOpen(false)} aria-label="Close payout celebration"><X size={18} /></button>
          <div className="jason-payout-simple"><div><span className="mono">MOVE VERIFIED</span><strong>{settlementHeadline(lastSettlement)}</strong><b>{lastSettlement.payout > 0n ? '+' : ''}{formatTokenAmount(lastSettlement.payout, lastSettlement.asset === 'jason' ? 6 : 9, 6)} {lastSettlement.asset === 'jason' ? 'JASON' : 'SUI'}</b></div><div><span>STAKE SENT <strong>−{formatTokenAmount(lastSettlement.stake, lastSettlement.asset === 'jason' ? 6 : 9, 6)}</strong></span><span>WALLET NET <strong>{formatSignedTokenAmount(lastSettlement.payout - lastSettlement.stake, lastSettlement.asset === 'jason' ? 6 : 9, 6)}</strong></span><p>{gameOptions.find((game) => game.id === lastSettlement.game)?.label || 'Casino game'} completed on-chain.</p><button type="button" className="jason-action-button" onClick={() => setWinCelebrationOpen(false)}>{lastSettlement.payout > 0n ? 'Continue playing' : 'Close result'} <Check size={15} /></button></div></div>
        </div>
      </div>}
      <header className="jason-casino-header">
        <div className="jason-casino-header-inner">
          <a href={import.meta.env.BASE_URL} className="jason-casino-brand" data-testid="link-casino-home"><img className="h-10 w-10 rounded-full object-cover" src={`${import.meta.env.BASE_URL}suibets-royale-logo.png`} alt="" /><span><b className="display">SuiBets Royale</b><small className="mono">CASINO / SUI</small></span></a>
          <div className="jason-casino-status"><span className="jason-status-dot" /><span className="mono">{casinoConfig.network || 'OFFLINE'}</span><b>{casinoRailPaused ? 'BROWSER PAUSED' : activeHousePaused ? 'HOUSE PAUSED' : houseLoading ? 'SYNCING' : 'HOUSE LIVE'}</b><span className="jason-header-round mono">ROUND {houseStatus?.round.toString() || '—'}</span></div>
          <div className="jason-casino-wallet"><div className="jason-balance"><span className="mono">{assetLabel} BALANCE</span><strong>{walletBalanceLabel}</strong></div>{account ? <button type="button" onClick={() => void changeWallet()} className="jason-wallet-button" data-testid="button-casino-change-wallet"><WalletCards size={14} /> Change</button> : <button type="button" onClick={openWalletPicker} className="jason-wallet-button" data-testid="button-casino-connect"><WalletCards size={14} /> Connect</button>}<ConnectModal key={walletModalNonce} ref={(element) => { walletModalRef.current = element; }} open={walletPickerOpen && !account} /></div>
        </div>
      </header>
      <div id="tables" className="jason-casino-shell">
        <section className="jason-casino-gamebar" aria-label="Casino games"><div className="jason-gamebar-label"><span className="mono">CHOOSE GAME</span><strong>{activeOption.label}</strong></div><div className="jason-game-switcher">{availableGameOptions.map((game, index) => { const Icon = game.icon; const active = activeGame === game.id; return <button type="button" key={game.id} onClick={() => { if (!isSubmitting && !blackjackSession) { setActiveGame(game.id); setArcadeChoice(0); setWagerConfirmed(false); setNotice(`Table selected. Review the live limit and confirm your real ${assetLabel} wager.`); } }} className={`jason-game-tab jason-game-tab-${game.id} ${active ? 'is-active' : ''}`} style={{ '--game-art': `url(${import.meta.env.BASE_URL}${game.art})` } as CSSProperties} aria-pressed={active} data-testid={`button-casino-game-${game.id}`}><span className="jason-game-tab-number mono">{String(index + 1).padStart(2, '0')}</span><Icon size={15} /><b>{game.label}</b><small>{game.risk}</small></button>; })}</div></section>
        <div className="jason-casino-main">
          <section className={`jason-stage-card jason-stage-card-${activeGame}`} aria-label={`${activeOption.label} game stage`}>
            <div className="jason-stage-head"><div><span className="mono">{activeOption.kicker}</span><h1>{activeOption.label}</h1></div><span className={`jason-stage-state ${wagerState.toLowerCase()}`}><i /> {wagerState}</span></div>
            {renderActiveGameStage()}
          </section>
          <aside className="jason-wager-card" aria-label="Wager controls">
            <div className="jason-wager-title"><div><span className="mono">WAGER RAIL</span><h2>Set stake</h2></div><span className="jason-asset-tag mono">{assetLabel}</span></div>
            <div className="jason-wager-meta"><span>{activeOption.risk}</span><span>2.5% fee</span><span>{activeHousePaused ? 'Paused' : 'Ready'}</span></div>
            {activeGame === 'blackjack' && assetIsJason && jasonTableV2Enabled && <div className="jason-wager-moved"><span className="mono">SHARED TABLE</span><strong>Stake control is on the table.</strong><button type="button" onClick={openJasonLobbyControls}>Jump to table controls <ArrowLeft size={14} className="rotate-180" /></button></div>}
            {!(activeGame === 'blackjack' && assetIsJason && jasonTableV2Enabled) && <><label className="jason-stake-field"><span className="mono">AMOUNT / {assetLabel}</span><div><input type="number" min={houseStatus ? formatTokenAmount(houseStatus.minBet, assetDecimals, assetDecimals) : undefined} max={houseStatus ? formatTokenAmount(houseStatus.maxBet, assetDecimals, assetDecimals) : undefined} step={assetIsJason ? '0.000001' : '0.001'} value={stake} disabled={isSubmitting} onChange={(event) => { setStake(event.target.value); setWagerConfirmed(false); }} aria-label={`Wager amount in ${assetLabel}`} /><b>{assetLabel}</b></div></label><div className="jason-limit-row mono"><span>MIN {houseStatus ? formatTokenAmount(houseStatus.minBet, assetDecimals) : '—'}</span><span>MAX {houseStatus ? formatTokenAmount(houseStatus.maxBet, assetDecimals) : '—'}</span></div><div className="jason-presets">{stakePresets.map((preset) => <button key={preset.value} type="button" disabled={isSubmitting} onClick={() => { setStake(preset.value); setWagerConfirmed(false); }}>{preset.label}</button>)}</div>{tokenStake !== null && <p className="jason-exact-wager mono" data-testid="casino-exact-wager"><span>EXACT INPUT</span><strong>{formatTokenAmount(tokenStake, assetDecimals, 6)} {assetLabel}</strong><small>Signing is blocked unless the encoded stake matches this amount.</small></p>}{houseStatus && !activeHousePaused && <label className="jason-confirm"><input type="checkbox" checked={wagerConfirmed} disabled={bettingBlocked || isSubmitting || wagerOutsideLimits} onChange={(event) => setWagerConfirmed(event.target.checked)} /><span>I understand this is a real {assetLabel} wager on {casinoConfig.network || 'the network'} with a 2.5% fee.</span></label>}</>}
            {activeGame === 'blackjack' && assetIsJason && jasonTableV2Enabled ? <button type="button" className="jason-action-button" onClick={openJasonLobbyControls}>Create or join table <ArrowLeft size={15} className="rotate-90" /></button> : activeGame === 'blackjack' && blackjackSession ? <div className="jason-action-note">Use Hit / Stand on the table.</div> : activeGame === 'poker' ? <div className="jason-action-note is-warning">Preview only / wallet rail locked.</div> : <button type="button" disabled={isSubmitting || bettingBlocked || wagerOutsideLimits} onClick={() => void submitRound()} className="jason-action-button">{isSubmitting ? 'Waiting for wallet' : bettingBlocked ? (bingoCardContractUnavailable ? 'Paid Bingo upgrade required' : housePackPaused ? housePackReleaseBlockLabel : houseGamePayoutCapMismatch ? 'House payout cap too low' : activeHousePaused ? 'House paused' : wagerReserveExceeded ? 'House reserve exceeded' : houseUnderfunded ? 'House underfunded' : 'Play unavailable') : tokenStake !== null ? `Review ${formatTokenAmount(tokenStake, assetDecimals, 6)} ${assetLabel} & sign` : 'Review & sign'} <Zap size={15} /></button>}
            <p className={`jason-notice ${wagerState.toLowerCase()}`} role="status">{notice}</p>
            {houseError && <p className="jason-error"><ShieldAlert size={14} /> {houseError}</p>}{balanceError && account && <p className="jason-error"><ShieldAlert size={14} /> Wallet balance unavailable: {balanceError}</p>}
            {lastSettlement && <div className="jason-settlement" data-testid="status-casino-settlement"><div className="jason-settlement-head"><span className="mono">{blackjackSettlementLabel(lastSettlement)}</span><b>{availableGameOptions.find((game) => game.id === lastSettlement.game)?.label}</b></div><div className="jason-settlement-grid"><span>OUTCOME <b>{lastSettlement.outcome}{lastSettlement.game === 'wheel' && wheelSegments[lastSettlement.outcome] ? ` / ${wheelSegments[lastSettlement.outcome].label}` : ''}</b></span><span>NET <b className={lastSettlement.payout >= lastSettlement.stake ? 'is-positive' : 'is-negative'}>{payoutClaim ? 'PAYOUT READY TO CLAIM' : formatSignedTokenAmount(lastSettlement.payout - lastSettlement.stake, lastSettlement.asset === 'jason' ? 6 : 9, 6)} {payoutClaim ? '' : lastSettlement.asset === 'jason' ? 'JASON' : 'SUI'}</b></span></div>{payoutClaim && <div className="jason-payout-claim"><span className="mono">SEPARATE CLAIM / WALLET PREVIEW SAFE</span><strong>{formatTokenAmount(payoutClaim.amount, payoutClaim.asset === 'jason' ? 6 : 9, 6)} {displayTokenSymbol(payoutClaim.asset === 'jason' ? 'JASON' : 'SUI')}</strong><button type="button" className="jason-action-button" disabled={isSubmitting} onClick={() => void claimPayout()}>{isSubmitting ? 'Waiting for wallet' : 'Claim payout'} <Check size={15} /></button><small>The result was verified first. This approval transfers the payout only.</small></div>}<details><summary className="mono">On-chain proof</summary><a href={`https://suivision.xyz/txblock/${lastSettlement.digest}`} target="_blank" rel="noreferrer">Open transaction details</a></details></div>}
          </aside>
        </div>
        <section className="jason-support-grid">
          <details className="jason-support-card" open><summary><span><span className="mono">ROUND LOG</span><strong>Submitted rounds</strong></span><span>{submittedRounds.length}</span></summary><div className="jason-round-list">{submittedRounds.length ? submittedRounds.map((entry) => <a key={entry.digest} href={`https://suivision.xyz/txblock/${entry.digest}`} target="_blank" rel="noreferrer">{entry.game} / {entry.digest}</a>) : <p>No signed rounds in this session.</p>}</div></details>
          <details className="jason-support-card"><summary><span><span className="mono">HOUSE READ</span><strong>Settlement status</strong></span><span>{statusLabel(houseStatus, houseLoading)}</span></summary><div className="jason-house-facts"><span>Vault <b>{houseStatus ? `${formatTokenAmount(houseStatus.vaultMist, assetDecimals, 2)} ${assetLabel}` : '—'}</b></span><span>Round <b>{houseStatus?.round.toString() || '—'}</b></span><span>Network <b>{houseStatus?.checkedNetwork || casinoConfig.network || '—'}</b></span>{jasonTableError && <p className="jason-error">{jasonTableError}</p>}</div></details>
          <div className="jason-support-card jason-chat-card"><div className="jason-support-heading"><span><span className="mono">LIVE CHAT</span><strong>Table talk</strong></span></div><LiveCasinoChat network={casinoConfig.network || currentNetwork || ''} asset={assetIsJason ? 'JASON' : 'SUI'} walletAddress={account?.address} /></div>
        </section>
        <section id="leaderboard" className="jason-leaderboard" data-testid="casino-leaderboard"><div className="jason-leaderboard-head"><div><span className="mono">SETTLED ROUNDS / {assetLabel}</span><h2>House leaderboard</h2></div><span className={`mono ${casinoSaveStatus === 'error' || casinoLeaderboardError ? 'is-error' : ''}`}>{casinoSaveStatus === 'saving' ? 'SYNCING' : casinoSaveStatus === 'saved' ? 'SYNCED' : casinoSaveStatus === 'error' ? 'SYNC ERROR' : 'LIVE LEDGER'}</span></div>{casinoLeaderboardError && <p className="jason-error">{casinoLeaderboardError}</p>}{casinoLeaderboardLoading && !casinoLeaderboard.length && <p className="jason-muted">Reading settled rounds…</p>}{!casinoLeaderboardLoading && !casinoLeaderboardError && !casinoLeaderboard.length && <p className="jason-muted">No settled {assetLabel} rounds yet.</p>}{casinoLeaderboard.length > 0 && <div className="jason-leaderboard-list">{casinoLeaderboard.map((entry) => <div key={entry.playerAddress} className="jason-leaderboard-row"><span className="display">{String(entry.rank).padStart(2, '0')}</span><div><b className="mono">{shortenAddress(entry.playerAddress)}</b><small>{entry.wins} wins / {entry.gamesPlayed} games · {entry.winRate}% win rate</small></div><strong>{formatStoredTokenAmount(entry.totalPayout, assetDecimals)} <small>{assetLabel}</small></strong></div>)}</div>}</section>
      </div>
      <footer className="jason-casino-footer"><span className="display">SUIBETS ROYALE / HOUSE RULES</span><span className="mono">Every round is signed</span></footer>
    </main>
  );
  return renderCasinoShell();
  */

  return (
    <span className={`casino-playing-card casino-playing-card-${variant}`} style={cardStyle} aria-label={`${playingCardDescriptor(rank)} card`}>
      <span className="casino-playing-card-corner casino-playing-card-corner-top" aria-hidden="true">
        <strong>{label}</strong>
        <small>{variant === 'house' ? 'H' : 'P'}</small>
      </span>
      <span className="casino-playing-card-center" aria-hidden="true">
        <strong>{label}</strong>
        <i />
      </span>
      <span className="casino-playing-card-corner casino-playing-card-corner-bottom" aria-hidden="true">
        <strong>{label}</strong>
        <small>{variant === 'house' ? 'H' : 'P'}</small>
      </span>
    </span>
  );
}

function CasinoStageSignal({
  eyebrow,
  title,
  status,
  detail,
  tone = 'signal',
}: {
  eyebrow: string;
  title: string;
  status: string;
  detail: string;
  tone?: 'signal' | 'verified' | 'warning';
}) {
  return (
    <div className={`casino-stage-signal casino-stage-signal-${tone}`} aria-live="polite">
      <div className="casino-stage-signal-copy">
        <span className="mono">{eyebrow}</span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </div>
      <div className="casino-stage-signal-broadcast" aria-hidden="true">
        <span><i /> LIVE FEED</span>
        <small>PUBLIC MOVE / CAMERA 01</small>
      </div>
      <span className="casino-stage-signal-status mono"><i /> {status}</span>
    </div>
  );
}

function blackjackTableResult(result: number) {
  if (result === 3) return { label: 'NATURAL WIN', tone: 'winner' as const, payoutLabel: 'BLACKJACK' };
  if (result === 1) return { label: 'WINNER', tone: 'winner' as const, payoutLabel: 'PAID' };
  if (result === 2) return { label: 'PUSH', tone: 'push' as const, payoutLabel: 'STAKE RETURNED' };
  if (result === 4) return { label: 'FORFEIT', tone: 'loss' as const, payoutLabel: 'NO PAYOUT' };
  return { label: 'NO PAYOUT', tone: 'loss' as const, payoutLabel: 'NO PAYOUT' };
}

function parseCardVector(value: unknown) {
  let cards: unknown[];
  if (Array.isArray(value)) {
    cards = value;
  } else if (typeof value === 'string') {
    if (!value) return [];
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        cards = parsed;
      } else {
        throw new Error();
      }
    } catch {
      try {
        const normalized = value.startsWith('0x') ? value.slice(2) : value;
        const bytes = value.startsWith('0x')
          ? Uint8Array.from({ length: Math.floor(normalized.length / 2) }, (_, index) => Number.parseInt(normalized.slice(index * 2, index * 2 + 2), 16))
          : Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
        cards = [...bytes];
      } catch {
        throw new Error('Blackjack session cards are malformed.');
      }
    }
  } else {
    throw new Error('Blackjack session cards are malformed.');
  }
  return cards.map((card) => {
    const parsed = Number(card);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 13) {
      throw new Error('Blackjack session contains an invalid card.');
    }
    return parsed;
  });
}

function blackjackHandTotal(cards: number[]) {
  let total = cards.reduce((sum, card) => sum + (card === 1 ? 11 : card >= 10 ? 10 : card), 0);
  let aces = cards.filter((card) => card === 1).length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

function blackjackResultFromHands(playerCards: number[], dealerCards: number[], playerTotal: number, dealerTotal: number) {
  const playerNatural = playerCards.length === 2 && playerTotal === 21;
  const dealerNatural = dealerCards.length === 2 && dealerTotal === 21;
  if (playerNatural && !dealerNatural) return 3;
  if (playerTotal > 21) return 0;
  if (dealerTotal > 21 || playerTotal > dealerTotal) return 1;
  if (playerTotal === dealerTotal) return 2;
  return 0;
}

function blackjackExpectedPayout(stake: bigint, result: number) {
  if (result === 3) return stake * 230n / 100n;
  if (result === 1) return stake * 185n / 100n;
  if (result === 2) return stake;
  return 0n;
}

function blackjackExpectedFee(stake: bigint, result: number) {
  return result === 4 ? 0n : stake * 250n / 10_000n;
}

function parseBlackjackSession(id: string, json: Record<string, unknown> | null | undefined): BlackjackSessionView {
  if (!json || typeof json !== 'object') throw new Error('Blackjack session content is unavailable.');
  const player = String(moveScalar(json.player) ?? '');
  const playerCards = parseCardVector(json.player_cards);
  const dealerCards = parseCardVector(json.dealer_cards);
  const status = Number(json.status);
  const wager = parseEventBigInt(json.wager);
  if (!/^0x[0-9a-f]{1,64}$/i.test(player)) throw new Error('Blackjack session player is malformed.');
  if (!Number.isInteger(status) || ![0, 1, 2].includes(status)) throw new Error('Blackjack session status is malformed.');
  if (wager === null || wager <= 0n) throw new Error('Blackjack session wager is malformed.');
  return { id, player, wager, playerCards, dealerCards, playerTotal: blackjackHandTotal(playerCards), dealerTotal: blackjackHandTotal(dealerCards), status };
}

function parseTableUint(value: unknown, field: string) {
  try {
    const parsed = BigInt(typeof value === 'object' && value !== null && 'value' in value
      ? String((value as { value: unknown }).value)
      : String(value));
    if (parsed < 0n) throw new Error();
    return parsed;
  } catch {
    throw new Error(`Blackjack table field ${field} is malformed.`);
  }
}

function parseJasonBlackjackTable(id: string, objectVersion: bigint, json: Record<string, unknown> | null | undefined): JasonBlackjackTableView {
  if (!json || typeof json !== 'object') throw new Error('The shared Blackjack table content is unavailable.');
  if (typeof json.host !== 'string' || !json.host.startsWith('0x')) throw new Error('The shared Blackjack table host is malformed.');
  const schemaVersion = parseTableUint(json.schema_version, 'schema_version');
  if (schemaVersion !== 2n) throw new Error('The shared Blackjack table is not the V2 table.');
  const phase = Number(json.phase);
  if (!Number.isInteger(phase) || ![0, 1, 2, 3].includes(phase)) throw new Error('The shared Blackjack table phase is malformed.');
  if (typeof json.dealer_resolved !== 'boolean') throw new Error('The shared Blackjack dealer state is malformed.');
  if (!Array.isArray(json.seats) || json.seats.length !== 6) throw new Error('The shared Blackjack table must contain six seats.');
  const dealerCards = parseCardVector(json.dealer_cards);
  const dealerTotal = blackjackHandTotal(dealerCards);
  const seats = json.seats.map((rawSeat) => {
    if (!rawSeat || typeof rawSeat !== 'object') throw new Error('A shared Blackjack seat is malformed.');
    const seat = rawSeat as Record<string, unknown>;
    if (typeof seat.player !== 'string') throw new Error('A shared Blackjack seat player is malformed.');
    const status = Number(seat.status);
    const result = Number(seat.result);
    if (
      typeof seat.occupied !== 'boolean'
      || typeof seat.ready !== 'boolean'
      || typeof seat.timed_out !== 'boolean'
      || !Number.isInteger(status)
      || ![0, 1].includes(status)
      || !Number.isInteger(result)
      || ![0, 1, 2, 3, 4].includes(result)
    ) {
      throw new Error('A shared Blackjack seat state is malformed.');
    }
    return {
      occupied: seat.occupied,
      ready: seat.ready,
      player: seat.player,
      stake: parseTableUint(seat.stake, 'stake'),
      playerCards: parseCardVector(seat.player_cards),
      status,
      result,
      actionSeq: parseTableUint(seat.action_seq, 'seat_action_seq'),
      payout: parseTableUint(seat.payout, 'payout'),
      fee: parseTableUint(seat.fee, 'fee'),
      timedOut: seat.timed_out,
    };
  });
  if (phase === 2) {
    if (!json.dealer_resolved || seats.some((seat) => !seat.occupied || seat.status !== 1)) {
      throw new Error('The completed Blackjack table has unresolved seats.');
    }
    for (const seat of seats) {
      const playerTotal = blackjackHandTotal(seat.playerCards);
      const expectedResult = seat.result === 4
        ? 4
        : blackjackResultFromHands(seat.playerCards, dealerCards, playerTotal, dealerTotal);
      const expectedPayout = blackjackExpectedPayout(seat.stake, expectedResult);
      const expectedFee = blackjackExpectedFee(seat.stake, expectedResult);
      if (
        seat.result !== expectedResult
        || seat.payout !== expectedPayout
        || seat.fee !== expectedFee
      ) {
        throw new Error('The completed Blackjack table returned inconsistent result or payout data.');
      }
    }
  }
  return {
    id,
    objectVersion,
    schemaVersion,
    host: json.host,
    phase,
    round: parseTableUint(json.round, 'round'),
    actionSeq: parseTableUint(json.action_seq, 'action_seq'),
    turnSeat: Number(parseTableUint(json.turn_seat, 'turn_seat')),
    turnDeadlineMs: parseTableUint(json.turn_deadline_ms, 'turn_deadline_ms'),
    lobbyDeadlineMs: parseTableUint(json.lobby_deadline_ms, 'lobby_deadline_ms'),
    dealerCards,
    dealerResolved: json.dealer_resolved,
    seats,
  };
}

function BlackjackStage({
  session,
  outcome,
  phase,
  isSubmitting,
  onHit,
  onStand,
  onForfeit,
}: {
  session: BlackjackSessionView | null;
  outcome: number | null;
  phase: 'ready' | 'opening' | 'active' | 'settled';
  isSubmitting: boolean;
  onHit: () => void;
  onStand: () => void;
  onForfeit: () => void;
}) {
  const settledHand = outcome === null ? null : decodeBlackjackOutcome(outcome);
  const stateLabel = phase === 'active' && session
    ? 'HAND IN PLAY'
    : phase === 'settled' || settledHand
      ? 'HAND SETTLED'
      : phase === 'opening' || isSubmitting
        ? 'WAITING FOR DEAL'
        : 'READY TO DEAL';
  const dealerCards = session?.dealerCards || [];
  const dealerVisible = phase === 'active' ? dealerCards.slice(0, 1) : dealerCards;
  const playerCards = session?.playerCards || [];
  const dealerTotal = settledHand?.dealerTotal ?? session?.dealerTotal;
  const playerTotal = settledHand?.playerTotal ?? session?.playerTotal;
  const signalStatus = phase === 'active'
    ? 'LIVE HAND'
    : phase === 'settled' || settledHand
      ? 'VERIFIED'
      : phase === 'opening' || isSubmitting
        ? 'DEALING'
        : 'READY';

  return (
    <div className="casino-special-console casino-blackjack-console">
      <CasinoStageSignal
        eyebrow="SOLO TABLE / ONE-SHOT HAND"
        title="BLACKJACK PROTOCOL"
        status={signalStatus}
        detail="One signed wager · complete player and dealer hand · Move event verified"
        tone={phase === 'settled' || settledHand ? 'verified' : phase === 'active' ? 'signal' : 'warning'}
      />
      <div className="casino-blackjack-table-shell">
        <div className="casino-blackjack-table-header">
          <span className="mono text-[9px] text-[#ff2dbd]">FULL HOUSE HAND / ON-CHAIN ACTIONS</span>
          <span className="mono text-[9px] text-[#ffdf5d]">{stateLabel}</span>
        </div>
        <div className="casino-round-table casino-solo-round-table" aria-label="Solo Blackjack table" aria-live="polite">
          <img
            className="casino-round-table-art"
             src={`${import.meta.env.BASE_URL}jason-style-hero.png`}
            alt=""
            aria-hidden="true"
            draggable="false"
          />
          <div className="casino-round-table-glow" aria-hidden="true" />
          <div className="casino-round-table-felt-markings" aria-hidden="true">
            <span className="casino-round-table-rule casino-round-table-rule-left">BLACKJACK PAYS 3 TO 2</span>
            <div className="casino-round-table-center-mark">
              <span>J</span>
              <strong>JASON</strong>
              <small>BLACKJACK</small>
            </div>
            <span className="casino-round-table-rule casino-round-table-rule-right">DEALER STANDS ON 17</span>
          </div>
          <div className="casino-round-table-chip-tray" aria-hidden="true">
            <span className="casino-chip casino-chip-pink">25</span>
            <span className="casino-chip casino-chip-white">100</span>
            <span className="casino-chip casino-chip-gold">500</span>
          </div>
          <div className="casino-round-table-live-core" aria-hidden="true">
            <span className="mono">ROUND SIGNAL / SOLO TABLE</span>
            <strong>{phase === 'active' ? 'YOUR MOVE' : phase === 'settled' || settledHand ? 'HAND VERIFIED' : 'PLACE YOUR WAGER'}</strong>
            <small>{phase === 'active' ? 'HIT OR STAND' : 'SECURE MOVE RANDOMNESS'}</small>
          </div>
          <div className="casino-round-dealer">
            <div className="casino-round-dealer-heading">
                <LiveAvatar accent="blue" role="dealer" active={phase === 'active'} />
              <div>
                <span className="mono text-[8px] text-[#ff2dbd]">DEALER / HOUSE</span>
                <strong>THE HOUSE</strong>
              </div>
              <span className="casino-round-dealer-live mono"><i /> LIVE DEALER FEED</span>
              <span className={`casino-round-dealer-score mono ${dealerTotal === undefined ? 'is-hidden' : ''}`}>
                {dealerTotal === undefined ? 'HIDDEN' : `TOTAL ${dealerTotal}`}
              </span>
            </div>
            <div className="casino-round-dealer-state mono">{phase === 'active' ? 'HOLE CARD HELD UNTIL SETTLEMENT' : 'HOUSE HAND / CONFIRMED RESULT'}</div>
            <div className="casino-round-dealer-meta mono">
              <span>{dealerVisible.length} {dealerVisible.length === 1 ? 'CARD' : 'CARDS'} SHOWING</span>
              <span>{phase === 'active' ? 'HOLE CARD HIDDEN' : 'HAND REVEALED'}</span>
            </div>
            <div className="casino-blackjack-playing-cards mt-2">
              {dealerVisible.map((card, index) => <BlackjackPlayingCard key={`solo-dealer-${card}-${index}`} rank={card} variant="house" cardIndex={index} />)}
              {phase === 'active' && <BlackjackPlayingCard variant="house" hidden cardIndex={dealerVisible.length} />}
            </div>
          </div>
          <div className="casino-solo-seat">
            <div className="casino-solo-seat-top">
              <div>
                <span className="mono">PLAYER / YOUR WALLET</span>
                <strong>YOUR HAND</strong>
              </div>
              <span className="casino-solo-seat-score mono">{playerTotal === undefined ? 'WAITING' : `TOTAL ${playerTotal}`}</span>
            </div>
            <div className="casino-blackjack-playing-cards casino-solo-seat-cards">
              {playerCards.map((card, index) => <BlackjackPlayingCard key={`solo-player-${card}-${index}`} rank={card} variant="player" cardIndex={index} />)}
              {!playerCards.length && <span className="mono casino-solo-seat-empty">NO CARDS / READY TO DEAL</span>}
            </div>
            <div className="casino-solo-seat-meta mono">
              <span>{playerCards.length ? `${playerCards.length} ${playerCards.length === 1 ? 'CARD' : 'CARDS'} DEALT` : 'WAGER REQUIRED'}</span>
              <span>{phase === 'active' ? 'ACTION UNLOCKED' : phase === 'settled' || settledHand ? 'MOVE VERIFIED' : 'ON-CHAIN HAND'}</span>
            </div>
          </div>
        </div>
        <div className="casino-blackjack-readout">
          <span className="mono text-[9px] text-[#73878b]">SESSION STATUS</span>
          <strong>{settledHand ? 'SETTLED FROM PLAYEVENT' : session ? (phase === 'active' ? 'HIT OR STAND' : 'CONFIRMED') : 'READY FOR DEAL'}</strong>
        </div>
        {phase === 'active' && session && <div className="casino-blackjack-actions">
          <button type="button" className="lime-button px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={onHit}>Hit / sign</button>
          <button type="button" className="outline-button px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={onStand}>Stand / settle</button>
          <button type="button" className="border border-[#ff806b]/50 px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em] text-[#ff806b]" disabled={isSubmitting} onClick={onForfeit}>Forfeit</button>
        </div>}
      </div>
      <p className="mono casino-special-caption">
        {phase === 'active'
           ? 'Every hit and the final stand are separate signed Move transactions. The House card stays hidden in the UI until settlement.'
          : phase === 'settled'
             ? 'Final player and dealer totals verified from the confirmed PlayEvent.'
             : 'Open a verified hand on-chain, then use Hit or Stand to finish the session. No result is settled in the browser.'}
      </p>
    </div>
  );
}

function CasinoLiveRoomPreview({
  activeGame,
  assetLabel,
  assetDecimals,
  activeHousePaused,
  houseStatus,
  submittedRounds,
  table,
  accountAddress,
}: {
  activeGame: GameId;
  assetLabel: string;
  assetDecimals: number;
  activeHousePaused: boolean;
  houseStatus: HouseStatus | null;
  submittedRounds: SubmittedRound[];
  table: JasonBlackjackTableView | null;
  accountAddress?: string;
}) {
  const activeOption = gameOptions.find((game) => game.id === activeGame) || gameOptions[0];
  const occupiedSeats = table?.seats.filter((seat) => seat.occupied) || [];
  const roomState = activeGame === 'blackjack' && table?.phase === 1
    ? 'ROUND IN PLAY'
    : 'ROOM OPEN';
  return (
    <div className="casino-live-room" aria-label={`${activeOption.label} live room preview`}>
      <div className="casino-live-room-stage">
        <div className="casino-live-room-scanline" aria-hidden="true" />
        <div className="casino-live-room-hud">
          <div>
            <span className="mono">LIVE ROOM / {activeOption.kicker}</span>
            <strong>{activeOption.label}</strong>
          </div>
          <span className="casino-live-room-round mono">
            <i /> {roomState}
          </span>
        </div>
        <div className="casino-live-room-dealer">
          <span className="mono">{activeGame === 'blackjack' ? 'DEALER / HOUSE' : 'HOUSE CAMERA / LIVE FEED'}</span>
          <strong>{activeGame === 'blackjack' ? (table?.phase === 1 ? 'THE HOUSE IS DEALING' : 'TAKE A SEAT AT THE TABLE') : `${activeOption.label} IS READY`}</strong>
          <small>{activeGame === 'blackjack' ? 'Shared dealer · hidden card stays hidden until settlement' : 'Move randomness · signed outcome · public proof'}</small>
        </div>
        <div className="casino-live-room-table-mark" aria-hidden="true">
          <span className="mono">{assetLabel}</span>
          <strong>{activeGame === 'blackjack' ? 'BLACKJACK' : activeOption.label.toUpperCase()}</strong>
          <small>{houseStatus ? `ROUND ${houseStatus.round.toString()}` : 'ROUND —'}</small>
        </div>
        <div className="casino-live-room-seats" aria-label="Live room seats">
          {Array.from({ length: 4 }, (_, index) => {
            const seat = activeGame === 'blackjack' ? occupiedSeats[index] : undefined;
            const isMine = Boolean(seat && sameSuiAddress(seat.player, accountAddress));
            return (
              <div className={`casino-live-room-seat ${seat ? 'is-occupied' : ''} ${isMine ? 'is-mine' : ''}`} key={index}>
                <span className="casino-live-room-seat-avatar">{seat ? isMine ? 'YOU' : String(index + 1).padStart(2, '0') : '+'}</span>
                <span><b>{seat ? isMine ? 'YOUR WALLET' : shortenAddress(seat.player) : 'OPEN SEAT'}</b><small>{seat ? `${formatTokenAmount(seat.stake, assetDecimals, 2)} ${assetLabel}` : 'JOIN TABLE'}</small></span>
              </div>
            );
          })}
        </div>
        <div className="casino-live-room-bottom mono">
          <span>PROOF / MOVE EVENTS</span>
          <span>{submittedRounds.length ? `${Math.min(submittedRounds.length, 4)} RECENT ROUNDS` : 'AWAITING FIRST ROUND'}</span>
        </div>
      </div>
      <aside className="casino-live-room-rail">
        <div className="casino-live-room-rail-header">
          <div><span className="mono">LIVE FLOOR / 01</span><strong>TABLE FEED</strong></div>
          <span className="casino-live-room-live mono"><i /> LIVE</span>
        </div>
        <div className="casino-live-room-rail-stat">
          <span className="mono">TABLE STATUS</span>
          <strong>{roomState}</strong>
          <small>{activeGame === 'blackjack' && table ? `${occupiedSeats.length} OF 6 SEATS FUNDED` : 'SELECT A ROOM TO CHANGE FEED'}</small>
        </div>
        <div className="casino-live-room-activity">
          <span className="mono">RECENT ACTIVITY</span>
          {submittedRounds.length > 0 ? submittedRounds.slice(-4).reverse().map((round, index) => (
            <div className="casino-live-room-activity-row" key={`${round.digest}-${index}`}>
              <i />
              <span><b>{round.game.toUpperCase()} ROOM</b><small>CONFIRMED ON-CHAIN</small></span>
              <strong>VIEW</strong>
            </div>
          )) : (
            <div className="casino-live-room-empty">
              <span className="casino-live-room-empty-dot" />
              <p>No signed rounds yet.<br />The first move will appear here.</p>
            </div>
          )}
        </div>
        <div className="casino-live-room-rail-footer">
          <span className="mono">HOUSE LIQUIDITY</span>
          <strong>{houseStatus ? `${formatTokenAmount(houseStatus.vaultMist, assetDecimals, 2)} ${assetLabel}` : 'READING LIVE VAULT'}</strong>
          <small>Worst-case reserve checked before signing</small>
        </div>
      </aside>
    </div>
  );
}

function JasonBlackjackTableStage({
  table,
  tableId,
  accountAddress,
  stake,
  stakePresets,
  assetDecimals,
  assetLabel,
  isSubmitting,
  onTableIdChange,
  onStakeChange,
  onCreateTable,
  onRefresh,
  onJoin,
   onReady,
  onStart,
  onAction,
  onCancel,
  onExpire,
  onRematch,
  onTransferHost,
  lobbies,
  lobbiesLoading,
  lobbiesError,
  onRefreshLobbies,
  onSelectLobby,
  onJoinLobby,
}: {
  table: JasonBlackjackTableView | null;
  tableId: string;
  accountAddress?: string;
  stake: string;
  stakePresets: Array<{ value: string; label: string }>;
  assetDecimals: number;
  assetLabel: string;
  isSubmitting: boolean;
  onTableIdChange: (value: string) => void;
  onStakeChange: (value: string) => void;
  onCreateTable: () => void;
  onRefresh: () => void;
  onJoin: () => void;
   onReady: (ready: boolean) => void;
  onStart: () => void;
  onAction: (seat: number, action: 'hit' | 'stand' | 'forfeit') => void;
  onCancel: () => void;
  onExpire: () => void;
  onRematch: () => void;
  onTransferHost: (address: string) => void;
  lobbies: JasonBlackjackLobbyView[];
  lobbiesLoading: boolean;
  lobbiesError: string | null;
  onRefreshLobbies: () => void;
  onSelectLobby: (tableId: string) => void;
  onJoinLobby: (tableId: string) => void;
}) {
  const [nowValue, setNowValue] = useState(() => Date.now());
  const [newHostAddress, setNewHostAddress] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'blocked'>('idle');
  const autoTimeoutRef = useRef<string | null>(null);
  useEffect(() => {
    const interval = window.setInterval(() => setNowValue(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, []);
  const normalizedAccount = normalizedSuiAddress(accountAddress);
  const mySeat = table?.seats.findIndex((seat) => seat.occupied && sameSuiAddress(seat.player, normalizedAccount));
  // The up-card is public during play, but the complete dealer hand is only
  // authoritative once the shared table has entered its completed phase.
  const dealerRevealComplete = Boolean(table?.phase === 2 && table.dealerResolved);
  const dealerVisible = dealerRevealComplete ? table?.dealerCards : table?.dealerCards.slice(0, 1);
  const dealerTotal = dealerRevealComplete && table ? blackjackHandTotal(table.dealerCards) : undefined;
  const mySeatView = mySeat !== undefined && mySeat >= 0 ? table?.seats[mySeat] : undefined;
  const nowMs = BigInt(nowValue);
  const occupiedSeats = table?.seats.filter((seat) => seat.occupied) || [];
  const allOccupiedSeatsReady = occupiedSeats.length > 0 && occupiedSeats.every((seat) => seat.ready);
  // The on-chain expiry is authoritative even when every funded seat is ready.
  // This lets any wallet refund abandoned ready lobbies instead of keeping
  // them visible and actionable forever.
  const lobbyExpired = Boolean(table?.phase === 0 && nowMs >= (table.lobbyDeadlineMs || 0n));
  const turnExpired = Boolean(table?.phase === 1 && table.turnSeat !== 255 && nowMs >= (table.turnDeadlineMs || 0n));
  useEffect(() => {
    if (
      !table
      || table.phase !== 1
      || !turnExpired
      || isSubmitting
      || !accountAddress
      || !sameSuiAddress(table.host, accountAddress)
    ) {
      return;
    }
    const timeoutKey = `${table.id}:${table.round.toString()}:${table.actionSeq.toString()}`;
    if (autoTimeoutRef.current === timeoutKey) return;
    autoTimeoutRef.current = timeoutKey;
    onExpire();
  }, [accountAddress, isSubmitting, onExpire, table, turnExpired]);
  const canAct = Boolean(
    table?.phase === 1
      && !turnExpired
      && mySeat !== undefined
      && mySeat >= 0
      && table.turnSeat === mySeat
      && mySeatView?.status === 0,
  );
  const stakeInputDisabled = isSubmitting || Boolean(table?.phase && table.phase !== 0);
  const canStart = Boolean(
    table
      && table.phase === 0
      && !lobbyExpired
      && sameSuiAddress(table.host, normalizedAccount)
      && occupiedSeats.length >= 1
       && allOccupiedSeatsReady,
  );
  const hasJoined = Boolean(mySeatView?.occupied);
  const isHost = Boolean(table && sameSuiAddress(table.host, normalizedAccount));
  const hostHasJoined = Boolean(isHost && hasJoined);
  const phaseLabel = !table
    ? 'TABLE ID REQUIRED'
    : table.phase === 0
      ? lobbyExpired ? 'LOBBY EXPIRED' : `LOBBY / ${occupiedSeats.length} OF 6 SEATS`
      : table.phase === 1
        ? turnExpired ? 'TURN DEADLINE PASSED' : 'ROUND LIVE / STRICT TURN ORDER'
        : table.phase === 2 ? 'ROUND COMPLETE / REMATCH READY' : 'TABLE CANCELLED';
  const deadlineLabel = table?.phase === 0
    ? lobbyExpired ? 'EXPIRED' : `${Math.max(0, Math.ceil(Number(table.lobbyDeadlineMs - nowMs) / 1000))}s TO JOIN`
    : table?.phase === 1
      ? turnExpired ? 'TIMEOUT AVAILABLE' : `${Math.max(0, Math.ceil(Number(table.turnDeadlineMs - nowMs) / 1000))}s ON TURN`
      : 'NO ACTIVE DEADLINE';
  const tableSettings = table?.phase === 0
    ? '1–6 players · all occupied seats must ready · lobby expires on-chain'
    : table?.phase === 1
      ? 'strict turn order · 60s action deadline · host auto-advances expired turns'
      : 'round settled on-chain · host can open a fresh rematch lobby';
  const deadlineSeconds = table?.phase === 0
    ? Math.max(0, Math.ceil(Number(table.lobbyDeadlineMs - nowMs) / 1000))
    : table?.phase === 1
      ? Math.max(0, Math.ceil(Number(table.turnDeadlineMs - nowMs) / 1000))
      : null;
  const deadlineTitle = table?.phase === 0 ? 'LOBBY CLOSES IN' : table?.phase === 1 ? 'TURN CLOCK' : 'TABLE STATUS';
  const turnSeatView = table?.phase === 1 && table.turnSeat !== 255 ? table.seats[table.turnSeat] : undefined;
  const turnPlayerLabel = table?.turnSeat === mySeat
    ? 'YOUR WALLET'
    : turnSeatView?.occupied
      ? shortenAddress(turnSeatView.player)
      : 'NEXT PLAYER';
  const actionSeatIndex = mySeat ?? -1;
  const turnClockPercent = table?.phase === 1 && deadlineSeconds !== null
    ? Math.min(100, Math.max(0, (deadlineSeconds / sharedBlackjackTurnSeconds) * 100))
    : 0;
  const settledSeats = table?.phase === 2 ? occupiedSeats.filter((seat) => seat.status !== 0) : [];
  const activeRoundSeats = table?.phase === 1 ? occupiedSeats.filter((seat) => seat.status === 0) : [];
  const resolvedRoundSeats = table?.phase === 1 ? occupiedSeats.filter((seat) => seat.status !== 0) : [];
  const roundProgress = table?.phase === 1 && occupiedSeats.length
    ? Math.round((resolvedRoundSeats.length / occupiedSeats.length) * 100)
    : 0;
  const winningSeats = settledSeats.filter((seat) => seat.result === 1 || seat.result === 3);
  const totalTableStake = occupiedSeats.reduce((total, seat) => total + seat.stake, 0n);
  const totalTablePayout = settledSeats.reduce((total, seat) => total + seat.payout, 0n);
  const totalTableFee = settledSeats.reduce((total, seat) => total + seat.fee, 0n);
  const copyTableId = async () => {
    if (!tableId) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(tableId);
      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 1_500);
    } catch {
      setCopyState('blocked');
    }
  };

  return (
    <div className="casino-special-console casino-blackjack-console casino-v2-console">
      <div className="casino-blackjack-table-shell">
        <div className="casino-blackjack-table-header">
            <span className="mono text-[9px] text-[#ff2dbd]">V2 / SIX-SEAT SUIBETS TABLE / SHARED DEALER</span>
          <span className="mono text-[9px] text-[#ffdf5d]">{phaseLabel}</span>
        </div>
        <div className={`casino-blackjack-live-strip ${lobbyExpired || turnExpired ? 'is-expired' : table?.phase === 1 ? 'is-live' : ''}`}>
          <div className="casino-blackjack-live-status">
            <span className="mono">TABLE STATUS</span>
            <strong>{phaseLabel}</strong>
            <small>ROUND {table?.round.toString() || '—'} / ACTION SEQ {table?.actionSeq.toString() || '—'}</small>
          </div>
          <div className="casino-blackjack-countdown">
            <span className="mono">{deadlineTitle}</span>
            <strong>{deadlineSeconds === null ? '—' : `${deadlineSeconds}s`}</strong>
            <small>{table?.phase === 1 && table.turnSeat !== 255 ? `SEAT ${table.turnSeat + 1} HAS PRIORITY` : table?.phase === 0 ? 'OPEN SEATS ACCEPTING WAGERS' : 'PAYOUTS CONFIRMED ON-CHAIN'}</small>
          </div>
        </div>
        <div className="casino-blackjack-stake-dock">
          <div className="casino-blackjack-stake-dock-copy">
            <span className="mono">STAKE YOUR SEAT</span>
            <strong>{table?.phase === 0 ? 'Choose an amount, then join.' : table?.phase === 1 ? 'Stake locked for this round.' : 'Set the next round stake.'}</strong>
            <small>{table?.phase === 0 ? 'Your wager stays in the shared table until the lobby is cancelled or the round settles.' : 'The amount is verified in the on-chain table ledger.'}</small>
          </div>
          <label className="casino-blackjack-stake-input">
            <span className="mono">AMOUNT / {assetLabel}</span>
            <div>
              <input
                type="number"
                min="0"
                step="0.000001"
                value={stake}
                disabled={stakeInputDisabled}
                onChange={(event) => onStakeChange(event.target.value)}
                aria-label={`Blackjack stake amount in ${assetLabel}`}
              />
              <span className="mono">{assetLabel}</span>
            </div>
          </label>
          <div className="casino-blackjack-stake-actions">
            {stakePresets.slice(0, 3).map((preset) => (
              <button
                key={preset.value}
                type="button"
                className="casino-blackjack-stake-preset"
                disabled={stakeInputDisabled}
                onClick={() => onStakeChange(preset.value)}
              >
                {preset.label}
              </button>
            ))}
            {!table && <button type="button" className="lime-button casino-blackjack-stake-cta" disabled={isSubmitting} onClick={onCreateTable}>Open table</button>}
            {table?.phase === 0 && !lobbyExpired && !hasJoined && <button type="button" className="lime-button casino-blackjack-stake-cta" disabled={isSubmitting} onClick={onJoin}>Join with {stake}</button>}
            {table?.phase === 0 && !lobbyExpired && hasJoined && <button type="button" className="lime-button casino-blackjack-stake-cta" disabled={isSubmitting} onClick={() => onReady(!mySeatView?.ready)}>{mySeatView?.ready ? 'Seat ready' : 'Ready seat'}</button>}
            {table?.phase === 1 && <span className="casino-blackjack-stake-locked mono">FUNDED / LOCKED</span>}
            {table?.phase === 2 && <button type="button" className="outline-button casino-blackjack-stake-cta" disabled={isSubmitting} onClick={onRematch}>New round</button>}
          </div>
        </div>
        <div id="jason-blackjack-lobby" className="casino-blackjack-lobby-setup mt-5">
          <div className="casino-blackjack-lobby-setup-heading">
            <div>
              <span className="mono text-[8px] text-[#67c7ff]">HOW TO GET A SEAT</span>
              <h3>Open a table, then play when you’re ready.</h3>
            </div>
            <span className="casino-blackjack-lobby-step mono">1 / 3</span>
          </div>
          <div className="casino-blackjack-lobby-steps">
            <div className={`casino-blackjack-lobby-step-card ${table ? 'is-complete' : 'is-active'}`}>
              <span>01</span>
              <div><strong>Create or enter</strong><small>Start a new lobby or paste a shared table ID.</small></div>
            </div>
            <div className={`casino-blackjack-lobby-step-card ${table && hasJoined ? 'is-complete' : table ? 'is-active' : ''}`}>
              <span>02</span>
              <div><strong>Fund your seat</strong><small>Every player joins with the current stake.</small></div>
            </div>
            <div className={`casino-blackjack-lobby-step-card ${table?.phase === 1 ? 'is-complete' : table?.phase === 0 && canStart ? 'is-active' : ''}`}>
              <span>03</span>
              <div><strong>Ready, then deal</strong><small>One to six ready seats can start the round.</small></div>
            </div>
          </div>
          {table?.phase === 1 && <div className="casino-blackjack-round-banner" aria-live="polite">
            <div className="casino-blackjack-round-banner-copy">
              <span className="casino-blackjack-round-live mono"><i /> LIVE DEAL FEED</span>
              <strong>{canAct ? 'Your seat is on deck.' : `${turnPlayerLabel} is making a move.`}</strong>
              <small>Every card, turn and payout is confirmed by the shared on-chain dealer.</small>
            </div>
            <div className="casino-blackjack-round-progress">
              <div className="casino-blackjack-round-progress-top">
                <span className="mono">ROUND PROGRESS</span>
                <strong>{resolvedRoundSeats.length}/{occupiedSeats.length} LOCKED</strong>
              </div>
              <div className="casino-blackjack-round-progress-track"><span style={{ width: `${roundProgress}%` }} /></div>
              <small>{activeRoundSeats.length ? `${activeRoundSeats.length} seat${activeRoundSeats.length === 1 ? '' : 's'} still playing` : 'All hands resolved · dealer will settle next'}</small>
            </div>
          </div>}
          <div className="casino-blackjack-lobby-entry">
            <label className="block min-w-0 flex-1">
              <span className="mono text-[8px] text-[#73878b]">SHARED TABLE ID</span>
              <input
                value={tableId}
                onChange={(event) => onTableIdChange(event.target.value)}
                placeholder="Paste a 0x… table ID to join"
                disabled={isSubmitting}
                className="mt-2 w-full border border-white/15 bg-[#050817] px-3 py-3 font-mono text-xs text-[#f7f8ff] outline-none focus:border-[#67c7ff]"
                aria-label="Shared Blackjack table object ID"
              />
            </label>
            <div className="casino-blackjack-lobby-entry-actions">
              <button type="button" className="outline-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={onRefresh}>Load table</button>
              {tableId && <button type="button" className="outline-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void copyTableId()}>{copyState === 'copied' ? 'Copied' : copyState === 'blocked' ? 'Copy blocked' : 'Copy invite ID'}</button>}
              {!table && <button type="button" className="lime-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={onCreateTable}>Create new lobby</button>}
            </div>
          </div>
          {!table && <p className="casino-blackjack-lobby-hint mono"><strong>Host tip:</strong> creating the lobby only opens the table. Join your own lobby with a stake so the first seat is ready for everyone else.</p>}
          {table && table.phase === 0 && !hostHasJoined && isHost && <div className="casino-blackjack-host-callout">
            <div><strong>You opened this table.</strong><span>Fund the host seat first, then share the copied ID with the other wallets.</span></div>
            <button type="button" className="lime-button px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting || lobbyExpired} onClick={onJoin}>Join as host · {stake} {assetLabel}</button>
          </div>}
        </div>
        <div className="casino-blackjack-lobby-browser mt-3">
          <div className="casino-blackjack-lobby-browser-heading">
            <div>
              <span className="mono text-[8px] text-[#ff2dbd]">FIND A TABLE</span>
               <h3>Open lobbies and live tables</h3>
              <p>Every discovered table stays visible from lobby creation through the active round. Pick an open seat, or watch any live table until it settles.</p>
            </div>
            <button type="button" className="outline-button px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting || lobbiesLoading} onClick={onRefreshLobbies}>{lobbiesLoading ? 'Scanning…' : 'Refresh lobbies'}</button>
          </div>
          {lobbiesError && <p className="mt-3 text-[10px] text-[#ff806b]">{lobbiesError}</p>}
          {(() => {
            const visibleLobbies = lobbies.filter((lobby) => {
              if (lobby.phase === 1) return true;
              if (lobby.phase !== 0) return false;
              const occupiedSeats = lobby.seats.filter((seat) => seat.occupied);
              const allOccupiedSeatsReady = occupiedSeats.length > 0 && occupiedSeats.every((seat) => seat.ready);
              const openSeats = lobby.seats.some((seat) => !seat.occupied);
              return openSeats && lobby.lobbyDeadlineMs > BigInt(nowValue);
            });
            if (!lobbiesLoading && !lobbiesError && !visibleLobbies.length) {
              return <div className="casino-blackjack-lobby-empty"><span className="mono">NO OPEN OR LIVE TABLES FOUND</span><p>Expired and settled tables are removed automatically. Create the first lobby above, or refresh after another wallet opens one.</p></div>;
            }
            if (!visibleLobbies.length) return null;
            const openLobbyCount = visibleLobbies.filter((lobby) => lobby.phase === 0).length;
            const liveLobbyCount = visibleLobbies.filter((lobby) => lobby.phase === 1).length;
            const orderedLobbies = [...visibleLobbies].sort((left, right) => {
              const leftSelected = left.id.toLowerCase() === tableId.toLowerCase();
              const rightSelected = right.id.toLowerCase() === tableId.toLowerCase();
              if (leftSelected !== rightSelected) return leftSelected ? -1 : 1;
              if (left.phase !== right.phase) return left.phase === 0 ? -1 : 1;
              const leftOpenSeats = left.seats.filter((seat) => !seat.occupied).length;
              const rightOpenSeats = right.seats.filter((seat) => !seat.occupied).length;
              if (leftOpenSeats !== rightOpenSeats) return rightOpenSeats - leftOpenSeats;
              return Number(right.round - left.round);
            });
            return <>
              <div className="casino-blackjack-lobby-summary" aria-live="polite">
                 <div><strong>{visibleLobbies.length}</strong><span className="mono">TABLES FOUND</span></div>
                <div><strong className="is-open">{openLobbyCount}</strong><span className="mono">OPEN TO JOIN</span></div>
                <div><strong className="is-live">{liveLobbyCount}</strong><span className="mono">LIVE ROUNDS</span></div>
                 <p className="mono">Open tables first · settled tables clear from this list</p>
              </div>
               <div className="casino-blackjack-lobby-grid" aria-label={`${visibleLobbies.length} Blackjack tables`}>
            {orderedLobbies.map((lobby) => {
              const openSeats = lobby.seats.filter((seat) => !seat.occupied).length;
              const joinedSeats = lobby.seats.filter((seat) => seat.occupied).length;
              const lobbySeconds = Math.max(0, Math.ceil(Number(lobby.lobbyDeadlineMs - BigInt(nowValue)) / 1000));
              const selected = lobby.id.toLowerCase() === tableId.toLowerCase();
              const lobbyStakes = [...new Set(lobby.seats.filter((seat) => seat.occupied).map((seat) => seat.stake.toString()))];
              const lobbyStake = lobbyStakes.length === 1 ? formatTokenAmount(BigInt(lobbyStakes[0]), assetDecimals, 2) : lobbyStakes.length > 1 ? 'VARIES' : '—';
              const isLobbyHost = sameSuiAddress(lobby.host, normalizedAccount);
               const lobbyHasJoined = lobby.seats.some((seat) => seat.occupied && sameSuiAddress(seat.player, normalizedAccount));
               const lobbyIsLive = lobby.phase === 1;
              const lobbyStatus = lobbyIsLive ? `ROUND ${lobby.round.toString()} IN PLAY` : 'OPEN FOR PLAYERS';
               return <div key={lobby.id} className={`casino-blackjack-lobby-card ${selected ? 'is-selected' : ''} ${lobbyIsLive ? 'is-live' : ''}`}>
                <div className="casino-blackjack-lobby-card-top">
                  <div className="casino-blackjack-lobby-host"><span className="casino-blackjack-lobby-avatar">{isLobbyHost ? 'YOU' : 'HOST'}</span><div><span className="mono">HOST</span><strong>{isLobbyHost ? 'Your lobby' : shortenAddress(lobby.host)}</strong></div></div>
                  <span className="casino-blackjack-lobby-clock mono">{lobbyIsLive ? 'LIVE' : `${lobbySeconds}s LEFT`}</span>
                </div>
                 <div className="casino-blackjack-lobby-availability mono"><i /> {lobbyStatus}</div>
                <div className="casino-blackjack-lobby-card-stats">
                  <div><strong>{joinedSeats}/6</strong><span>seats filled</span></div>
                   <div><strong>{lobbyIsLive ? '—' : openSeats}</strong><span>{lobbyIsLive ? 'joining locked' : 'open seats'}</span></div>
                  <div><strong>{lobbyStake === '—' ? stake : lobbyStake}</strong><span>{assetLabel} / seat</span></div>
                </div>
                <div className="casino-blackjack-lobby-seat-map" aria-label={`${joinedSeats} of 6 seats filled`}>
                  {lobby.seats.map((seat, index) => <span key={index} className={seat.occupied ? 'is-filled' : ''} title={`Seat ${index + 1} ${seat.occupied ? 'filled' : 'open'}`} />)}
                </div>
                <span className="casino-blackjack-lobby-id mono">{lobby.id}</span>
                <div className="casino-blackjack-lobby-card-actions">
                  <button type="button" className="outline-button px-3 py-2 text-[8px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => onSelectLobby(lobby.id)}>{selected ? 'Table loaded' : lobbyIsLive ? 'Watch table' : 'View table'}</button>
                  <button type="button" className={lobbyIsLive ? 'outline-button px-3 py-2 text-[8px] font-bold uppercase tracking-[.12em]' : 'lime-button px-3 py-2 text-[8px] font-bold uppercase tracking-[.12em]'} disabled={isSubmitting || lobbyIsLive || lobbyHasJoined || isLobbyHost} onClick={() => onJoinLobby(lobby.id)}>{lobbyIsLive ? 'Round live' : isLobbyHost ? 'Your lobby' : lobbyHasJoined ? 'Already seated' : 'Join table'}</button>
                </div>
              </div>;
            })}
              </div>
            </>;
          })()}
        </div>
          <div className="casino-blackjack-v2-settings mono mt-3 grid gap-2 border border-[#67c7ff]/20 bg-[#67c7ff]/[.035] p-3 text-[8px] text-[#9eadaf] sm:grid-cols-[1fr_auto]">
            <span><strong className="text-[#67c7ff]">V2 TABLE RULES</strong> / {tableSettings}</span>
            <span className="text-[#ffdf5d]">{deadlineLabel}</span>
         </div>
          <div className="casino-blackjack-money-strip">
            <div><span className="mono">STAKE / SEAT</span><strong>{stake} <small>{assetLabel}</small></strong><em>{occupiedSeats.length}/6 seats funded</em></div>
            <div><span className="mono">TABLE BANK</span><strong>{formatTokenAmount(totalTableStake, assetDecimals, 2)} <small>{assetLabel}</small></strong><em>held by shared table</em></div>
            <div className={table?.phase === 2 ? 'is-settled' : ''}><span className="mono">{table?.phase === 2 ? 'TOTAL PAID' : 'ROUND LEDGER'}</span><strong>{table?.phase === 2 ? formatTokenAmount(totalTablePayout, assetDecimals, 2) : 'LIVE'} <small>{table?.phase === 2 ? assetLabel : ''}</small></strong><em>{table?.phase === 2 ? `${winningSeats.length} winning seat${winningSeats.length === 1 ? '' : 's'} · fee ${formatTokenAmount(totalTableFee, assetDecimals, 2)}` : 'on-chain settlement pending'}</em></div>
          </div>

        {table?.phase === 1 && <div className={`casino-blackjack-turn-dock ${canAct ? 'is-your-turn' : turnExpired ? 'is-expired' : 'is-waiting'}`} aria-live="polite">
          <div className="casino-blackjack-turn-copy">
            <div className="casino-blackjack-turn-kicker mono">
              <span className="casino-blackjack-turn-pulse" aria-hidden="true" />
              {canAct ? 'YOUR TURN' : turnExpired ? 'TURN EXPIRED' : 'TABLE IN PLAY'}
            </div>
            <strong>{canAct ? 'Choose your next move' : `Waiting for ${turnPlayerLabel}`}</strong>
             <span>{canAct ? 'Only your wallet can sign this seat action.' : turnExpired ? 'The dealer is advancing the expired turn.' : 'Hit and Stand unlock automatically when the turn reaches your seat.'}</span>
          </div>
          <div className="casino-blackjack-turn-clock" style={{ '--turn-clock-progress': `${turnClockPercent}%` } as CSSProperties}>
            <strong>{turnExpired ? '00' : String(deadlineSeconds ?? 0).padStart(2, '0')}</strong>
            <span className="mono">SEC</span>
          </div>
          {canAct && <div className="casino-blackjack-turn-actions">
            <button type="button" className="casino-blackjack-action-hit" disabled={isSubmitting} onClick={() => onAction(actionSeatIndex, 'hit')}><span>HIT</span><small>take a card</small></button>
            <button type="button" className="casino-blackjack-action-stand" disabled={isSubmitting} onClick={() => onAction(actionSeatIndex, 'stand')}><span>STAND</span><small>lock your hand</small></button>
            <button type="button" className="casino-blackjack-action-fold" disabled={isSubmitting} onClick={() => onAction(actionSeatIndex, 'forfeit')}><span>FOLD</span><small>forfeit seat</small></button>
          </div>}
          {!canAct && !turnExpired && <div className="casino-blackjack-turn-locked mono"><ShieldAlert size={14} /> ACTIONS LOCKED</div>}
           {turnExpired && <div className="casino-blackjack-turn-locked is-expired mono"><Zap size={14} /> DEALER ADVANCING TURN</div>}
        </div>}

        <div className="casino-round-table mt-5" aria-label="Round multiplayer Blackjack table" aria-live="polite">
          <img
            className="casino-round-table-art"
             src={`${import.meta.env.BASE_URL}jason-style-hero.png`}
            alt=""
            aria-hidden="true"
            draggable="false"
          />
          <div className="casino-round-table-glow" aria-hidden="true" />
            <div className="casino-round-table-felt-markings" aria-hidden="true">
              <span className="casino-round-table-rule casino-round-table-rule-left">BLACKJACK PAYS 3 TO 2</span>
              <div className="casino-round-table-center-mark">
                <span>J</span>
                <strong>JASON</strong>
                <small>BLACKJACK</small>
              </div>
              <span className="casino-round-table-rule casino-round-table-rule-right">DEALER STANDS ON 17</span>
            </div>
            <div className="casino-round-table-chip-tray" aria-hidden="true">
              <span className="casino-chip casino-chip-pink">25</span>
              <span className="casino-chip casino-chip-white">100</span>
              <span className="casino-chip casino-chip-gold">500</span>
            </div>
           <div className="casino-round-table-camera-bar">
             <span className="casino-round-table-camera-brand"><i /> LIVE TABLE / CAM 07</span>
          <span className="casino-round-table-camera-center">SUIBETS BLACKJACK <b>•</b> {table ? `ROUND ${table.round.toString()}` : 'WAITING ROOM'}</span>
             <span className="casino-round-table-camera-signal mono">{table ? 'ON-CHAIN SYNC' : 'OPEN SEATS'}</span>
           </div>
           <div className="casino-round-table-feed-stamp mono" aria-hidden="true">
             <span>VICE CITY / PRIVATE TABLE</span>
             <strong>NO LIMIT · 6 SEATS</strong>
           </div>
          {table?.phase === 1 && <div className="casino-round-table-live-core" aria-hidden="true">
            <span className="mono">ROUND {table.round.toString()} / LIVE TABLE</span>
             <strong>{canAct ? 'YOUR MOVE' : activeRoundSeats.length ? 'DEALER WATCH' : 'SETTLING ROUND'}</strong>
            <small>{resolvedRoundSeats.length}/{occupiedSeats.length} DECISIONS LOCKED</small>
          </div>}
          <div className="casino-round-dealer">
             <div className="casino-round-dealer-heading">
               <div>
                 <span className="mono text-[8px] text-[#ff2dbd]">DEALER / HOUSE</span>
                 <strong>THE HOUSE</strong>
               </div>
              <span className="casino-round-dealer-live mono"><i /> LIVE DEALER FEED</span>
               <span className={`casino-round-dealer-score mono ${dealerTotal === undefined ? 'is-hidden' : ''}`}>
                 {dealerTotal === undefined ? 'HIDDEN' : `TOTAL ${dealerTotal}`}
               </span>
            </div>
             <div className="casino-round-dealer-state mono">
               {dealerRevealComplete
                 ? 'HOUSE HAND · FINAL RESULT'
                 : table?.phase === 1 && !activeRoundSeats.length
                   ? 'ALL PLAYER TURNS COMPLETE · SETTLING'
                   : table?.phase === 1
                     ? 'HOUSE HAND · WAITING FOR PLAYER SEATS'
                     : 'HOUSE HAND'}
             </div>
             <div className="casino-round-dealer-meta mono">
               <span>{dealerVisible?.length ?? 0} {dealerVisible?.length === 1 ? 'CARD' : 'CARDS'} SHOWING</span>
                <span>{dealerRevealComplete ? 'HAND REVEALED' : 'HOLE CARD HIDDEN'}</span>
             </div>
            <div className="casino-blackjack-playing-cards mt-2">
               {(dealerVisible || []).map((card, index) => <BlackjackPlayingCard key={`dealer-${card}-${index}`} rank={card} variant="house" cardIndex={index} />)}
                {table?.phase === 1 && !dealerRevealComplete && <BlackjackPlayingCard variant="house" hidden cardIndex={dealerVisible?.length ?? 0} />}
            </div>
          </div>

          {Array.from({ length: 6 }, (_, index) => {
            const seat = table?.seats[index];
               const isMine = Boolean(seat?.occupied && sameSuiAddress(seat.player, normalizedAccount));
            const isActive = Boolean(seat?.occupied && seat.status === 0);
            const isTurn = Boolean(table?.phase === 1 && table.turnSeat === index);
            const turnComplete = Boolean(seat?.occupied && table?.phase === 1 && seat.status !== 0);
            const resultMeta = seat?.occupied && table?.phase === 2 ? blackjackTableResult(seat.result) : null;
            return (
               <div key={index} className={`casino-round-seat casino-round-seat-${index} ${isMine ? 'is-mine' : ''} ${isTurn ? 'is-turn' : ''} ${turnComplete ? 'is-turn-complete' : ''} ${resultMeta ? `is-result-${resultMeta.tone}` : ''} ${seat?.occupied ? '' : 'is-empty'}`}>
                <div className="casino-round-seat-top flex items-start justify-between gap-2">
                   <div className="casino-round-seat-identity">
                    {seat?.occupied && <LiveAvatar accent={isMine ? 'blue' : index % 3 === 0 ? 'blue' : index % 3 === 1 ? 'gold' : 'white'} active={isTurn} />}
                     <div>
                       <span className="mono text-[8px] text-[#73878b]">SEAT {index + 1} / {seat?.occupied ? isMine ? 'YOUR WALLET' : 'PLAYER' : 'OPEN'}</span>
                       <strong className="mt-1 block text-xs text-[#f7f8ff]">{seat?.occupied ? shortenAddress(seat.player) : 'Open seat'}</strong>
                     </div>
                  </div>
                    <span className={`casino-round-seat-status mono text-[8px] ${resultMeta ? `casino-seat-status-${resultMeta.tone}` : ''}`}>
                      {seat?.occupied
                        ? table?.phase === 0
                          ? seat.ready ? 'READY' : 'NOT READY'
                           : resultMeta?.label || (seat.timedOut ? 'TIMED OUT' : seat.status === 0 ? 'ACTIVE' : 'TURN COMPLETE')
                        : 'EMPTY'}
                    </span>
                </div>
                 {isTurn && <div className={`casino-round-seat-turn-bar mono ${isMine ? 'is-yours' : ''}`}><i /> {isMine ? 'YOUR ACTIVE HAND' : 'ACTIVE TURN'} <span>SEQUENCE {table?.actionSeq.toString()}</span></div>}
                 <div className="casino-blackjack-playing-cards casino-round-seat-cards mt-2 min-h-9">
                   {(seat?.playerCards || []).map((card, cardIndex) => <BlackjackPlayingCard key={`${index}-${card}-${cardIndex}`} rank={card} variant="player" cardIndex={cardIndex} />)}
                  {seat?.occupied && !seat.playerCards.length && <span className="mono text-[8px] text-[#73878b]">WAITING</span>}
                    {!seat?.occupied && !lobbyExpired && (!table || table.phase === 0)
                      ? <button
                        type="button"
                        className={`casino-seat-placeholder ${table ? '' : 'is-create'}`}
                        disabled={isSubmitting || Boolean(table && hasJoined)}
                        onClick={table ? onJoin : onCreateTable}
                        aria-label={table ? `Join open seat ${index + 1}` : `Open a Blackjack table for seat ${index + 1}`}
                      >
                        <span className="casino-seat-placeholder-mark">+</span>
                        <small>{table ? 'JOIN SEAT' : 'OPEN TABLE'}</small>
                      </button>
                     : !seat?.occupied && <span className="casino-seat-placeholder" aria-hidden="true">+</span>}
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <span className="mono text-[8px] text-[#67c7ff]">{seat?.occupied ? `${seat.playerCards.length ? blackjackHandTotal(seat.playerCards) : '—'} · ${formatTokenAmount(seat.stake, assetDecimals, 2)} ${assetLabel}` : '—'}</span>
                  {seat?.occupied && seat.status !== 0 && resultMeta && <span className={`casino-round-seat-payout mono ${resultMeta.tone}`}><strong>{resultMeta.payoutLabel}</strong><span>{formatTokenAmount(seat.payout, assetDecimals, 2)} {assetLabel}</span><small>NET {formatSignedTokenAmount(seat.payout - seat.stake, assetDecimals, 2)}</small></span>}
                </div>
                  {isMine && table?.phase === 0 && <div className="casino-round-turn mono">{mySeatView?.ready ? 'READY TO DEAL' : 'MARK READY TO DEAL'}</div>}
                  {isMine && isActive && table?.phase === 1 && <div className={`casino-round-turn mono ${canAct ? 'is-actionable' : ''}`}>{canAct ? 'YOUR TURN · ACTION SEQUENCE PROTECTED' : table?.turnSeat === index ? 'TURN EXPIRED · TIMEOUT AVAILABLE' : 'WAITING FOR TURN'}</div>}
                  {isMine && turnComplete && <div className="casino-round-turn casino-round-turn-complete mono">TURN COMPLETE · WAITING FOR SETTLEMENT</div>}
              </div>
            );
          })}
           <div className="casino-round-table-feed-footer">
             <span className="casino-round-table-feed-live"><i /> LIVE FEED</span>
             <span>{table?.phase === 1 ? (canAct ? 'YOUR WALLET IS ON THE CLOCK' : `${turnPlayerLabel} HAS THE ACTION`) : table?.phase === 2 ? 'ROUND VERIFIED · PAYOUTS POSTED' : 'WAITING FOR PLAYERS TO TAKE THEIR SEATS'}</span>
             <span className="casino-round-table-feed-proof mono">{table ? `SEQ ${table.actionSeq.toString()} / MOVE EVENTS` : 'PUBLIC ROOM / READY'}</span>
           </div>
        </div>

        <div className="casino-round-table-controls mt-4">
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
             {!hasJoined && table?.phase === 0 && !lobbyExpired && <button type="button" className="lime-button px-4 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={onJoin}>Join with {stake} {assetLabel}</button>}
             {hasJoined && table?.phase === 0 && !lobbyExpired && <button type="button" className={mySeatView?.ready ? 'outline-button px-4 py-3 text-[9px] font-bold uppercase tracking-[.12em]' : 'lime-button px-4 py-3 text-[9px] font-bold uppercase tracking-[.12em]'} disabled={isSubmitting} onClick={() => onReady(!mySeatView?.ready)}>{mySeatView?.ready ? 'Unready' : 'Ready'}</button>}
             {canStart && <button type="button" className="outline-button px-4 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={onStart}>Deal ready seats</button>}
             {table?.phase === 1 && turnExpired && <button type="button" className="border border-[#ff806b]/50 px-4 py-3 text-[9px] font-bold uppercase tracking-[.12em] text-[#ff806b]" disabled={isSubmitting} onClick={onExpire}>Timeout turn</button>}
             {table?.phase === 0 && lobbyExpired && <button type="button" className="border border-[#ff806b]/50 px-4 py-3 text-[9px] font-bold uppercase tracking-[.12em] text-[#ff806b]" disabled={isSubmitting} onClick={onExpire}>Expire lobby + refund</button>}
             {isHost && table?.phase === 0 && !lobbyExpired && <button type="button" className="border border-[#ff806b]/50 px-4 py-3 text-[9px] font-bold uppercase tracking-[.12em] text-[#ff806b]" disabled={isSubmitting} onClick={onCancel}>Cancel + refund</button>}
             {isHost && table?.phase === 2 && <button type="button" className="lime-button px-4 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={onRematch}>Start rematch lobby</button>}
          </div>
           {isHost && table?.phase === 0 && !lobbyExpired && <div className="casino-blackjack-host-transfer mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3">
             <input value={newHostAddress} onChange={(event) => setNewHostAddress(event.target.value)} placeholder="New host address 0x…" className="min-w-[16rem] flex-1 border border-white/15 bg-[#050817] px-3 py-2 font-mono text-[10px] text-[#f7f8ff] outline-none focus:border-[#67c7ff]" aria-label="New Blackjack table host address" />
             <button type="button" className="outline-button px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting || !newHostAddress.trim()} onClick={() => onTransferHost(newHostAddress.trim())}>Transfer host</button>
           </div>}
          {table && <div className="mt-3 flex flex-wrap justify-between gap-2 mono text-[8px] text-[#73878b]">
            <span>TABLE ACTION SEQ {table.actionSeq.toString()} / ROUND {table.round.toString()}</span>
            <span>{deadlineLabel}</span>
          </div>}
        </div>
         {table?.phase === 2 && <div className="casino-blackjack-settlement-card">
           <div className="casino-blackjack-settlement-header">
             <div><span className="mono">CONFIRMED ROUND PAYOUTS</span><strong>{winningSeats.length ? `${winningSeats.length} WINNING SEAT${winningSeats.length === 1 ? '' : 'S'}` : 'HOUSE HOLDS THE ROUND'}</strong></div>
             <span className="casino-settlement-stamp mono">MOVE / VERIFIED</span>
           </div>
              <div className="casino-blackjack-settlement-grid">
             {settledSeats.map((seat, index) => {
               const resultMeta = blackjackTableResult(seat.result);
               return <div className={`casino-blackjack-settlement-row ${resultMeta.tone}`} key={`${seat.player}-${index}`}>
                 <span className="casino-blackjack-settlement-player"><strong>SEAT {table.seats.findIndex((candidate) => candidate.player === seat.player) + 1}</strong>{shortenAddress(seat.player)}</span>
                 <span className="mono">{resultMeta.label}</span>
                 <strong>GROSS {formatTokenAmount(seat.payout, assetDecimals, 2)} {assetLabel}</strong>
                 <small>STAKE {formatTokenAmount(seat.stake, assetDecimals, 2)} {assetLabel} · NET {formatSignedTokenAmount(seat.payout - seat.stake, assetDecimals, 2)} {assetLabel}</small>
               </div>;
             })}
           </div>
           <p className="mono casino-blackjack-settlement-note">Gross returns are read from each settled seat. The separate 2.5% fee is included in the table ledger above.</p>
         </div>}
      </div>
      <p className="mono casino-special-caption">
         V2 enforces readiness, strict turn order, sequence-conflict protection, deadlines, permissionless timeouts, lobby refunds, and rematches on-chain.
      </p>
    </div>
  );
}

function PlinkoStage({
  outcome,
  flightTarget,
  risk,
  isSubmitting,
  dropState,
  settlement,
  assetDecimals,
  assetLabel,
  onRiskChange,
}: {
  outcome: number | null;
  flightTarget: number | null;
  risk: PlinkoRisk;
  isSubmitting: boolean;
  dropState: PlinkoDropState;
  settlement: PlaySettlement | null;
  assetDecimals: number;
  assetLabel: string;
  onRiskChange: (risk: PlinkoRisk) => void;
}) {
  const settlementTone = plinkoSettlementTone(settlement);
  const stateLabel = dropState === 'dropping'
    ? 'BALL IN FLIGHT'
    : outcome === null
      ? isSubmitting ? 'WAITING FOR SETTLEMENT' : 'READY TO DROP'
      : `LANDED IN BIN ${outcome}`;
  const ballTarget = outcome === null
    ? plinkoBinCenter(flightTarget ?? 4)
    : plinkoBinCenter(outcome);
  const payoutLabel = settlement
    ? formatTokenAmount(settlement.payout, assetDecimals, 6)
    : '—';
  const netPayoutLabel = settlement
    ? formatSignedTokenAmount(settlement.payout - settlement.stake, assetDecimals, 6)
    : '—';
  const boardArtwork = risk === 'low'
    ? 'plinko-low-risk-art.png'
    : risk === 'medium'
      ? 'plinko-medium-risk-art.png'
      : 'plinko-board-art.png';

  return (
    <div className="casino-special-console casino-plinko-console">
      <CasinoStageSignal
        eyebrow={`PLINKO / ${plinkoRiskLabels[risk]} RISK LANE`}
        title="RELEASE THE SIGNAL"
        status={dropState === 'dropping' ? 'IN FLIGHT' : outcome === null ? 'READY' : 'VERIFIED'}
        detail="The ball path is presentation only · payout comes from the confirmed Move event"
        tone={outcome !== null ? 'verified' : dropState === 'dropping' ? 'signal' : 'warning'}
      />
      <div className="casino-plinko-board-shell">
        <div className="casino-plinko-board-header">
          <span className="mono text-[9px] text-[#67c7ff]">RISK BOARD / {plinkoRiskLabels[risk]}</span>
          <span className="mono text-[9px] text-[#ffdf5d]">{stateLabel}</span>
        </div>
        <div className="casino-plinko-board" aria-label={outcome === null ? 'Plinko board awaiting a drop' : `Plinko ball landed in bin ${outcome}`}>
          <img
            className="casino-plinko-board-art"
            src={`${import.meta.env.BASE_URL}${boardArtwork}`}
            alt={`${plinkoRiskLabels[risk]} risk Vice City Plinko board with live payout bins`}
            draggable="false"
          />
          {(dropState === 'dropping' || outcome !== null) && (
            <span
              className={`casino-plinko-ball ${dropState === 'dropping' ? 'casino-plinko-ball-dropping' : 'casino-plinko-ball-settled'}`}
              style={{ '--plinko-target-x': `${ballTarget}%` } as CSSProperties}
              aria-hidden="true"
            />
          )}
          {outcome !== null && (
            <span
              className="casino-plinko-result-marker"
              style={{ left: `${plinkoBinCenter(outcome)}%` }}
              aria-label={`Confirmed landing in bin ${outcome}`}
              data-testid={`plinko-result-marker-${outcome}`}
            />
          )}
          <span className="sr-only" aria-live="polite">
            {outcome === null ? 'Plinko result pending.' : `Confirmed on-chain result: bin ${outcome}.`}
          </span>
        </div>
      </div>
      <div className="casino-plinko-readout-grid" aria-live="polite">
        <div className="casino-plinko-readout casino-plinko-readout-result">
          <span className="casino-plinko-readout-label mono">ON-CHAIN RESULT</span>
          <strong>{outcome === null ? '—' : `BIN ${outcome}`}</strong>
          <span className="casino-plinko-readout-value mono">
            {dropState === 'dropping' ? 'RANDOMNESS CONFIRMED / DROPPING' : outcome === null ? 'AWAITING MOVE EVENT' : `${plinkoRiskLabels[risk]} LANE / VERIFIED`}
          </span>
        </div>
        <div className={`casino-plinko-readout casino-plinko-readout-payout ${settlementTone === 'win' ? 'casino-plinko-readout-win' : ''} ${settlementTone === 'loss' ? 'casino-plinko-readout-loss' : ''}`}>
          <span className="casino-plinko-readout-label mono">
            {settlementTone === 'win' ? 'NET WIN / GROSS RETURN' : settlementTone === 'push' ? 'STAKE RETURNED' : settlement ? 'GROSS RETURN' : 'GROSS PAYOUT'}
          </span>
          <strong>{payoutLabel} <small>{settlement ? assetLabel : ''}</small></strong>
          <span className="casino-plinko-readout-value mono">
            {settlement ? `NET ${netPayoutLabel} ${assetLabel}` : 'REVEALED AFTER LANDING'}
          </span>
        </div>
      </div>
      <div className="casino-plinko-controls">
        <div className="casino-plinko-risk-heading">
          <span className="mono text-[9px] text-[#73878b]">VOLATILITY LANE</span>
          <span className="mono text-[9px] text-[#ffdf5d]">{plinkoRiskLabels[risk]}</span>
        </div>
        <div className="casino-plinko-risk-grid">
          {(Object.keys(plinkoRiskLabels) as PlinkoRisk[]).map((riskOption) => (
            <button
              type="button"
              key={riskOption}
              aria-pressed={risk === riskOption}
              disabled={isSubmitting}
              onClick={() => onRiskChange(riskOption)}
              className={`casino-plinko-risk-button ${risk === riskOption ? 'casino-plinko-risk-button-active' : ''}`}
            >
              <span className="mono">{plinkoRiskLabels[riskOption]}</span>
              <small>{riskOption === 'low' ? 'steady' : riskOption === 'medium' ? 'balanced' : 'wild'}</small>
            </button>
          ))}
        </div>
        <p className="mono casino-special-caption">
          {outcome === null ? 'Choose a lane, then release the ball with Review & sign' : `Verified from the confirmed PlayEvent · BIN ${outcome}`}
        </p>
      </div>
    </div>
  );
}

function moveScalar(value: unknown): unknown {
  if (value && typeof value === 'object' && 'value' in value) {
    return (value as { value: unknown }).value;
  }
  return value;
}

function eventNumber(value: unknown) {
  const scalar = moveScalar(value);
  const parsed = typeof scalar === 'number' ? scalar : Number(scalar);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function eventBoolean(value: unknown) {
  const scalar = moveScalar(value);
  return scalar === true || scalar === 'true';
}

function eventJson(event: unknown) {
  if (!event || typeof event !== 'object') return null;
  const value = event as { json?: unknown; parsedJson?: unknown; eventJson?: unknown };
  const json = value.json ?? value.parsedJson ?? value.eventJson;
  return json && typeof json === 'object' ? json as Record<string, unknown> : null;
}

function parseEventBigInt(value: unknown) {
  const scalar = moveScalar(value);
  if (typeof scalar !== 'string' && typeof scalar !== 'number' && typeof scalar !== 'bigint') return null;
  try {
    const parsed = BigInt(scalar);
    return parsed >= 0n ? parsed : null;
  } catch {
    return null;
  }
}

function houseGameRevenueEventMatches(
  events: unknown[] | undefined,
  expected: {
    player: string;
    recipient: string | null;
    game: number;
    stake: bigint;
    round: bigint | null;
  },
) {
  if (!expected.recipient || expected.round === null) return false;
  const event = events?.find((item) => {
    const value = item as { eventType?: string };
    return value.eventType?.endsWith('::RevenueEvent');
  });
  const data = eventJson(event);
  if (!data) return false;
  const player = String(moveScalar(data.player) || '');
  const recipient = String(moveScalar(data.recipient) || '');
  return sameSuiAddress(player, expected.player)
    && sameSuiAddress(recipient, expected.recipient)
    && eventNumber(data.game) === expected.game
    && parseEventBigInt(data.stake) === expected.stake
    && parseEventBigInt(data.fee) === expected.stake * 250n / 10_000n
    && parseEventBigInt(data.round) === expected.round;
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

function formatTokenAmount(amount: bigint, tokenDecimals: number, displayDecimals = 4) {
  const unit = 10n ** BigInt(tokenDecimals);
  const whole = amount / unit;
  const fraction = (amount % unit).toString().padStart(tokenDecimals, '0').slice(0, displayDecimals).padEnd(displayDecimals, '0');
  return `${whole.toString()}.${fraction}`;
}

function formatSignedTokenAmount(amount: bigint, tokenDecimals: number, displayDecimals = 4) {
  const sign = amount < 0n ? '−' : amount > 0n ? '+' : '';
  return `${sign}${formatTokenAmount(amount < 0n ? -amount : amount, tokenDecimals, displayDecimals)}`;
}

function formatStoredTokenAmount(value: string, tokenDecimals: number, displayDecimals = 4) {
  try {
    return formatTokenAmount(BigInt(value), tokenDecimals, displayDecimals);
  } catch {
    return '—';
  }
}

function formatStoredSignedTokenAmount(value: string, tokenDecimals: number, displayDecimals = 4) {
  try {
    return formatSignedTokenAmount(BigInt(value), tokenDecimals, displayDecimals);
  } catch {
    return '—';
  }
}

function formatError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const normalized = message.toLowerCase();
  const knownNames: Array<[string, string]> = [
    ['e_game_not_supported', 'That game is not supported by the published House.'],
    ['e_invalid_stake', 'The wager is outside the live House limits or is too small for the fee.'],
    ['e_paused', 'The House is paused and is not accepting wagers.'],
    ['e_invalid_target', 'Dice targets must be between 5 and 95.'],
    ['e_insufficient_vault', 'The House does not have enough pre-existing liquidity for this worst-case payout plus the 2.5% fee.'],
    ['e_invalid_limits', 'The House rejected the configured limits.'],
    ['e_house_not_paused', 'Withdrawals are only allowed while the House is paused.'],
    ['e_invalid_revenue_config', 'The configured RevenueConfig does not belong to this casino package.'],
  ];
  const named = knownNames.find(([name]) => normalized.includes(name));
  if (named) return named[1];
  const abortCode = message.match(/moveabort[^0-9]*(\d+)/i)?.[1] || message.match(/abort(?:ed)?(?:\s+code)?[^0-9]*(\d+)/i)?.[1];
  const abortMessages: Record<string, string> = {
    '0': 'That game is not supported by the published House.',
    '1': 'The wager is outside the live House limits or is too small for the fee.',
    '2': 'The House is paused and is not accepting wagers.',
    '3': 'Dice targets must be between 5 and 95.',
    '4': 'The House does not have enough pre-existing liquidity for this worst-case payout plus the 2.5% fee.',
    '5': 'The House rejected the configured limits.',
    '6': 'Withdrawals are only allowed while the House is paused.',
    '7': 'The configured RevenueConfig does not belong to this casino package.',
  };
  if (abortCode && abortMessages[abortCode]) return abortMessages[abortCode];
  if (normalized.includes('user rejected') || normalized.includes('rejected')) {
    return 'The wallet rejected the transaction. No wager was sent.';
  }
  if (normalized.includes('insufficientgas') || normalized.includes('insufficient gas')) {
    return 'The wallet does not have enough SUI left for this round’s gas. Add SUI for gas, then refresh the balance before trying again.';
  }
  return message || 'The wallet or network rejected the transaction.';
}

function statusLabel(status: HouseStatus | null, loading: boolean) {
  if (loading) return 'READING HOUSE';
  if (!status) return 'CONFIG REQUIRED';
  if (status.paused) return 'PAUSED';
  return 'LIVE READ';
}

async function readWalletBalances(
  client: JasonCoinClient,
  owner: string,
  coinType: string | undefined,
): Promise<WalletBalances> {
  const asset = coinType
    ? await readFungibleBalance(client, normalizeSuiAddress(owner), coinType)
    : BigInt((await client.getBalance({ owner: normalizeSuiAddress(owner) })).balance.balance);
  const gasResponse = coinType
    ? await client.getBalance({ owner: normalizeSuiAddress(owner), coinType: '0x2::sui::SUI' })
    : null;
  return {
    asset,
    sui: gasResponse ? BigInt(gasResponse.balance.balance) : asset,
  };
}

export default function JasonCasino() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const currentNetwork = useCurrentNetwork();
  const account = connection.account;
  const [asset, setAsset] = useState<WagerAsset>(casinoConfig.jasonEnabled ? 'jason' : 'sui');
  const [activeGame, setActiveGame] = useState<GameId>(() => {
    const requestedGame = new URLSearchParams(window.location.search).get('game');
    return requestedGame && casinoUiGameOptions.some((game) => game.id === requestedGame)
      ? requestedGame as GameId
      : 'blackjack';
  });
  const [selectedSharedRoom, setSelectedSharedRoom] = useState<'horse' | 'tic' | null>(() => (
    new URLSearchParams(window.location.search).has('sharedTable') ? 'tic' : null
  ));
  const [practiceGameId, setPracticeGameId] = useState<PracticeGameId | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('sharedTable')) {
      let secondFrame: number | null = null;
      const frame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(() => {
          document.getElementById('floor')?.scrollIntoView({ block: 'start' });
        });
      });
      return () => {
        window.cancelAnimationFrame(frame);
        if (secondFrame !== null) window.cancelAnimationFrame(secondFrame);
      };
    }
    const requestedGame = params.get('game');
    if (!requestedGame || !casinoUiGameOptions.some((game) => game.id === requestedGame)) return;
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.querySelector('.modern-game-stage, .modern-blackjack-room, .modern-poker-room')?.scrollIntoView({ block: 'start' });
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [stake, setStake] = useState(casinoConfig.jasonEnabled ? '1' : '0.01');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'preparing' | 'wallet' | 'confirming' | 'revealing' | 'claiming'>('idle');
  const [walletApprovalStep, setWalletApprovalStep] = useState<'round' | 'reveal' | 'payout' | null>(null);
  const [notice, setNotice] = useState(
    casinoConfig.error
      || (casinoWalletPreviewPlayPaused
        ? 'Casino wagering is paused until wallet approval can no longer expose a payout. No transaction will be created.'
        : 'Reading live House configuration.'),
  );
  const [balance, setBalance] = useState<bigint | null>(null);
  const [suiBalance, setSuiBalance] = useState<bigint | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [houseStatus, setHouseStatus] = useState<HouseStatus | null>(null);
  const [revenueRecipient, setRevenueRecipient] = useState<string | null>(null);
  const [houseLoading, setHouseLoading] = useState(casinoConfig.enabled);
  const [houseError, setHouseError] = useState<string | null>(null);
  const [lastSettlement, setLastSettlement] = useState<PlaySettlement | null>(null);
  const [payoutClaim, setPayoutClaim] = useState<PayoutClaim | null>(null);
  const [arcadeReveal, setArcadeReveal] = useState<ArcadeReveal | null>(null);
  const [winCelebrationOpen, setWinCelebrationOpen] = useState(false);
  const [diceLine, setDiceLine] = useState(50);
  const [diceAbove, setDiceAbove] = useState(false);
  const [diceOutcome, setDiceOutcome] = useState<number | null>(null);
  const [arcadeChoice, setArcadeChoice] = useState(0);
  const [blackjackSession, setBlackjackSession] = useState<BlackjackSessionView | null>(null);
  const [blackjackPendingDigest, setBlackjackPendingDigest] = useState<string | null>(null);
  const [blackjackSessionRecoveryId, setBlackjackSessionRecoveryId] = useState<string | null>(null);
  const [blackjackOutcome, setBlackjackOutcome] = useState<number | null>(null);
  const [blackjackPhase, setBlackjackPhase] = useState<'ready' | 'opening' | 'active' | 'settled'>('ready');
  const [jasonTableId, setJasonTableId] = useState(casinoConfig.jasonTableV2Id);
  const [jasonTable, setJasonTable] = useState<JasonBlackjackTableView | null>(null);
  const [jasonTableError, setJasonTableError] = useState<string | null>(null);
  const [jasonTableLoading, setJasonTableLoading] = useState(false);
  const [jasonLobbies, setJasonLobbies] = useState<JasonBlackjackLobbyView[]>([]);
  const jasonLobbiesRef = useRef<JasonBlackjackLobbyView[]>([]);
  const jasonLobbiesRequestRef = useRef(0);
  const [jasonLobbiesError, setJasonLobbiesError] = useState<string | null>(null);
  const [jasonLobbiesLoading, setJasonLobbiesLoading] = useState(false);
  const [walletModalNonce, setWalletModalNonce] = useState(0);
  const [plinkoRisk, setPlinkoRisk] = useState<PlinkoRisk>('medium');
  const [plinkoOutcome, setPlinkoOutcome] = useState<number | null>(null);
  const [plinkoFlightTarget, setPlinkoFlightTarget] = useState<number | null>(null);
  const [plinkoDropState, setPlinkoDropState] = useState<PlinkoDropState>('ready');
  const [wheelRotation, setWheelRotation] = useState(0);
  const [wheelSpinning, setWheelSpinning] = useState(false);
  const [submittedRounds, setSubmittedRounds] = useState<SubmittedRound[]>([]);
  const [slotSymbols, setSlotSymbols] = useState(['7', '7', '7']);
  const [slotSpinning, setSlotSpinning] = useState(false);
  const [wagerConfirmed, setWagerConfirmed] = useState(false);
  const [casinoLeaderboard, setCasinoLeaderboard] = useState<CasinoLeaderboardEntry[]>([]);
  const [casinoLeaderboardLoading, setCasinoLeaderboardLoading] = useState(true);
  const [casinoLeaderboardError, setCasinoLeaderboardError] = useState<string | null>(null);
  const [casinoRounds, setCasinoRounds] = useState<CasinoRoundHistoryEntry[]>([]);
  const [casinoRoundsLoading, setCasinoRoundsLoading] = useState(false);
  const [casinoRoundsError, setCasinoRoundsError] = useState<string | null>(null);
  const [pendingCasinoCommitments, setPendingCasinoCommitments] = useState<PendingCasinoCommitment[]>([]);
  const [pendingCommitmentIntent, setPendingCommitmentIntent] = useState<StoredCasinoCommitmentIntent | null>(null);
  const [pendingCommitmentLoading, setPendingCommitmentLoading] = useState(false);
  const [pendingCommitmentError, setPendingCommitmentError] = useState<string | null>(null);
  const [casinoSaveStatus, setCasinoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [liveActionProgress, setLiveActionProgress] = useState(0);
  const walletModalRef = useRef<HTMLElement | null>(null);
  const slotTimer = useRef<number | null>(null);
  const submittingRef = useRef(false);
  const autoStartTableRef = useRef<string | null>(null);

  const resetBlackjackHand = () => {
    setBlackjackSession(null);
    setBlackjackOutcome(null);
    setBlackjackPhase('ready');
    setLastSettlement(null);
    setPayoutClaim(null);
    setArcadeReveal(null);
    setWinCelebrationOpen(false);
    setWagerConfirmed(false);
  };

  const assetIsJason = asset === 'jason';
  const jasonTableV2Enabled = assetIsJason && casinoConfig.jasonTableV2Enabled;
  const assetLabel = assetIsJason ? displayTokenSymbol('JASON') : 'SUI';
  const assetDecimals = assetIsJason ? 6 : 9;
  const currentLeaderboardMember = account
    ? casinoLeaderboard.find((entry) => sameSuiAddress(entry.playerAddress, account.address)) || null
    : null;
  const activeHouseId = assetIsJason ? casinoConfig.jasonHouseId : casinoConfig.houseId;
  const activeHouseEnabled = assetIsJason ? casinoConfig.jasonEnabled : casinoConfig.enabled;
  const activeHousePaused = Boolean(houseStatus?.paused);
  const availableGameOptions = casinoUiGameOptions;
  const casinoRailPaused = casinoWalletPreviewPlayPaused || casinoFairOddsPlayPaused;
  const housePackPaused = housePackGameIds.includes(activeGame) && !casinoConfig.houseGamesEnabled;
  const housePackPendingReleaseChecks = houseGamesPendingReleaseChecks(casinoConfig);
  const paidBingoReleaseChecks = paidBingoPendingReleaseChecks(casinoConfig);
  const paidBingoLocked = !casinoConfig.paidBingoEnabled || paidBingoReleaseChecks.length > 0;
  const housePackReleaseBlockLabel = housePackPendingReleaseChecks.length
    ? `${housePackPendingReleaseChecks[0]} required`
    : 'Release gates required';
  const bingoCardContractUnavailable = activeGame === 'bingo' && !casinoConfig.paidBingoEnabled;
  const selectedHouseGameTarget = isHouseGameId(activeGame)
    ? gameTarget(activeGame, diceLine, plinkoRisk, arcadeChoiceValue(activeGame, arcadeChoice))
    : null;
  const houseGamePayoutCapMismatch = isHouseGameId(activeGame)
    && selectedHouseGameTarget !== null
    && Boolean(houseStatus && !isHouseGamePayoutCapSufficient(
      activeGame,
      selectedHouseGameTarget,
      houseStatus.maxPayoutBps,
    ));
  const activeCoinType = assetIsJason ? casinoConfig.jasonCoinType : undefined;
  const activeOption = availableGameOptions.find((game) => game.id === activeGame) || availableGameOptions[0];
  const submitPhaseLabel = submitPhase === 'wallet'
    ? 'Approve in wallet'
    : submitPhase === 'confirming'
      ? 'Confirming on-chain'
      : submitPhase === 'revealing'
        ? 'Prepare reveal'
        : submitPhase === 'claiming'
          ? 'Claiming payout'
          : 'Preparing…';
  const walletLabel = account ? `${connection.wallet?.name || 'Sui wallet'} · ${shortenAddress(account.address)}` : 'Connect a Sui wallet';
  const walletBalanceLabel = account && balance !== null ? `${formatTokenAmount(balance, assetDecimals, 4)} ${assetLabel}` : 'Connect wallet';
  const wagerState = isSubmitting
    ? 'SETTLING'
    : lastSettlement
      ? 'CONFIRMED'
      : activeHousePaused
        ? 'PAUSED'
        : casinoRailPaused || housePackPaused || houseGamePayoutCapMismatch || bingoCardContractUnavailable
          ? 'LOCKED'
          : houseLoading
            ? 'SYNCING'
            : 'READY';
  const tokenStake = parseTokenAmount(stake, assetDecimals);
  const maxReserve = houseStatus ? requiredLiquidityMist(houseStatus.maxBet, houseStatus.maxPayoutBps) : null;
  const houseUnderfunded = Boolean(houseStatus && maxReserve !== null && houseStatus.vaultMist < maxReserve);
  const plinkoCapMismatch = activeGame === 'plinko'
    && Boolean(houseStatus && houseStatus.maxPayoutBps < plinkoAdvertisedMaxPayoutBps);
  const currentWagerReserve = tokenStake !== null && houseStatus
    ? activeGame === 'poker'
      ? null
      : requiredLiquidityMist(
        tokenStake,
        activeGame === 'blackjack' || activeGame === 'plinko'
          ? houseStatus.maxPayoutBps
          : worstCasePayoutPercent(
            activeGame,
            gameTarget(activeGame, diceLine, plinkoRisk, arcadeChoiceValue(activeGame, arcadeChoice)),
            diceAbove,
            houseStatus.maxPayoutBps,
          ),
      )
    : null;
  const wagerReserveExceeded = Boolean(
    houseStatus && currentWagerReserve !== null && currentWagerReserve > houseStatus.vaultMist,
  );
  const wagerOutsideLimits = Boolean(
    houseStatus && tokenStake !== null
      && (tokenStake < houseStatus.minBet || tokenStake > houseStatus.maxBet),
  );
  const bettingBlocked = !activeHouseEnabled || !houseStatus || Boolean(houseError)
    || activeHousePaused || wagerReserveExceeded || currentNetwork !== casinoConfig.network
    || casinoRailPaused
    || housePackPaused
    || houseGamePayoutCapMismatch
    || bingoCardContractUnavailable
    || activeGame === 'bingo'
    || plinkoCapMismatch
    || pendingCasinoCommitments.length > 0
    || Boolean(account && (pendingCommitmentLoading || pendingCommitmentError))
    || activeGame === 'poker'
    || (newGameIds.includes(activeGame) && !housePackGameIds.includes(activeGame) && !casinoConfig.newGamesEnabled);
  const stakePresets = useMemo(() => {
    if (!houseStatus) {
      return (assetIsJason ? ['1', '10', '100', '1000'] : ['0.001', '0.01', '0.1', '1'])
        .map((value) => ({ value, label: value }));
    }
    const values = [houseStatus.minBet, houseStatus.minBet * 10n, houseStatus.maxBet / 2n, houseStatus.maxBet];
    return [...new Set(values.filter((value) => value >= houseStatus.minBet && value <= houseStatus.maxBet))]
      .map((value) => ({
        value: formatTokenAmount(value, assetDecimals, assetDecimals),
        label: formatTokenAmount(value, assetDecimals, assetIsJason ? 2 : 3),
      }));
  }, [assetIsJason, assetDecimals, houseStatus]);

  const refreshCasinoLeaderboard = async (): Promise<boolean> => {
    if (!casinoConfig.network) {
      setCasinoLeaderboard([]);
      setCasinoLeaderboardLoading(false);
      setCasinoLeaderboardError('Leaderboard unavailable until the casino network is configured.');
      return false;
    }
    setCasinoLeaderboardLoading(true);
    try {
      const params = new URLSearchParams({
        network: casinoConfig.network,
        asset: assetIsJason ? 'JASON' : 'SUI',
        limit: '100',
      });
      const response = await fetch(`${import.meta.env.BASE_URL}api/casino/leaderboard?${params.toString()}`, { cache: 'no-store' });
      const payload = await response.json() as { entries?: unknown; error?: string };
      if (!response.ok || !Array.isArray(payload.entries)) {
        throw new Error(payload.error || 'The verified on-chain leaderboard is unavailable.');
      }
      setCasinoLeaderboard(payload.entries as CasinoLeaderboardEntry[]);
      setCasinoLeaderboardError(null);
      return true;
    } catch (error) {
      setCasinoLeaderboardError(error instanceof Error ? error.message : 'The verified on-chain leaderboard is unavailable.');
      return false;
    } finally {
      setCasinoLeaderboardLoading(false);
    }
  };

  const refreshCasinoRounds = async (): Promise<boolean> => {
    if (!casinoConfig.network || !account?.address) {
      setCasinoRounds([]);
      setCasinoRoundsLoading(false);
      setCasinoRoundsError(null);
      return true;
    }
    setCasinoRoundsLoading(true);
    try {
      const params = new URLSearchParams({
        network: casinoConfig.network,
        asset: assetIsJason ? 'JASON' : 'SUI',
        playerAddress: account.address,
        limit: '50',
      });
      const response = await fetch(`${import.meta.env.BASE_URL}api/casino/rounds?${params.toString()}`, { cache: 'no-store' });
      const payload = await response.json() as { entries?: unknown; error?: string };
      if (!response.ok || !Array.isArray(payload.entries)) {
        throw new Error(payload.error || 'The verified on-chain casino history is unavailable.');
      }
      setCasinoRounds(payload.entries as CasinoRoundHistoryEntry[]);
      setCasinoRoundsError(null);
      return true;
    } catch (error) {
      setCasinoRoundsError(error instanceof Error ? error.message : 'The verified on-chain casino history is unavailable.');
      return false;
    } finally {
      setCasinoRoundsLoading(false);
    }
  };

  const pendingCommitmentStorageKey = account?.address && casinoConfig.network
    ? casinoCommitmentStorageKey(casinoConfig.network, casinoConfig.packageId, account.address)
    : null;

  const refreshPendingCasinoCommitments = async () => {
    if (!account?.address || !casinoConfig.network || !casinoConfig.packageId) {
      setPendingCasinoCommitments([]);
      setPendingCommitmentIntent(null);
      setPendingCommitmentLoading(false);
      setPendingCommitmentError(null);
      return;
    }

    const storageKey = casinoCommitmentStorageKey(casinoConfig.network, casinoConfig.packageId, account.address);
    setPendingCommitmentLoading(true);
    setPendingCommitmentError(null);
    try {
      let owned = await loadOwnedCasinoCommitments(casinoConfig.network, account.address);
      const stored = readStoredCasinoCommitment(storageKey);
      let intent = stored
        && sameSuiAddress(stored.owner, account.address)
        && stored.network === casinoConfig.network
        && stored.packageId.toLowerCase() === casinoConfig.packageId.toLowerCase()
        ? stored
        : null;

      if (intent && !intent.commitmentId && !intent.revealDigest) {
        const match = owned.filter((item) =>
          item.asset === intent!.asset
          && item.game === intent!.game
          && item.stake.toString() === intent!.stake,
        );
        if (match.length === 1 && match[0].id) {
          intent = {
            ...intent,
            commitmentId: match[0].id,
            deadlineMs: match[0].deadlineMs?.toString() ?? null,
          };
          saveStoredCasinoCommitment(storageKey, intent);
        }
      }

      if (intent?.revealDigest) {
        let revealResponse: Awaited<ReturnType<typeof dAppKit.getClient>> extends never ? never : unknown;
        let revealStatusKnown = false;
        try {
          revealResponse = await dAppKit.getClient(casinoConfig.network).waitForTransaction({
            digest: intent.revealDigest,
            include: { events: true },
            timeout: 2_000,
            pollSchedule: [0, 250, 600, 1_200],
          });
          revealStatusKnown = true;
        } catch {
          // A timeout is not a failed transaction. Keep the saved reveal digest
          // so the UI will wait for status rather than risk a duplicate reveal.
        }
        const response = revealResponse as { Transaction?: unknown; FailedTransaction?: unknown } | undefined;
        if (!response?.Transaction && (
          revealStatusKnown
          && response?.FailedTransaction
          && intent.commitmentId
          && owned.some((item) => item.id && sameSuiAddress(item.id, intent!.commitmentId!))
        )) {
          intent = { ...intent, revealDigest: null };
          saveStoredCasinoCommitment(storageKey, intent);
        }
      }

      const restoredIntent = intent;
      const combined = [...owned];
      if (restoredIntent && restoredIntent.commitmentId
        && !combined.some((item) => item.id && sameSuiAddress(item.id, restoredIntent.commitmentId!))) {
        combined.unshift({
          id: restoredIntent.commitmentId,
          asset: restoredIntent.asset,
          game: restoredIntent.game,
          stake: BigInt(restoredIntent.stake),
          target: restoredIntent.target,
          above: restoredIntent.above,
          deadlineMs: restoredIntent.deadlineMs ? BigInt(restoredIntent.deadlineMs) : null,
          digest: restoredIntent.commitDigest || undefined,
        });
      } else if (restoredIntent && !restoredIntent.commitmentId) {
        combined.unshift({
          id: null,
          asset: restoredIntent.asset,
          game: restoredIntent.game,
          stake: BigInt(restoredIntent.stake),
          target: restoredIntent.target,
          above: restoredIntent.above,
          deadlineMs: restoredIntent.deadlineMs ? BigInt(restoredIntent.deadlineMs) : null,
          digest: restoredIntent.commitDigest || undefined,
        });
      }

      setPendingCommitmentIntent(restoredIntent);
      setPendingCasinoCommitments(combined.filter((item, index, items) =>
        items.findIndex((candidate) => item.id && candidate.id && sameSuiAddress(item.id, candidate.id)) === index,
      ));
    } catch (error) {
      setPendingCommitmentError(error instanceof Error
        ? error.message
        : 'Could not check this wallet for an unsettled casino commitment.');
      // Keep the browser-persisted intent visible and block new wagers while
      // the chain is unavailable. It is never treated as proof of settlement.
      const stored = readStoredCasinoCommitment(storageKey);
      if (stored) {
        setPendingCommitmentIntent(stored);
        setPendingCasinoCommitments([{
          id: stored.commitmentId,
          asset: stored.asset,
          game: stored.game,
          stake: BigInt(stored.stake),
          target: stored.target,
          above: stored.above,
          deadlineMs: stored.deadlineMs ? BigInt(stored.deadlineMs) : null,
          digest: stored.commitDigest || undefined,
        }]);
      }
    } finally {
      setPendingCommitmentLoading(false);
    }
  };

  useEffect(() => {
    if (!account?.address || !casinoConfig.network || !casinoConfig.packageId) {
      setPendingCasinoCommitments([]);
      setPendingCommitmentIntent(null);
      setPendingCommitmentLoading(false);
      setPendingCommitmentError(null);
      return;
    }
    const storageKey = casinoCommitmentStorageKey(casinoConfig.network, casinoConfig.packageId, account.address);
    const stored = readStoredCasinoCommitment(storageKey);
    setPendingCommitmentIntent(stored);
    setPendingCasinoCommitments(stored ? [{
      id: stored.commitmentId,
      asset: stored.asset,
      game: stored.game,
      stake: BigInt(stored.stake),
      target: stored.target,
      above: stored.above,
      deadlineMs: stored.deadlineMs ? BigInt(stored.deadlineMs) : null,
      digest: stored.commitDigest || undefined,
    }] : []);
    setPendingCommitmentLoading(true);
    void refreshPendingCasinoCommitments();
    const interval = window.setInterval(() => void refreshPendingCasinoCommitments(), 8_000);
    return () => window.clearInterval(interval);
  }, [account?.address, casinoConfig.network, casinoConfig.packageId]);

  useEffect(() => {
    void refreshCasinoLeaderboard();
    void refreshCasinoRounds();
    const interval = window.setInterval(() => {
      void refreshCasinoLeaderboard();
      void refreshCasinoRounds();
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [account?.address, asset, casinoConfig.network]);

  const settlePendingCasinoCommitment = async (commitment: PendingCasinoCommitment) => {
    if (submittingRef.current) return;
    if (!account?.address || !casinoConfig.network || !commitment.id) {
      setNotice('The casino is still locating this commitment on-chain. Keep it open and retry the check.');
      return;
    }
    if (currentNetwork !== casinoConfig.network) {
      dAppKit.switchNetwork(casinoConfig.network);
      setNotice(`Switch your wallet to ${casinoConfig.network} before revealing this round.`);
      return;
    }

    const network = casinoConfig.network;
    const storageKey = casinoCommitmentStorageKey(network, casinoConfig.packageId, account.address);
    let intent = readStoredCasinoCommitment(storageKey);
    const revealAlreadySubmitted = Boolean(
      intent?.commitmentId
      && sameSuiAddress(intent.commitmentId, commitment.id)
      && intent.revealDigest,
    );
    if (casinoWalletPreviewPlayPaused && !revealAlreadySubmitted) {
      setNotice('Casino reveals are paused in the browser until the package and wallet-preview flow are verified. No transaction was created.');
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitPhase('preparing');
    setWalletApprovalStep('reveal');
    try {
      let digest = intent?.commitmentId && sameSuiAddress(intent.commitmentId, commitment.id)
        ? intent.revealDigest
        : null;
      let events: unknown[] = [];
      if (digest) {
        setNotice(`Reveal ${digest.slice(0, 10)}… was already submitted. Checking its status before offering another approval.`);
        setSubmitPhase('confirming');
        const confirmation = await dAppKit.getClient(network).waitForTransaction({
          digest,
          include: { events: true },
          timeout: casinoTransactionTimeoutMs,
          pollSchedule: casinoTransactionPollScheduleMs,
        });
        if (!('Transaction' in confirmation) || !confirmation.Transaction) {
          throw new Error(`Reveal ${digest} has not confirmed yet. This round remains preserved; do not start another wager.`);
        }
        events = confirmation.Transaction.events || [];
      } else {
        const client = getWalletReadClient(network);
        const response = await client.getObject({ objectId: commitment.id, include: { json: true } });
        const object = (response as unknown as {
          object?: { type?: string; json?: unknown };
        }).object;
        const coinType = commitment.asset === 'jason' ? casinoConfig.jasonCoinType : '0x2::sui::SUI';
        const expectedType = normalizeMoveType(`${casinoConfig.packageId}::casino::RoundCommitment<${coinType}>`);
        const fields = object?.json && typeof object.json === 'object'
          ? ('fields' in object.json && object.json.fields && typeof object.json.fields === 'object'
            ? object.json.fields as Record<string, unknown>
            : object.json as Record<string, unknown>)
          : {};
        const aboveValue = moveScalar(fields.above);
        if (
          !object?.type
          || normalizeMoveType(object.type) !== expectedType
          || !sameSuiAddress(String(moveScalar(fields.player) || ''), account.address)
          || parseEventBigInt(fields.wager) !== commitment.stake
          || eventNumber(fields.game) !== gameCode(commitment.game)
          || eventNumber(fields.target) !== commitment.target
          || (aboveValue === true || aboveValue === 'true') !== commitment.above
        ) {
          throw new Error('The commitment did not match this wallet and wager on-chain. It remains pending; no reveal was signed.');
        }
        const houseId = commitment.asset === 'jason' ? casinoConfig.jasonHouseId : casinoConfig.houseId;
        const revealTx = new Transaction();
        revealTx.setGasBudget(casinoGasBudgetMist);
        revealTx.setSender(account.address);
        revealTx.moveCall({
          target: buildCasinoTarget(casinoConfig, 'casino', commitment.asset === 'jason' ? 'reveal_jason_round_safe' : 'reveal_sui_round_safe'),
          arguments: [
            revealTx.object(commitment.id),
            revealTx.object(houseId),
            revealTx.object(casinoConfig.revenueConfigId),
            revealTx.object('0x8'),
            revealTx.object('0x6'),
          ],
        });
        const resolvedReveal = Transaction.from(await revealTx.build({ client }));
        setSubmitPhase('wallet');
        setNotice(`Approve the reveal for your ${formatTokenAmount(commitment.stake, commitment.asset === 'jason' ? 6 : 9, 6)} ${commitment.asset.toUpperCase()} ${commitment.game} round.`);
        const result = await dAppKit.signAndExecuteTransaction({ transaction: await resolvedReveal.toJSON() });
        if ('FailedTransaction' in result) {
          throw new Error(result.FailedTransaction?.status.error?.message || 'The wallet rejected the reveal. Your pending round is still available here.');
        }
        digest = result.Transaction.digest;
        intent = {
          owner: account.address,
          network,
          packageId: casinoConfig.packageId,
          asset: commitment.asset,
          game: commitment.game,
          stake: commitment.stake.toString(),
          target: commitment.target,
          above: commitment.above,
          commitmentId: commitment.id,
          commitDigest: commitment.digest || intent?.commitDigest || null,
          revealDigest: digest,
          deadlineMs: commitment.deadlineMs?.toString() ?? intent?.deadlineMs ?? null,
          createdAt: intent?.createdAt ?? Date.now(),
        };
        saveStoredCasinoCommitment(storageKey, intent);
        setPendingCommitmentIntent(intent);
        setSubmitPhase('confirming');
        setNotice(`Reveal ${digest.slice(0, 10)}… submitted. Waiting for Sui confirmation; this round will stay visible until it settles.`);
        const confirmation = await dAppKit.getClient(network).waitForTransaction({
          digest,
          include: { events: true },
          timeout: casinoTransactionTimeoutMs,
          pollSchedule: casinoTransactionPollScheduleMs,
        });
        if (!('Transaction' in confirmation) || !confirmation.Transaction) {
          throw new Error(`Reveal ${digest} has not confirmed yet. It will remain visible until its status is known.`);
        }
        events = confirmation.Transaction.events || [];
      }

      const playData = eventJson(events.find((event) => {
        const value = event as { eventType?: string };
        return value.eventType?.endsWith('::PlayEvent');
      }));
      const player = playData?.player ? String(moveScalar(playData.player)) : '';
      const eventGame = playData ? eventNumber(playData.game) : NaN;
      const outcome = playData ? eventNumber(playData.outcome) : NaN;
      const stake = playData ? parseEventBigInt(playData.stake) : null;
      const payout = playData ? parseEventBigInt(playData.payout) : null;
      const chainRound = playData ? parseEventBigInt(playData.round) : null;
      const rawWon = playData ? moveScalar(playData.won) : undefined;
      const hasWonFlag = rawWon === true || rawWon === false || rawWon === 'true' || rawWon === 'false';
      const won = eventBoolean(rawWon);
      const houseOutcomeValid = !isHouseGameId(commitment.game)
        || isValidHouseGameOutcome(commitment.game, outcome);
      const expectedHousePayoutBps = isHouseGameId(commitment.game)
        ? expectedHouseGamePayoutBps(commitment.game, commitment.target, outcome)
        : null;
      const expectedHousePayout = expectedHousePayoutBps === null
        ? null
        : commitment.stake * BigInt(expectedHousePayoutBps) / 100n;
      const revenueEventValid = !isHouseGameId(commitment.game)
        || houseGameRevenueEventMatches(events, {
          player: account.address,
          recipient: revenueRecipient,
          game: gameCode(commitment.game),
          stake: commitment.stake,
          round: chainRound,
        });
      if (
        !sameSuiAddress(player, account.address)
        || eventGame !== gameCode(commitment.game)
        || !Number.isInteger(outcome)
        || !houseOutcomeValid
        || stake !== commitment.stake
        || payout === null
        || !hasWonFlag
        || won !== (payout > 0n)
        || (isHouseGameId(commitment.game) && expectedHousePayout !== payout)
        || !revenueEventValid
      ) {
        throw new Error(`Reveal ${digest || ''} is confirmed, but its result could not be verified. The commitment is settled; check the transaction before playing again.`);
      }
      const payoutData = eventJson(events.find((event) => {
        const value = event as { eventType?: string };
        return value.eventType?.endsWith('::RoundPayoutCreatedEvent');
      }));
      const payoutId = payoutData?.payout_id ? String(moveScalar(payoutData.payout_id)) : '';
      const payoutAmount = payoutData ? parseEventBigInt(payoutData.amount) : null;
      const payoutPlayer = payoutData?.player ? String(moveScalar(payoutData.player)) : '';
      if (payout > 0n) {
        if (!/^0x[0-9a-f]+$/i.test(payoutId) || payoutAmount !== payout || !sameSuiAddress(payoutPlayer, account.address)) {
          throw new Error(`Reveal ${digest || ''} is confirmed, but its payout claim could not be verified. Check the transaction before playing again.`);
        }
        setPayoutClaim({ id: payoutId, asset: commitment.asset, amount: payout });
      } else {
        if (payoutData) {
          throw new Error(`Reveal ${digest || ''} created a payout object for a zero-payout result. Check the transaction before playing again.`);
        }
        setPayoutClaim(null);
      }
      window.localStorage.removeItem(storageKey);
      setPendingCommitmentIntent(null);
      setPendingCasinoCommitments((current) => current.filter((item) => !sameSuiAddress(item.id || undefined, commitment.id!)));
      setLastSettlement({
        digest: digest || '',
        game: commitment.game,
        asset: commitment.asset,
        target: commitment.target,
        stake,
        fee: stake * 250n / 10_000n,
        outcome,
        payout,
        won,
      });
      setArcadeReveal(null);
      setWinCelebrationOpen(false);
      setSubmittedRounds((current) => [
        { game: gameOptions.find((option) => option.id === commitment.game)?.label || commitment.game, digest: digest || '' },
        ...current,
      ].slice(0, 4));
      setWagerConfirmed(false);
      setNotice(payout > 0n
        ? `Your ${commitment.game} round settled on-chain. The verified ${formatTokenAmount(payout, commitment.asset === 'jason' ? 6 : 9, 6)} ${commitment.asset.toUpperCase()} payout is ready for its separate claim approval.`
        : `Your ${commitment.game} round settled on-chain. The verified result created no payout.`);
      void refreshPendingCasinoCommitments();
      void Promise.all([refreshHouseStatus(), refreshBalance(account.address)]);
    } catch (error) {
      setNotice(formatError(error));
      void refreshPendingCasinoCommitments();
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      setSubmitPhase('idle');
      setWalletApprovalStep(null);
    }
  };

  const stopSlotSpin = (symbols: string[]) => {
    if (slotTimer.current !== null) {
      window.clearInterval(slotTimer.current);
      slotTimer.current = null;
    }
    setSlotSpinning(false);
    setSlotSymbols(symbols);
  };

  const startSlotSpin = () => {
    if (slotTimer.current !== null) window.clearInterval(slotTimer.current);
    setSlotSpinning(true);
    slotTimer.current = window.setInterval(() => {
      setSlotSymbols(() => Array.from({ length: 3 }, () => String(Math.floor(Math.random() * 10))));
    }, 85);
  };

  useEffect(() => () => {
    if (slotTimer.current !== null) window.clearInterval(slotTimer.current);
  }, []);

  useEffect(() => {
    const currentArcadeReveal = arcadeReveal?.game === activeGame ? arcadeReveal : null;
    const currentSettlement = lastSettlement?.game === activeGame ? lastSettlement : null;
    const hasLiveRound = isSubmitting || Boolean(currentArcadeReveal) || Boolean(currentSettlement);
    if (!hasLiveRound) {
      setLiveActionProgress(0);
      return;
    }

    // The chain remains the source of truth. This progress value is only the
    // shared presentation clock that lets every room show the signed move
    // travelling through the wallet and network before the verified result is
    // painted into the scene.
    if (currentSettlement) {
      setLiveActionProgress(1);
      return;
    }

    const revealingVerifiedOutcome = Boolean(currentArcadeReveal || currentSettlement);
    const duration = revealingVerifiedOutcome ? arcadeResultRevealDurationMs : 5_200;
    const startedAt = window.performance.now();
    setLiveActionProgress(0);
    let frame = 0;
    const animate = (now: number) => {
      const rawProgress = Math.min(1, (now - startedAt) / duration);
      const easedProgress = 1 - ((1 - rawProgress) ** 2);
      setLiveActionProgress(revealingVerifiedOutcome ? easedProgress : Math.min(.9, easedProgress * .9));
      if (rawProgress < 1 && (revealingVerifiedOutcome || easedProgress < 1)) {
        frame = window.requestAnimationFrame(animate);
      }
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [activeGame, arcadeReveal?.game, arcadeReveal?.outcome, isSubmitting, lastSettlement?.game]);

  useEffect(() => {
    const modal = walletModalRef.current;
    if (!modal) return;
    const handleClosed = () => setWalletPickerOpen(false);
    modal.addEventListener('closed', handleClosed);
    return () => modal.removeEventListener('closed', handleClosed);
  }, []);

  useEffect(() => {
    if (account) setWalletPickerOpen(false);
  }, [account?.address]);

  const refreshBalance = async (address = account?.address) => {
    if (!address || !casinoConfig.network || !activeHouseEnabled) {
      setBalance(null);
      setSuiBalance(null);
      return;
    }
    try {
      const client = getWalletReadClient(casinoConfig.network);
      const balances = await readWalletBalances(client, address, activeCoinType);
      setBalance(balances.asset);
      setSuiBalance(balances.sui);
      setBalanceError(null);
    } catch (error) {
      setBalance(null);
      setSuiBalance(null);
      setBalanceError(formatError(error));
    }
  };

  const refreshHouseStatus = async () => {
    if (!activeHouseEnabled || !casinoConfig.network || !activeHouseId) {
      setHouseLoading(false);
      setHouseError(assetIsJason
        ? 'JASON House is not configured. Create and fund the upgraded JasonHouse, then set VITE_JASON_CASINO_JASON_HOUSE_ID.'
        : casinoConfig.error || 'Casino configuration is incomplete.');
      return;
    }
    setHouseLoading(true);
    setHouseError(null);
    try {
      const client = dAppKit.getClient(casinoConfig.network);
      const [packageResponse, houseResponse, revenueResponse] = await Promise.all([
        client.getObject({ objectId: casinoConfig.packageId }),
        client.getObject({ objectId: activeHouseId, include: { json: true } }),
        client.getObject({ objectId: casinoConfig.revenueConfigId, include: { json: true } }),
      ]);
      if (packageResponse.object.type !== 'package') {
        throw new Error('The configured package ID is not a published Move package.');
      }
      const expectedHouse = assetIsJason ? 'JasonHouse' : 'House';
      if (!expectedStructType(casinoConfig, expectedHouse)(houseResponse.object.type)) {
        throw new Error(`${assetLabel} House object type mismatch: ${houseResponse.object.type}`);
      }
      if (!expectedStructType(casinoConfig, 'RevenueConfig')(revenueResponse.object.type)) {
        throw new Error(`RevenueConfig object type mismatch: ${revenueResponse.object.type}`);
      }
      const revenueConfig = parseRevenueConfig(revenueResponse.object.json);
      setRevenueRecipient(revenueConfig.recipient);
      const house = parseHouseObject(houseResponse.object.json);
      setHouseStatus({ ...house, checkedNetwork: casinoConfig.network, checkedAt: new Date() });
      setNotice('Live House ready. Review the live limits and confirm your wager.');
    } catch (error) {
      setHouseStatus(null);
      setRevenueRecipient(null);
      setHouseError(formatError(error));
    } finally {
      setHouseLoading(false);
    }
  };

  const refreshJasonBlackjackTable = async (requestedId = jasonTableId) => {
    const tableId = requestedId.trim();
    if (!jasonTableV2Enabled || !casinoConfig.network || !tableId) {
      setJasonTable(null);
      setJasonTableError(null);
      return;
    }
    setJasonTableLoading(true);
    try {
      const client = dAppKit.getClient(casinoConfig.network);
      const response = await client.getObject({ objectId: tableId, include: { json: true } });
      const object = response.object as { type?: string; version?: unknown; json?: Record<string, unknown> | null };
       if (!object.type || !expectedStructType(casinoConfig, 'JasonBlackjackTableV2')(object.type)) {
        throw new Error(`The configured shared table type is invalid: ${object.type || 'unknown object'}`);
      }
      const objectVersion = object.version === undefined ? 0n : parseTableUint(object.version, 'object_version');
      const nextTable = parseJasonBlackjackTable(tableId, objectVersion, object.json);
      setJasonTable((current) => current && objectVersion > 0n && current.objectVersion > objectVersion ? current : nextTable);
      setJasonTableError(null);
    } catch (error) {
      setJasonTableError(formatError(error));
    } finally {
      setJasonTableLoading(false);
    }
  };

  const refreshJasonBlackjackLobbies = async () => {
    const requestId = jasonLobbiesRequestRef.current + 1;
    jasonLobbiesRequestRef.current = requestId;
    if (!jasonTableV2Enabled || !casinoConfig.network) {
      jasonLobbiesRef.current = [];
      setJasonLobbies([]);
      setJasonLobbiesError(null);
      return;
    }
    setJasonLobbiesLoading(true);
    try {
      const client = dAppKit.getClient(casinoConfig.network);
      const packageIds = [...new Set(casinoConfig.packageLineage)].filter(Boolean);
      const eventPages = await Promise.all(packageIds.map((packageId) => client.listEvents({
        filter: { eventType: `${packageId}::casino::JasonBlackjackTableV2CreatedEvent` },
        limit: 50,
        order: 'descending',
      })));
      const discoveredTableIds = eventPages.flatMap((page) => page.events.map((event) => {
        const tableId = eventJson(event)?.table_id;
        return typeof tableId === 'string' ? tableId : '';
      }).filter(Boolean));
      // Keep already-discovered live tables in the refresh set. A table can
      // outlive the newest page of CreatedEvents while its round is still in
      // progress, so dropping it here made the lobby browser look empty to
      // observers at exactly the moment they needed to see the live table.
      const tableIds = [...new Set([
        ...jasonLobbiesRef.current.map((lobby) => lobby.id),
        ...discoveredTableIds,
      ])].slice(0, 50);
      const tables = await Promise.all(tableIds.map(async (tableId) => {
        try {
          const response = await client.getObject({ objectId: tableId, include: { json: true } });
          const object = response.object as { type?: string; version?: unknown; json?: Record<string, unknown> | null };
          if (!object.type || !expectedStructType(casinoConfig, 'JasonBlackjackTableV2')(object.type)) return null;
          const table = parseJasonBlackjackTable(tableId, object.version === undefined ? 0n : parseTableUint(object.version, 'object_version'), object.json);
            const occupiedSeats = table.seats.filter((seat) => seat.occupied);
           const allOccupiedSeatsReady = occupiedSeats.length > 0 && occupiedSeats.every((seat) => seat.ready);
            const lobbyStillOpen = table.phase === 0
              && table.lobbyDeadlineMs > BigInt(Date.now())
              && table.seats.some((seat) => !seat.occupied);
           const roundStillPlaying = table.phase === 1;
           return lobbyStillOpen || roundStillPlaying ? table : null;
        } catch {
          return null;
        }
      }));
      if (requestId !== jasonLobbiesRequestRef.current) return;
      const nextLobbies = tables.filter((table): table is JasonBlackjackLobbyView => table !== null);
       jasonLobbiesRef.current = nextLobbies;
       setJasonLobbies(nextLobbies);
      setJasonLobbiesError(null);
    } catch (error) {
      if (requestId !== jasonLobbiesRequestRef.current) return;
      jasonLobbiesRef.current = [];
      setJasonLobbies([]);
      setJasonLobbiesError(formatError(error));
    } finally {
      if (requestId === jasonLobbiesRequestRef.current) setJasonLobbiesLoading(false);
    }
  };

  useEffect(() => {
    void refreshBalance();
  }, [account?.address, currentNetwork, asset, activeHouseEnabled]);

  useEffect(() => {
    let cancelled = false;
    void refreshHouseStatus().then(() => {
      if (cancelled) setHouseStatus(null);
    });
    const interval = window.setInterval(() => void refreshHouseStatus(), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [casinoConfig.network, casinoConfig.packageId, casinoConfig.houseId, casinoConfig.jasonHouseId, casinoConfig.revenueConfigId, asset]);

  useEffect(() => {
    void refreshJasonBlackjackTable();
    if (!jasonTableV2Enabled || !jasonTableId.trim() || isSubmitting) return;
    // Keep live and settled table reads on the same cadence so seated
    // observers reveal the dealer hand and winning seats shortly after the
    // final action, instead of waiting on the lobby poll interval.
    const pollMs = jasonTable?.phase === 0 ? sharedBlackjackLobbyPollMs : sharedBlackjackLivePollMs;
    const interval = window.setInterval(() => void refreshJasonBlackjackTable(), pollMs);
    return () => window.clearInterval(interval);
  }, [jasonTableV2Enabled, casinoConfig.network, casinoConfig.packageId, isSubmitting]);

  useEffect(() => {
    void refreshJasonBlackjackLobbies();
    if (!jasonTableV2Enabled) return;
    const interval = window.setInterval(() => void refreshJasonBlackjackLobbies(), 8_000);
    return () => window.clearInterval(interval);
  }, [jasonTableV2Enabled, casinoConfig.network, casinoConfig.packageId]);

  const disconnect = async () => {
    await dAppKit.disconnectWallet();
    setWalletPickerOpen(false);
    setNotice('Wallet disconnected. No transaction was sent.');
  };

  const changeWallet = async () => {
    try {
      await dAppKit.disconnectWallet();
    } catch (error) {
      console.warn('Wallet disconnect was not acknowledged by the wallet extension.', error);
    } finally {
      setWalletModalNonce((current) => current + 1);
      setWalletPickerOpen(true);
      setNotice('Select the wallet and account you want this casino to use.');
    }
  };

  const openWalletPicker = () => {
    // Remount the picker on every explicit attempt. This re-reads wallets
    // injected after page load and recovers browsers that registered a wallet
    // after the first modal render.
    setWalletModalNonce((current) => current + 1);
    setWalletPickerOpen(true);
  };

  const readBlackjackSession = async (client: ReturnType<typeof dAppKit.getClient>, sessionId: string) => {
    const response = await client.getObject({ objectId: sessionId, include: { json: true } });
    const object = response.object as { type?: string; json?: Record<string, unknown> | null; owner?: unknown };
    const expectedName = assetIsJason ? 'JasonBlackjackSession' : 'BlackjackSession';
    if (!object.type?.endsWith(`::casino::${expectedName}`)) {
      throw new Error(`The wallet session object type did not match ${expectedName}.`);
    }
    const session = parseBlackjackSession(sessionId, object.json);
    if (account?.address && !sameSuiAddress(session.player, account.address)) {
      throw new Error('This Blackjack hand belongs to a different wallet. Reconnect the wallet that opened it.');
    }
    const owner = object.owner as { AddressOwner?: unknown } | null | undefined;
    if (owner?.AddressOwner && account?.address && !sameSuiAddress(String(owner.AddressOwner), account.address)) {
      throw new Error('The connected wallet does not own this Blackjack session.');
    }
    return session;
  };

  const waitForBlackjackSession = async (
    client: ReturnType<typeof dAppKit.getClient>,
    sessionId: string,
  ) => {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        return await readBlackjackSession(client, sessionId);
      } catch (error) {
        lastError = error;
        if (attempt === 5) break;
        await new Promise((resolve) => window.setTimeout(resolve, 300 * (attempt + 1)));
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error('The confirmed Blackjack session could not be read from the network.');
  };

  const retryConfirmedBlackjackSession = async () => {
    if (!account || !casinoConfig.network || !blackjackSessionRecoveryId) {
      setNotice('The confirmed hand cannot be reloaded until its wallet and network are available.');
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitPhase('preparing');
    try {
      const session = await waitForBlackjackSession(
        dAppKit.getClient(casinoConfig.network),
        blackjackSessionRecoveryId,
      );
      if (session.status !== 0) {
        throw new Error('The hand is no longer active. Check the confirmed transaction before taking another action.');
      }
      setBlackjackSession(session);
      setBlackjackPhase('active');
      setBlackjackPendingDigest(null);
      setBlackjackSessionRecoveryId(null);
      setNotice(`Confirmed Blackjack hand reloaded. You have ${session.playerTotal}; choose Hit or Stand.`);
    } catch (error) {
      setNotice(`The confirmed Blackjack hand is still unavailable. Do not open another hand yet. ${formatError(error)}`);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      setSubmitPhase('idle');
    }
  };

  const submitBlackjackAction = async (action: 'hit' | 'stand' | 'forfeit') => {
    if (casinoRailPaused) {
      setNotice(casinoFairOddsPlayPaused
        ? 'Casino play is paused until the upgraded, disclosed house-edge package is published and verified. No transaction was created.'
        : 'Casino play is paused while wallet-preview result exposure is fixed. No transaction was created.');
      return;
    }
    if (!account || !blackjackSession) {
      setNotice('Open a Blackjack hand before using a hand action.');
      return;
    }
    if (!sameSuiAddress(blackjackSession.player, account.address)) {
      setNotice('Reconnect the wallet that opened this Blackjack hand before signing another action.');
      return;
    }
    const network = casinoConfig.network;
    if (!network || !activeHouseId || !activeHouseEnabled) {
      setNotice('The configured Blackjack House is unavailable.');
      return;
    }
    if (currentNetwork !== network) {
      dAppKit.switchNetwork(network);
      setNotice(`Your wallet is on ${currentNetwork}. Switch it to ${network}, then submit again.`);
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitPhase('preparing');
    setNotice(`Preparing the on-chain Blackjack ${action} transaction.`);
    try {
      const tx = new Transaction();
      tx.setSender(account.address);
      tx.setGasBudget(casinoGasBudgetMist);
      const functionName = action === 'hit'
        ? assetIsJason ? 'hit_jason_blackjack' : 'hit_blackjack'
        : action === 'stand'
          ? assetIsJason ? 'stand_jason_blackjack' : 'stand_blackjack'
          : assetIsJason ? 'forfeit_jason_blackjack' : 'forfeit_blackjack';
      const args = [tx.object(blackjackSession.id), tx.object(activeHouseId)];
      if (action !== 'forfeit') {
        args.push(tx.object(casinoConfig.revenueConfigId), tx.object('0x8'));
      }
      tx.moveCall({
        target: buildCasinoTarget(casinoConfig, 'casino', functionName),
        arguments: args,
      });
      setSubmitPhase('wallet');
      const result = await dAppKit.signAndExecuteTransaction({ transaction: tx });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'Sui rejected the Blackjack transaction.');
      }
      const digest = result.Transaction.digest;
      setSubmitPhase('confirming');
      setNotice(`Wallet approved. Confirming Blackjack transaction ${digest.slice(0, 10)}…`);
      const confirmationResult = await dAppKit.getClient(network).waitForTransaction({
        digest,
        include: { events: true },
        timeout: casinoTransactionTimeoutMs,
        pollSchedule: casinoTransactionPollScheduleMs,
      });
      if (!('Transaction' in confirmationResult)) throw new Error(`Transaction ${digest} did not return a final status.`);
      const confirmedTransaction = confirmationResult.Transaction;
      if (!confirmedTransaction) throw new Error(`Transaction ${digest} did not include a confirmed transaction payload.`);
      const events = confirmedTransaction.events || [];
      const actionEvent = events.find((event) => event.eventType.endsWith('::BlackjackActionEvent'));
      const settlementEvent = events.find((event) => event.eventType.endsWith('::BlackjackSettledEvent'));
       const settlementCardsEvent = events.find((event) => event.eventType.endsWith('::BlackjackSettlementCardsEvent'));
      const actionData = actionEvent ? eventJson(actionEvent) : null;
      const settlementData = settlementEvent ? eventJson(settlementEvent) : null;
       const settlementCardsData = settlementCardsEvent ? eventJson(settlementCardsEvent) : null;
       const actionSessionId = actionData?.session_id ? String(actionData.session_id) : '';
       const settlementSessionId = settlementData?.session_id ? String(settlementData.session_id) : '';
       if ((actionData && actionSessionId.toLowerCase() !== blackjackSession.id.toLowerCase())
         || (settlementData && settlementSessionId.toLowerCase() !== blackjackSession.id.toLowerCase())) {
         throw new Error(`Transaction ${digest} returned a Blackjack event for a different session.`);
       }
      if (action === 'hit' && !settlementData) {
         const updatedSession = await waitForBlackjackSession(dAppKit.getClient(network), blackjackSession.id);
        const card = actionData ? eventNumber(actionData.card) : NaN;
         const playerCards = updatedSession.playerCards.length > blackjackSession.playerCards.length
           ? updatedSession.playerCards
           : Number.isInteger(card) && card >= 1 && card <= 13
             ? [...blackjackSession.playerCards, card]
             : updatedSession.playerCards;
        setBlackjackSession({
          ...updatedSession,
           playerCards,
           playerTotal: actionData?.player_total ? eventNumber(actionData.player_total) : updatedSession.playerTotal,
        });
        setBlackjackPhase('active');
        setNotice(`Hit confirmed on-chain. Your hand is ${updatedSession.playerTotal}. Decide whether to hit again or stand.`);
      } else {
        if (!settlementData) throw new Error(`Transaction ${digest} confirmed without BlackjackSettledEvent.`);
        const playerTotal = eventNumber(settlementData.player_total);
        const dealerTotal = eventNumber(settlementData.dealer_total);
        const parsedStake = parseEventBigInt(settlementData.stake);
        const parsedPayout = parseEventBigInt(settlementData.payout);
        const parsedFee = parseEventBigInt(settlementData.fee);
        const resultCode = eventNumber(settlementData.result);
        const settlementPlayer = settlementData.player ? String(settlementData.player) : '';
        if (!Number.isInteger(playerTotal) || !Number.isInteger(dealerTotal) || parsedStake === null || parsedPayout === null || parsedFee === null || ![0, 1, 2, 3, 4].includes(resultCode)) {
          throw new Error(`Transaction ${digest} returned a malformed Blackjack settlement.`);
        }
        if (!sameSuiAddress(settlementPlayer, account.address)) {
          throw new Error(`Transaction ${digest} returned a Blackjack settlement for a different player.`);
        }
        if (parsedStake !== blackjackSession.wager) {
          throw new Error(`Transaction ${digest} returned a Blackjack stake that does not match the open hand.`);
        }
         let settledPlayerCards = blackjackSession.playerCards;
         let settledDealerCards = blackjackSession.dealerCards;
         if (!settlementCardsData) {
           throw new Error(`Transaction ${digest} confirmed without BlackjackSettlementCardsEvent.`);
         }
         if (settlementCardsData) {
           const cardsSessionId = settlementCardsData.session_id ? String(settlementCardsData.session_id) : '';
           if (cardsSessionId.toLowerCase() !== blackjackSession.id.toLowerCase()) {
             throw new Error(`Transaction ${digest} returned Blackjack cards for a different session.`);
           }
           settledPlayerCards = parseCardVector(settlementCardsData.player_cards);
           settledDealerCards = parseCardVector(settlementCardsData.dealer_cards);
           if (
             blackjackHandTotal(settledPlayerCards) !== playerTotal
             || blackjackHandTotal(settledDealerCards) !== dealerTotal
           ) {
             throw new Error(`Transaction ${digest} returned Blackjack cards that do not match its settlement totals.`);
           }
         }
        const expectedResult = resultCode === 4
          ? 4
          : blackjackResultFromHands(settledPlayerCards, settledDealerCards, playerTotal, dealerTotal);
        const expectedPayout = blackjackExpectedPayout(parsedStake, expectedResult);
        const expectedFee = blackjackExpectedFee(parsedStake, expectedResult);
        if (
          resultCode !== expectedResult
          || parsedPayout !== expectedPayout
          || parsedFee !== expectedFee
        ) {
          throw new Error(`Transaction ${digest} returned Blackjack result or payout values that do not match the settled hand.`);
        }
         const payoutEvent = events.find((event) => event.eventType.endsWith('::RoundPayoutCreatedEvent'));
         const payoutData = eventJson(payoutEvent);
         const payoutId = payoutData?.payout_id ? String(moveScalar(payoutData.payout_id)) : '';
         const payoutAmount = payoutData ? parseEventBigInt(payoutData.amount) : null;
         const payoutPlayer = payoutData?.player ? String(moveScalar(payoutData.player)) : '';
         if (parsedPayout > 0n) {
           if (
             !/^0x[0-9a-f]+$/i.test(payoutId)
             || payoutAmount !== parsedPayout
             || !sameSuiAddress(payoutPlayer, account.address)
           ) {
             throw new Error(`Transaction ${digest} reported a Blackjack win without a valid owned payout claim.`);
           }
           setPayoutClaim({ id: payoutId, asset, amount: payoutAmount });
         } else {
           setPayoutClaim(null);
         }
        const won = resultCode === 1 || resultCode === 3;
        const settledSession = {
          ...blackjackSession,
           playerCards: settledPlayerCards,
           dealerCards: settledDealerCards,
          playerTotal,
          dealerTotal,
          status: resultCode === 4 ? 2 : 1,
        };
        setBlackjackSession(settledSession);
        setBlackjackPhase('settled');
        setLastSettlement({
          digest,
          game: 'blackjack',
          asset,
          target: 0,
          stake: parsedStake,
          fee: parsedFee,
          outcome: playerTotal * 100 + dealerTotal,
          payout: parsedPayout,
          won,
        });
        setWinCelebrationOpen(true);
        setSubmittedRounds((current) => [{ game: `Blackjack ${action}`, digest }, ...current].slice(0, 4));
        setCasinoSaveStatus('saving');
        const [leaderboardSynced, historySynced] = await Promise.all([
          refreshCasinoLeaderboard(),
          refreshCasinoRounds(),
        ]);
        setCasinoSaveStatus(leaderboardSynced && historySynced ? 'saved' : 'error');
         setNotice(`Blackjack settled on-chain: player ${playerTotal}, dealer ${dealerTotal}. ${won ? `Payout claim ready: ${formatTokenAmount(parsedPayout, assetDecimals, 6)} ${assetLabel}. Approve the separate claim when ready.` : resultCode === 2 ? 'Push: your stake was returned.' : 'No payout was created.'}`);
        setWagerConfirmed(false);
        await Promise.all([refreshHouseStatus(), refreshBalance(account.address)]);
      }
      setSubmittedRounds((current) => current.some((entry) => entry.digest === digest) ? current : [{ game: `Blackjack ${action}`, digest }, ...current].slice(0, 4));
    } catch (error) {
      setNotice(formatError(error));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      setSubmitPhase('idle');
    }
  };

  const submitJasonTableAction = async (
    action: 'create' | 'join' | 'ready' | 'start' | 'hit' | 'stand' | 'forfeit' | 'timeout' | 'cancel' | 'expire' | 'rematch' | 'transfer',
    seatIndex?: number,
    ready?: boolean,
    newHost?: string,
    requestedTableId?: string,
  ) => {
    if (casinoRailPaused) {
      setNotice(casinoFairOddsPlayPaused
        ? 'Casino play is paused until the upgraded, disclosed house-edge package is published and verified. No transaction was created.'
        : 'Casino play is paused while wallet-preview result exposure is fixed. No transaction was created.');
      return;
    }
    if (!account) {
      setWalletPickerOpen(true);
      setNotice('Connect a Sui wallet before using the shared Blackjack table.');
      return;
    }
    const network = casinoConfig.network;
    if (!network || !casinoConfig.jasonHouseId || !casinoConfig.revenueConfigId || !casinoConfig.jasonEnabled || !jasonTableV2Enabled) {
      setNotice('The JASON Blackjack table is not configured.');
      return;
    }
    if (currentNetwork !== network) {
      dAppKit.switchNetwork(network);
      setNotice(`Your wallet is on ${currentNetwork}. Switch it to ${network}, then submit again.`);
      return;
    }
    const tableId = (requestedTableId || jasonTableId).trim();
    if (action !== 'create' && !tableId) {
      setNotice('Enter a shared table ID, or create a lobby first.');
      return;
    }
    if (['hit', 'stand', 'forfeit'].includes(action) && (!Number.isInteger(seatIndex) || seatIndex === undefined || seatIndex < 0 || seatIndex > 5)) {
      setNotice('Your Blackjack seat is not available. Refresh the shared table.');
      return;
    }
    if (['hit', 'stand', 'forfeit'].includes(action) && !jasonTable) {
      setNotice('Refresh the table before signing an action.');
      return;
    }
    if (['hit', 'stand', 'forfeit'].includes(action) && jasonTable && seatIndex !== undefined) {
      const actionSeat = jasonTable.seats[seatIndex];
      const turnExpired = jasonTable.phase !== 1 || jasonTable.turnSeat !== seatIndex || BigInt(Date.now()) >= jasonTable.turnDeadlineMs;
      if (!actionSeat?.occupied || !sameSuiAddress(actionSeat.player, account.address)) {
        setNotice('This wallet does not own the selected seat. Your action was blocked.');
        return;
      }
      if (actionSeat.status !== 0 || turnExpired) {
        setNotice('That action is no longer available. The table has moved to another turn.');
        void refreshJasonBlackjackTable(tableId);
        return;
      }
    }
    if (['ready', 'start', 'timeout', 'cancel', 'expire', 'rematch', 'transfer'].includes(action) && !jasonTable) {
      setNotice('Refresh the table before signing an action.');
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitPhase('preparing');
    setNotice(action === 'create'
      ? 'Creating a six-seat Blackjack lobby.'
      : action === 'join'
        ? `Preparing wallet approval for exactly ${stake} JASON.`
        : action === 'ready'
          ? `${ready ? 'Marking your seat ready' : 'Clearing your ready state'} on-chain.`
        : `Preparing the shared Blackjack ${action} transaction.`);
    try {
      const tx = new Transaction();
      tx.setSender(account.address);
      tx.setGasBudget(casinoGasBudgetMist);
      const client = getWalletReadClient(network);
      let transactionTable = jasonTable;
      let wager: TransactionArgument | undefined;

      // Timeout is permissionless, so always use the latest on-chain action
      // sequence. The 1-second countdown can be correct while the table
      // state is already one action behind due to gRPC read lag.
      if (action === 'timeout') {
        const latestResponse = await client.getObject({ objectId: tableId, include: { json: true } });
        const latestObject = latestResponse.object as { type?: string; version?: unknown; json?: Record<string, unknown> | null };
        if (!latestObject.type || !expectedStructType(casinoConfig, 'JasonBlackjackTableV2')(latestObject.type)) {
          throw new Error('The live Blackjack table type is invalid. Refresh the table and try again.');
        }
        transactionTable = parseJasonBlackjackTable(
          tableId,
          latestObject.version === undefined ? 0n : parseTableUint(latestObject.version, 'object_version'),
          latestObject.json,
        );
        setJasonTable(transactionTable);
        if (transactionTable.phase !== 1 || transactionTable.turnSeat === 255) {
          throw new Error('That Blackjack turn has already moved on. Refresh the table.');
        }
        if (BigInt(Date.now()) < transactionTable.turnDeadlineMs) {
          throw new Error('The active turn has not expired yet. Wait until the 60-second deadline passes.');
        }
      }

      if (action === 'join') {
        const requestedStake = parseTokenAmount(stake, 6);
        if (requestedStake === null || requestedStake <= 0n) throw new Error('Enter a valid positive JASON stake.');
        const freshBalances = await readWalletBalances(client, account.address, casinoConfig.jasonCoinType);
        if (freshBalances.sui < casinoGasBudgetMist) {
          throw new Error(`Keep at least ${formatTokenAmount(casinoGasBudgetMist, 9, 3)} SUI in the wallet for table gas.`);
        }
        if (houseStatus && (requestedStake < houseStatus.minBet || requestedStake > houseStatus.maxBet)) {
          throw new Error(`Choose a JASON stake between ${formatTokenAmount(houseStatus.minBet, 6)} and ${formatTokenAmount(houseStatus.maxBet, 6)}.`);
        }
        // JASON can be held in Sui's address-balance accumulator with no
        // Coin<JASON> object. tx.coin resolves either storage form and returns
        // the Coin<T> required by the published Blackjack entrypoint.
        wager = tx.coin({ balance: requestedStake, type: casinoConfig.jasonCoinType });
      }

      let tableArgs: TransactionArgument[];
      if (action === 'create') {
        tableArgs = [tx.object('0x6')];
      } else if (action === 'cancel') {
        tableArgs = [tx.object(tableId)];
      } else if (action === 'expire' || action === 'rematch') {
        tableArgs = [tx.object(tableId), tx.object('0x6')];
      } else if (action === 'transfer') {
        if (!newHost || !/^0x[0-9a-fA-F]{1,64}$/.test(newHost)) throw new Error('Enter a valid public Sui address for the new host.');
        tableArgs = [tx.object(tableId), tx.pure.address(newHost)];
      } else if (action === 'ready') {
        if (ready === undefined) throw new Error('Choose whether your seat is ready.');
        tableArgs = [tx.object(tableId), tx.pure.bool(ready)];
      } else if (action === 'timeout') {
        if (!transactionTable) throw new Error('The table state is stale. Refresh before timing out the turn.');
        tableArgs = [
          tx.object(tableId),
          tx.object(casinoConfig.jasonHouseId),
          tx.object(casinoConfig.revenueConfigId),
          tx.object('0x8'),
          tx.object('0x6'),
          tx.pure.u64(transactionTable.actionSeq),
        ];
      } else if (action === 'hit' || action === 'stand' || action === 'forfeit') {
        if (!jasonTable || seatIndex === undefined) throw new Error('The table state is stale. Refresh before acting.');
        tableArgs = [
          tx.object(tableId),
          tx.object(casinoConfig.jasonHouseId),
          tx.object(casinoConfig.revenueConfigId),
          tx.object('0x8'),
          tx.object('0x6'),
          tx.pure.u8(seatIndex),
          tx.pure.u64(jasonTable.actionSeq),
        ];
      } else if (action === 'join') {
        if (!wager) throw new Error('The JASON wager could not be built.');
        tableArgs = [tx.object(tableId), tx.object(casinoConfig.jasonHouseId), tx.object(casinoConfig.revenueConfigId), wager];
      } else if (action === 'start') {
        tableArgs = [tx.object(tableId), tx.object(casinoConfig.jasonHouseId), tx.object(casinoConfig.revenueConfigId), tx.object('0x8'), tx.object('0x6')];
      } else {
        tableArgs = [];
      }
      const functionName = action === 'create'
        ? 'create_jason_blackjack_table_v2'
        : action === 'join'
          ? 'join_jason_blackjack_table_v2'
          : action === 'ready'
            ? 'set_jason_blackjack_table_v2_ready'
          : action === 'start'
            ? 'start_jason_blackjack_table_v2'
            : action === 'hit'
              ? 'hit_jason_blackjack_table_v2'
              : action === 'stand'
                ? 'stand_jason_blackjack_table_v2'
                : action === 'forfeit'
                  ? 'forfeit_jason_blackjack_table_v2'
                  : action === 'timeout'
                    ? 'timeout_jason_blackjack_table_v2'
                    : action === 'expire'
                      ? 'cancel_expired_jason_blackjack_table_v2'
                         : action === 'rematch'
                        ? 'rematch_jason_blackjack_table_v2'
                          : action === 'transfer'
                            ? 'transfer_jason_blackjack_table_v2_host'
                        : 'cancel_jason_blackjack_table_v2';
      tx.moveCall({
        target: buildCasinoTarget(casinoConfig, 'casino', functionName),
        arguments: tableArgs,
      });
      // Resolve address-balance withdrawals and shared-object versions with
      // the same gRPC client before handing the PTB to the wallet. This keeps
      // wallet extensions from trying to infer Coin<T> or FundsWithdrawal
      // inputs themselves.
      const resolvedTransaction = Transaction.from(await tx.build({ client }));
      setSubmitPhase('wallet');
      const result = await dAppKit.signAndExecuteTransaction({
        transaction: await resolvedTransaction.toJSON(),
      });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'Sui rejected the shared Blackjack transaction.');
      }
      const digest = result.Transaction.digest;
      setSubmitPhase('confirming');
      setNotice(`Wallet approved. Confirming shared Blackjack transaction ${digest.slice(0, 10)}…`);
      const confirmationResult = await client.waitForTransaction({
        digest,
        include: { events: true },
        timeout: casinoTransactionTimeoutMs,
        pollSchedule: casinoTransactionPollScheduleMs,
      });
      if (!('Transaction' in confirmationResult) || !confirmationResult.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final status.`);
      }
      const events = confirmationResult.Transaction.events || [];
      if (action === 'create') {
        const createdEvent = events.find((event) => event.eventType.endsWith('::JasonBlackjackTableV2CreatedEvent'));
        const createdData = createdEvent ? eventJson(createdEvent) : null;
        const createdId = createdData?.table_id ? String(createdData.table_id) : '';
        if (!createdId.startsWith('0x')) throw new Error(`Transaction ${digest} did not return a shared table ID.`);
        setJasonTableId(createdId);
        await refreshJasonBlackjackTable(createdId);
         await refreshJasonBlackjackLobbies();
         setNotice(`Blackjack lobby created. Share table ID ${createdId} with the other wallets.`);
      } else {
        let settlementNotice: string | null = null;
         const expectedEvent = action === 'join'
            ? 'JasonBlackjackTableV2JoinedEvent'
            : action === 'ready'
              ? 'JasonBlackjackTableV2ReadyEvent'
              : action === 'start'
                ? 'JasonBlackjackTableV2StartedEvent'
                : ['hit', 'stand', 'forfeit', 'timeout'].includes(action)
                  ? 'JasonBlackjackTableV2ActionEvent'
                 : action === 'rematch'
                    ? 'JasonBlackjackTableV2RematchEvent'
                    : action === 'transfer'
                      ? 'JasonBlackjackTableV2HostTransferredEvent'
                    : 'JasonBlackjackTableV2CancelledEvent';
        if (!events.some((event) => event.eventType.endsWith(`::${expectedEvent}`))) {
          throw new Error(`Transaction ${digest} did not emit the expected ${expectedEvent} confirmation.`);
        }
         const settlementEvent = events.find((event) => {
           if (!event.eventType.endsWith('::JasonBlackjackTableV2SettledEvent')) return false;
           const data = eventJson(event);
            return typeof data?.player === 'string' && sameSuiAddress(data.player, account.address);
         });
         if (settlementEvent) {
           const settlementData = eventJson(settlementEvent);
           const playerTotal = eventNumber(settlementData?.player_total);
           const dealerTotal = eventNumber(settlementData?.dealer_total);
           const parsedStake = parseEventBigInt(settlementData?.stake);
           const parsedPayout = parseEventBigInt(settlementData?.payout);
           const parsedFee = parseEventBigInt(settlementData?.fee);
           const resultCode = eventNumber(settlementData?.result);
           if (
             !Number.isInteger(playerTotal)
             || !Number.isInteger(dealerTotal)
             || parsedStake === null
             || parsedPayout === null
             || parsedFee === null
             || ![0, 1, 2, 3, 4].includes(resultCode)
           ) {
             throw new Error(`Transaction ${digest} returned a malformed shared Blackjack settlement.`);
           }
            const payoutEvent = events.find((event) => {
              if (!event.eventType.endsWith('::RoundPayoutCreatedEvent')) return false;
              const data = eventJson(event);
              return typeof data?.player === 'string' && sameSuiAddress(data.player, account.address);
            });
            const payoutData = eventJson(payoutEvent);
            const payoutId = payoutData?.payout_id ? String(moveScalar(payoutData.payout_id)) : '';
            const payoutAmount = payoutData ? parseEventBigInt(payoutData.amount) : null;
            const payoutPlayer = payoutData?.player ? String(moveScalar(payoutData.player)) : '';
            if (parsedPayout > 0n) {
              if (
                !/^0x[0-9a-f]+$/i.test(payoutId)
                || payoutAmount !== parsedPayout
                || !sameSuiAddress(payoutPlayer, account.address)
              ) {
                throw new Error(`Transaction ${digest} reported a shared Blackjack win without a valid owned payout claim.`);
              }
              setPayoutClaim({ id: payoutId, asset: 'jason', amount: payoutAmount });
            } else {
              setPayoutClaim(null);
            }
           const won = resultCode === 1 || resultCode === 3;
           setLastSettlement({
             digest,
             game: 'blackjack',
             asset: 'jason',
            target: 0,
             stake: parsedStake,
             fee: parsedFee,
             outcome: playerTotal * 100 + dealerTotal,
             payout: parsedPayout,
             won,
           });
           setBlackjackPhase('settled');
       // Additive rooms show their verified game result in the stage first.
       // Opening the payout dialog automatically hides that gameplay context
       // behind a modal, which made a winning round look like a bare transfer.
        setWinCelebrationOpen(false);
           setWagerConfirmed(false);
           setCasinoSaveStatus('saving');
           const [leaderboardSynced, historySynced] = await Promise.all([
             refreshCasinoLeaderboard(),
             refreshCasinoRounds(),
           ]);
           setCasinoSaveStatus(leaderboardSynced && historySynced ? 'saved' : 'error');
          settlementNotice = `Shared Blackjack settled on-chain: player ${playerTotal}, dealer ${dealerTotal}. ${won ? `Payout claim ready: ${formatTokenAmount(parsedPayout, 6, 6)} ${displayTokenSymbol('JASON')}. Approve the separate claim when ready.` : resultCode === 2 ? 'Push: your stake was returned.' : 'No payout was created.'}`;
         }
        await refreshJasonBlackjackTable(tableId);
         await refreshJasonBlackjackLobbies();
        setSubmittedRounds((current) => [{ game: `Blackjack table ${action}`, digest }, ...current].slice(0, 4));
         setNotice(action === 'join'
           ? 'Seat joined on-chain. Mark ready when you are prepared.'
           : action === 'ready'
             ? `${ready ? 'Seat marked ready' : 'Seat marked not ready'} on-chain.`
             : action === 'start'
               ? 'The shared dealer dealt the round. Strict turn order is active.'
               : action === 'timeout'
                 ? 'Expired turn forfeited on-chain. The next seat is active.'
                 : action === 'expire'
                   ? 'Expired lobby refunded on-chain.'
                  : action === 'rematch'
                     ? 'Rematch lobby opened on-chain.'
                      : action === 'transfer'
                        ? 'Host authority transferred on-chain.'
                     : settlementNotice || `Shared Blackjack ${action} confirmed on-chain.`
                     );
        await Promise.all([refreshHouseStatus(), refreshBalance(account.address)]);
      }
    } catch (error) {
      const message = formatError(error);
      const occupiedSeats = jasonTable?.seats.filter((seat) => seat.occupied) || [];
      const singleReadySeat = action === 'start'
        && jasonTable?.phase === 0
        && occupiedSeats.length === 1
        && occupiedSeats.every((seat) => seat.ready);
      setNotice(singleReadySeat && message.includes('abort code: 11')
        ? 'The connected mainnet package still rejects a one-seat deal. The Move source is ready, but the published package must be upgraded before solo Blackjack can start.'
        : message);
      if (action !== 'create' && tableId) void refreshJasonBlackjackTable(tableId);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      setSubmitPhase('idle');
    }
  };

  const claimPayout = async () => {
    if (!payoutClaim || !account || !casinoConfig.network) {
      setNotice('There is no payout claim ready for this wallet.');
      return;
    }
    if (currentNetwork !== casinoConfig.network) {
      dAppKit.switchNetwork(casinoConfig.network);
      setNotice(`Your wallet is on ${currentNetwork}. Switch it to ${casinoConfig.network}, then claim again.`);
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitPhase('claiming');
    setWalletApprovalStep('payout');
    const claimAssetLabel = displayTokenSymbol(payoutClaim.asset === 'jason' ? 'JASON' : 'SUI');
    const claimDecimals = payoutClaim.asset === 'jason' ? 6 : 9;
    setNotice(`Preparing the separate ${formatTokenAmount(payoutClaim.amount, claimDecimals, 6)} ${claimAssetLabel} payout claim.`);
    try {
      const client = getWalletReadClient(casinoConfig.network);
      const tx = new Transaction();
      tx.setSender(account.address);
      tx.setGasBudget(casinoGasBudgetMist);
      tx.moveCall({
        target: buildCasinoTarget(
          casinoConfig,
          'casino',
          payoutClaim.asset === 'jason' ? 'claim_jason_payout' : 'claim_sui_payout',
        ),
        arguments: [tx.object(payoutClaim.id)],
      });
      const resolvedTx = Transaction.from(await tx.build({ client }));
      setSubmitPhase('wallet');
      const result = await dAppKit.signAndExecuteTransaction({
        transaction: await resolvedTx.toJSON(),
      });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'Sui rejected the payout claim.');
      }
      const digest = result.Transaction.digest;
      setSubmitPhase('confirming');
      setNotice(`Wallet approved. Confirming payout claim ${digest.slice(0, 10)}…`);
      const confirmation = await dAppKit.getClient(casinoConfig.network).waitForTransaction({
        digest,
        timeout: casinoTransactionTimeoutMs,
        pollSchedule: casinoTransactionPollScheduleMs,
      });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Payout claim ${digest} was submitted, but its final status could not be read.`);
      }
      const claimedAmount = payoutClaim.amount;
      setPayoutClaim(null);
      setSubmittedRounds((current) => [{ game: `${claimAssetLabel} payout claim`, digest }, ...current].slice(0, 4));
      setNotice(`Payout claimed on-chain. ${formatTokenAmount(claimedAmount, claimDecimals, 6)} ${claimAssetLabel} is now in the wallet.`);
      await refreshBalance(account.address);
    } catch (error) {
      setNotice(`${formatError(error)} The payout object remains in this wallet and can be claimed again.`);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      setSubmitPhase('idle');
      setWalletApprovalStep(null);
    }
  };

  useEffect(() => {
    const table = jasonTable;
    if (
      !account
      || !table
      || table.phase !== 0
      || isSubmitting
      || !sameSuiAddress(table.host, account.address)
    ) {
      return;
    }
    const occupiedSeats = table.seats.filter((seat) => seat.occupied);
    if (occupiedSeats.length < 2 || !occupiedSeats.every((seat) => seat.ready)) return;

    const autoStartKey = `${table.id}:${table.round.toString()}:${table.actionSeq.toString()}`;
    if (autoStartTableRef.current === autoStartKey) return;
    autoStartTableRef.current = autoStartKey;
    setNotice('All funded seats are ready. Opening the shared deal approval.');
    void submitJasonTableAction('start');
  }, [account?.address, isSubmitting, jasonTable]);

  const submitRound = async () => {
    if (activeGame === 'bingo') {
      setNotice('Paid Bingo uses fixed JASON card purchases and independent keeper settlement; the generic one-number wager path is disabled.');
      return;
    }
    if (pendingCasinoCommitments.length > 0 || pendingCommitmentLoading || pendingCommitmentError) {
      setNotice('Finish or check this wallet’s pending casino commitment before starting another wager.');
      return;
    }
    if (casinoWalletPreviewPlayPaused) {
      setNotice('Casino play is paused while wallet-preview result exposure is fixed. No transaction was created.');
      return;
    }
    if (activeGame === 'poker') {
      setNotice('Poker is a presentation room for now. Wallet actions stay locked until its published settlement contract is verified.');
      return;
    }
    if (newGameIds.includes(activeGame) && !housePackGameIds.includes(activeGame) && !casinoConfig.newGamesEnabled) {
      setNotice('These rooms are coded for the additive Move upgrade, but the upgraded package is not enabled in this browser yet. Publish and verify the new package, then set VITE_JASON_CASINO_NEW_GAMES_ENABLED=true.');
      return;
    }
    if (housePackGameIds.includes(activeGame) && !casinoConfig.houseGamesEnabled) {
      setNotice('This source-only House game is locked. Publish and verify the package, then set VITE_JASON_HOUSE_GAMES_VERIFIED_PACKAGE_ID to the exact reviewed package ID and enable VITE_JASON_HOUSE_GAMES_ENABLED=true.');
      return;
    }
    if (activeGame === 'blackjack' && assetIsJason && jasonTableV2Enabled) {
      setNotice('Use the shared Blackjack table above to create or join a hand.');
      return;
    }
    if (activeGame === 'blackjack' && blackjackPendingDigest) {
      setNotice(`Blackjack deal ${blackjackPendingDigest.slice(0, 10)}… still needs verification. Do not open another hand until it is reconciled.`);
      return;
    }
    if (activeGame === 'blackjack' && blackjackSession) {
      setNotice('This Blackjack hand is already open. Use Hit, Stand, or Forfeit on the table.');
      return;
    }
    if (!account) {
      setWalletPickerOpen(true);
      setNotice(`Connect a Sui wallet before placing an on-chain ${assetLabel} round.`);
      return;
    }
    if (!activeHouseEnabled) {
      setNotice(assetIsJason
        ? 'JASON play is not configured. Set the upgraded JasonHouse object ID in VITE_JASON_CASINO_JASON_HOUSE_ID.'
        : casinoConfig.error || 'Casino configuration is incomplete. Play is disabled.');
      return;
    }
    const network = casinoConfig.network;
    if (!network) {
      setNotice('Casino network configuration is missing. Play is disabled.');
      return;
    }
    if (houseError || !houseStatus) {
      setNotice(houseError || 'Live House settings are not available. Play is disabled.');
      return;
    }
    if (isHouseGameId(activeGame)) {
      const target = gameTarget(activeGame, diceLine, plinkoRisk, arcadeChoiceValue(activeGame, arcadeChoice));
      if (!isHouseGamePayoutCapSufficient(activeGame, target, houseStatus.maxPayoutBps)) {
        setNotice(`The ${activeOption.label} schedule requires a House payout cap of at least ${requiredHouseGamePayoutBps(activeGame, target)} bps. No transaction was created.`);
        return;
      }
    }
     if (activeHousePaused) {
      setNotice('The House is paused. Betting is disabled until it is unpaused on-chain.');
      return;
    }
    if (currentNetwork !== casinoConfig.network) {
      dAppKit.switchNetwork(network);
      setNotice(`Your wallet is on ${currentNetwork}. Switch it to ${network}, then submit again.`);
      return;
    }
    if (tokenStake === null || tokenStake < houseStatus.minBet || tokenStake > houseStatus.maxBet) {
      setNotice(`Enter a wager between ${formatTokenAmount(houseStatus.minBet, assetDecimals)} and ${formatTokenAmount(houseStatus.maxBet, assetDecimals)} ${assetLabel}.`);
      return;
    }
    if (currentWagerReserve === null || currentWagerReserve > houseStatus.vaultMist) {
      setNotice('This wager exceeds the House liquidity reserve. Choose a smaller wager or wait for the vault to be funded.');
      return;
    }
    if (!assetIsJason && balance !== null && tokenStake > balance) {
      setNotice(`The connected wallet does not have enough ${assetLabel} for this stake plus gas.`);
      return;
    }
    if (suiBalance === null) {
      setNotice('The connected wallet SUI balance could not be checked. Refresh the wallet balance before playing.');
      return;
    }
    if (suiBalance < casinoGasBudgetMist) {
      setNotice(`Keep at least ${formatTokenAmount(casinoGasBudgetMist, 9, 3)} SUI in the wallet for casino gas before starting another round.`);
      return;
    }
    if (!assetIsJason && tokenStake + casinoGasBudgetMist > suiBalance) {
      setNotice(`This SUI wager leaves less than ${formatTokenAmount(casinoGasBudgetMist, 9, 3)} SUI for gas. Choose a smaller stake.`);
      return;
    }
    if (!wagerConfirmed) {
      setNotice(`Confirm that this is a real ${assetLabel} wager before opening the wallet signing request.`);
      return;
    }

    // Keep one immutable amount for the complete signing flow. This prevents
    // any later balance refresh or render from changing the value we verify,
    // split, submit, and compare against the on-chain PlayEvent.
    const requestedStake = tokenStake;
    if (requestedStake === null) {
      setNotice(`Enter a valid ${assetLabel} wager before signing.`);
      return;
    }

    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitPhase('preparing');
    setWalletApprovalStep('round');
    if (activeGame === 'jackpot') startSlotSpin();
    if (activeGame === 'dice') setDiceOutcome(null);
    if (activeGame === 'blackjack') {
      setBlackjackPhase('opening');
      setBlackjackSession(null);
      setBlackjackOutcome(null);
    }
    if (activeGame === 'plinko') {
      setPlinkoOutcome(null);
      setPlinkoFlightTarget(null);
      setPlinkoDropState('ready');
    }
    setLastSettlement(null);
    setArcadeReveal(null);
    setWinCelebrationOpen(false);
    setNotice(`Preparing wallet approval for exactly ${formatTokenAmount(requestedStake, assetDecimals, 6)} ${assetLabel}.`);
    let pendingOpenDigest: string | null = null;
    let pendingOpenSessionId: string | null = null;
    let pendingCasinoIntent: StoredCasinoCommitmentIntent | null = null;
    try {
      const client = getWalletReadClient(network);
      const freshBalances = await readWalletBalances(client, account.address, activeCoinType);
      if (!assetIsJason && freshBalances.asset < requestedStake) {
        throw new Error(`The connected wallet has ${formatTokenAmount(freshBalances.asset, assetDecimals, 6)} ${assetLabel}, below the exact ${formatTokenAmount(requestedStake, assetDecimals, 6)} ${assetLabel} stake.`);
      }
      if (freshBalances.sui < casinoGasBudgetMist) {
        throw new Error(`Keep at least ${formatTokenAmount(casinoGasBudgetMist, 9, 3)} SUI in the wallet for casino gas before starting another round.`);
      }
      if (!assetIsJason && requestedStake + casinoGasBudgetMist > freshBalances.sui) {
        throw new Error(`This SUI wager leaves less than ${formatTokenAmount(casinoGasBudgetMist, 9, 3)} SUI for gas. Choose a smaller stake.`);
      }
      if (activeGame === 'blackjack') {
        const openTx = new Transaction();
        openTx.setGasBudget(casinoGasBudgetMist);
        openTx.setSender(account.address);
        let wager;
        if (!assetIsJason) {
          [wager] = openTx.splitCoins(openTx.gas, [requestedStake]);
        } else {
          wager = openTx.coin({ balance: requestedStake, type: casinoConfig.jasonCoinType });
        }
        openTx.moveCall({
          target: buildCasinoTarget(
            casinoConfig,
            'casino',
            assetIsJason ? 'open_jason_blackjack' : 'open_blackjack',
          ),
          arguments: [
            openTx.object(activeHouseId),
            openTx.object(casinoConfig.revenueConfigId),
            openTx.object('0x8'),
            wager,
          ],
        });
        const resolvedOpenTx = Transaction.from(await openTx.build({ client }));
        setSubmitPhase('wallet');
        setNotice(`Approve opening a ${formatTokenAmount(requestedStake, assetDecimals, 6)} ${assetLabel} Blackjack hand. Hit and Stand are available after the deal confirms.`);
        const openResult = await dAppKit.signAndExecuteTransaction({
          transaction: await resolvedOpenTx.toJSON(),
        });
        if ('FailedTransaction' in openResult) {
          throw new Error(openResult.FailedTransaction?.status.error?.message || 'Sui rejected the Blackjack hand.');
        }
        const digest = openResult.Transaction.digest;
        pendingOpenDigest = digest;
        setBlackjackPendingDigest(digest);
        setSubmitPhase('confirming');
        setNotice(`Wallet approved. Confirming the Blackjack deal ${digest.slice(0, 10)}…`);
        const confirmation = await dAppKit.getClient(network).waitForTransaction({
          digest,
          include: { events: true },
          timeout: casinoTransactionTimeoutMs,
          pollSchedule: casinoTransactionPollScheduleMs,
        });
        if (!('Transaction' in confirmation) || !confirmation.Transaction) {
          throw new Error(`Blackjack transaction ${digest} did not return a confirmed payload.`);
        }
        const openedEvent = confirmation.Transaction.events?.find((event) => event.eventType.endsWith('::BlackjackOpenedEvent'));
        const openedData = eventJson(openedEvent);
        const sessionId = openedData?.session_id ? String(moveScalar(openedData.session_id)) : '';
        const openedPlayer = openedData?.player ? String(moveScalar(openedData.player)) : '';
        const openedStake = openedData ? parseEventBigInt(openedData.stake) : null;
        const openedPlayerTotal = openedData ? eventNumber(openedData.player_total) : NaN;
        const dealerUpCard = openedData ? eventNumber(openedData.dealer_up_card) : NaN;
        if (
          !/^0x[0-9a-f]{1,64}$/i.test(sessionId)
          || !sameSuiAddress(openedPlayer, account.address)
          || openedStake !== requestedStake
          || !blackjackTotalIsValid(openedPlayerTotal)
          || !Number.isInteger(dealerUpCard)
          || dealerUpCard < 1
          || dealerUpCard > 13
        ) {
          throw new Error(`Blackjack transaction ${digest} did not emit a valid hand for this wallet and stake.`);
        }
        pendingOpenSessionId = sessionId;
        setBlackjackSessionRecoveryId(sessionId);
        const session = await waitForBlackjackSession(dAppKit.getClient(network), sessionId);
        if (
          session.wager !== requestedStake
          || session.status !== 0
          || session.playerCards.length !== 2
          || session.dealerCards.length !== 2
          || session.playerTotal !== openedPlayerTotal
          || session.dealerCards[0] !== dealerUpCard
        ) {
          throw new Error(`Blackjack transaction ${digest} returned a session that did not match the confirmed deal.`);
        }
        setBlackjackSession(session);
        setBlackjackPhase('active');
        setBlackjackOutcome(null);
        setPayoutClaim(null);
        setWagerConfirmed(false);
        setBlackjackPendingDigest(null);
        setBlackjackSessionRecoveryId(null);
        pendingOpenDigest = null;
        pendingOpenSessionId = null;
        setNotice(`Blackjack hand confirmed. You have ${session.playerTotal}; choose Hit or Stand on the table.`);
        await Promise.all([refreshHouseStatus(), refreshBalance(account.address)]).catch((error) => {
          console.warn('The confirmed Blackjack hand opened, but a post-deal status refresh failed.', error);
        });
        return;
      }
      const oneTransactionPlay = casinoConfig.claimablePlayEnabled;
      const roundTx = new Transaction();
      roundTx.setGasBudget(casinoGasBudgetMist);
      roundTx.setSender(account.address);
      let wager;
      if (!assetIsJason) {
        [wager] = roundTx.splitCoins(roundTx.gas, [requestedStake]);
      } else {
        wager = roundTx.coin({ balance: requestedStake, type: casinoConfig.jasonCoinType });
      }
      const target = gameTarget(activeGame, diceLine, plinkoRisk, arcadeChoiceValue(activeGame, arcadeChoice));
      roundTx.moveCall({
        target: buildCasinoTarget(
          casinoConfig,
          'casino',
          oneTransactionPlay
            ? (assetIsJason ? 'play_jason_round_claimable' : 'play_sui_round_claimable')
            : (assetIsJason ? 'commit_jason_round' : 'commit_sui_round'),
        ),
        arguments: oneTransactionPlay
          ? [
            roundTx.object(activeHouseId),
            roundTx.object(casinoConfig.revenueConfigId),
            roundTx.pure.u8(gameCode(activeGame)),
            roundTx.pure.u8(target),
            roundTx.pure.bool(activeGame === 'dice' ? diceAbove : false),
            wager,
            roundTx.object('0x8'),
          ]
          : [
            roundTx.object(activeHouseId),
            roundTx.object(casinoConfig.revenueConfigId),
            roundTx.pure.u8(gameCode(activeGame)),
            roundTx.pure.u8(target),
            roundTx.pure.bool(activeGame === 'dice' ? diceAbove : false),
            wager,
            roundTx.object('0x6'),
          ],
      });
      // Resolve Coin<T>, gas, and shared-object versions before wallet
      // approval. This keeps wallet extensions from reconstructing the
      // address-balance withdrawal or generic PTB inputs themselves.
      const resolvedRoundTx = Transaction.from(await roundTx.build({ client }));
      if (!oneTransactionPlay) {
        pendingCasinoIntent = {
          owner: account.address,
          network,
          packageId: casinoConfig.packageId,
          asset,
          game: activeGame,
          stake: requestedStake.toString(),
          target,
          above: activeGame === 'dice' ? diceAbove : false,
          commitmentId: null,
          commitDigest: null,
          revealDigest: null,
          deadlineMs: null,
          createdAt: Date.now(),
        };
        const storageKey = casinoCommitmentStorageKey(network, casinoConfig.packageId, account.address);
        saveStoredCasinoCommitment(storageKey, pendingCasinoIntent);
        setPendingCommitmentIntent(pendingCasinoIntent);
        setPendingCasinoCommitments([{
          id: null,
          asset,
          game: activeGame,
          stake: requestedStake,
          target,
          above: pendingCasinoIntent.above,
          deadlineMs: null,
        }]);
      }
      setSubmitPhase('wallet');
      const firstResult = await dAppKit.signAndExecuteTransaction({
        transaction: await resolvedRoundTx.toJSON(),
      });
      if ('FailedTransaction' in firstResult) {
        const failed = firstResult.FailedTransaction;
        throw new Error(failed?.status.error?.message || 'Sui rejected the transaction.');
      }
      let digest = firstResult.Transaction.digest;
      if (pendingCasinoIntent) {
        pendingCasinoIntent = { ...pendingCasinoIntent, commitDigest: digest };
        saveStoredCasinoCommitment(
          casinoCommitmentStorageKey(network, casinoConfig.packageId, account.address),
          pendingCasinoIntent,
        );
        setPendingCommitmentIntent(pendingCasinoIntent);
      }
      setSubmitPhase('confirming');
      setNotice(`Wallet approved. ${oneTransactionPlay ? 'Confirming round settlement' : 'Confirming stake lock'} ${digest.slice(0, 10)}…`);
      const firstConfirmation = await dAppKit.getClient(network).waitForTransaction({
        digest,
        include: { events: true },
        timeout: casinoTransactionTimeoutMs,
        pollSchedule: casinoTransactionPollScheduleMs,
      });
      if (!('Transaction' in firstConfirmation) || !firstConfirmation.Transaction) {
        throw new Error(`Transaction ${digest} was submitted, but its final status could not be read.`);
      }
      let transaction = firstConfirmation.Transaction;
      if (!oneTransactionPlay) {
        const committedEvent = transaction.events?.find((event) => event.eventType.endsWith('::RoundCommittedEvent'));
        const committedData = eventJson(committedEvent);
        const commitmentId = committedData ? String(moveScalar(committedData.commitment_id) || '') : '';
        if (!/^0x[0-9a-f]+$/i.test(commitmentId)) {
          throw new Error(`Commit transaction ${digest} confirmed without a valid RoundCommitment object. Do not submit another wager until it is reviewed.`);
        }
        const committedDeadline = committedData ? parseEventBigInt(committedData.reveal_deadline_ms) : null;
        if (pendingCasinoIntent) {
          pendingCasinoIntent = {
            ...pendingCasinoIntent,
            commitmentId,
            deadlineMs: committedDeadline?.toString() ?? null,
          };
          saveStoredCasinoCommitment(
            casinoCommitmentStorageKey(network, casinoConfig.packageId, account.address),
            pendingCasinoIntent,
          );
          setPendingCommitmentIntent(pendingCasinoIntent);
          setPendingCasinoCommitments((current) => [
            {
              id: commitmentId,
              asset,
              game: activeGame,
              stake: requestedStake,
              target,
              above: pendingCasinoIntent!.above,
              deadlineMs: committedDeadline,
              digest,
            },
            ...current.filter((item) => !item.id || !sameSuiAddress(item.id, commitmentId)),
          ]);
        }
        setWalletApprovalStep('reveal');
        setNotice(`Stake locked in commitment ${commitmentId.slice(0, 10)}… Sign the separate reveal transaction to settle it.`);
        setSubmitPhase('revealing');
        const revealTx = new Transaction();
        revealTx.setGasBudget(casinoGasBudgetMist);
        revealTx.setSender(account.address);
        revealTx.moveCall({
          target: buildCasinoTarget(
            casinoConfig,
            'casino',
            assetIsJason ? 'reveal_jason_round_safe' : 'reveal_sui_round_safe',
          ),
          arguments: [
            revealTx.object(commitmentId),
            revealTx.object(activeHouseId),
            revealTx.object(casinoConfig.revenueConfigId),
            revealTx.object('0x8'),
            revealTx.object('0x6'),
          ],
        });
        const resolvedRevealTx = Transaction.from(await revealTx.build({ client }));
        setSubmitPhase('wallet');
        const revealResult = await dAppKit.signAndExecuteTransaction({
          transaction: await resolvedRevealTx.toJSON(),
        });
        if ('FailedTransaction' in revealResult) {
          const failed = revealResult.FailedTransaction;
          throw new Error(failed?.status.error?.message || `Reveal rejected. Commitment ${commitmentId} remains locked until its expiry window.`);
        }
        digest = revealResult.Transaction.digest;
        if (pendingCasinoIntent) {
          pendingCasinoIntent = { ...pendingCasinoIntent, revealDigest: digest };
          saveStoredCasinoCommitment(
            casinoCommitmentStorageKey(network, casinoConfig.packageId, account.address),
            pendingCasinoIntent,
          );
          setPendingCommitmentIntent(pendingCasinoIntent);
        }
        setSubmitPhase('confirming');
        setNotice(`Wallet approved. Confirming reveal ${digest.slice(0, 10)}…`);
        const revealConfirmation = await dAppKit.getClient(network).waitForTransaction({
          digest,
          include: { events: true },
          timeout: casinoTransactionTimeoutMs,
          pollSchedule: casinoTransactionPollScheduleMs,
        });
        if (!('Transaction' in revealConfirmation) || !revealConfirmation.Transaction) {
          throw new Error(`Transaction ${digest} was submitted, but its final status could not be read.`);
        }
        transaction = revealConfirmation.Transaction;
      }
      if (activeGame === 'wheel') {
        setWheelSpinning(true);
        setWheelRotation((current) => current + 2160 + Math.floor(Math.random() * 360));
        setNotice(`Wallet approved. Roulette is spinning while the on-chain result settles.`);
      }
      let confirmedOutcome: number | null = null;
      const playEvent = transaction?.events?.find((event) => event.eventType.endsWith('::PlayEvent'));
      const playData = eventJson(playEvent);
      const eventPlayer = playData?.player ? String(moveScalar(playData.player)) : '';
      const eventGame = playData ? eventNumber(playData.game) : NaN;
      const parsedOutcome = playData ? eventNumber(playData.outcome) : NaN;
      const parsedStake = playData ? parseEventBigInt(playData.stake) : null;
      const parsedPayout = playData ? parseEventBigInt(playData.payout) : null;
      const chainRound = playData ? parseEventBigInt(playData.round) : null;
      const rawWon = playData ? moveScalar(playData.won) : undefined;
      const hasWonFlag = rawWon === true || rawWon === false || rawWon === 'true' || rawWon === 'false';
      const won = eventBoolean(rawWon);
      const plinkoResult = Number.isInteger(parsedOutcome) ? decodePlinkoOutcome(parsedOutcome) : null;
       const outcomeInRange = activeGame === 'jackpot'
         ? parsedOutcome >= 0 && parsedOutcome <= 999
         : activeGame === 'wheel'
           ? parsedOutcome >= 0 && parsedOutcome <= 11
           : activeGame === 'dice'
             ? parsedOutcome >= 1 && parsedOutcome <= 100
              : activeGame === 'plinko'
                ? plinkoResult !== null
                  && plinkoResult.risk === plinkoRiskTargets[plinkoRisk]
                  && plinkoResult.bin >= 0 && plinkoResult.bin <= 8
                 : newGameIds.includes(activeGame)
                  && (() => {
                    const [minimum, maximum] = arcadeOutcomeBounds(activeGame);
                     return parsedOutcome >= minimum
                       && parsedOutcome <= maximum
                       && (!isHouseGameId(activeGame) || isValidHouseGameOutcome(activeGame, parsedOutcome));
                  })();
      // The confirmed payout is the source of truth. The wheel artwork is
      // presentation only and must not be allowed to override a settled
      // PlayEvent when the live package's slot table changes.
      const wheelOutcomeIsWinningSlot = activeGame !== 'wheel'
        || (parsedPayout !== null && parsedPayout > 0n);
      const arcadeWinMatches = newGameIds.includes(activeGame) && Number.isInteger(parsedOutcome)
        ? expectedArcadeWin(activeGame, target, parsedOutcome)
        : null;
      const expectedHouseGamePayout = isHouseGameId(activeGame) && Number.isInteger(parsedOutcome)
        ? expectedHouseGamePayoutBps(activeGame, target, parsedOutcome)
        : null;
      const expectedHouseGamePayoutAmount = expectedHouseGamePayout === null
        ? null
        : requestedStake * BigInt(expectedHouseGamePayout) / 100n;
      const houseGamePayoutMatches = !isHouseGameId(activeGame)
        || (expectedHouseGamePayoutAmount !== null && parsedPayout === expectedHouseGamePayoutAmount);
      const houseGameRevenueMatches = !isHouseGameId(activeGame)
        || houseGameRevenueEventMatches(transaction?.events, {
          player: account.address,
          recipient: revenueRecipient,
          game: gameCode(activeGame),
          stake: requestedStake,
          round: chainRound,
        });
        const settlementFlagsMatch = parsedPayout !== null
          && won === (parsedPayout > 0n)
          && (arcadeWinMatches === null || won === arcadeWinMatches)
          && houseGamePayoutMatches
          && houseGameRevenueMatches;
       if (
       !sameSuiAddress(eventPlayer, account.address)
       ||
        eventGame !== gameCode(activeGame)
        || !Number.isInteger(parsedOutcome)
        || !outcomeInRange
        || parsedStake === null
        || parsedStake !== requestedStake
        || parsedPayout === null
         || !hasWonFlag
         || !settlementFlagsMatch
        || (activeGame === 'wheel' && won !== wheelOutcomeIsWinningSlot)
      ) {
        if (activeGame === 'wheel' && Number.isInteger(parsedOutcome) && outcomeInRange && parsedPayout !== null && parsedPayout > 0n && !wheelOutcomeIsWinningSlot) {
          throw new Error(`Transaction ${digest} is confirmed, but the live package reported a payout for roulette House slot ${parsedOutcome}. The UI refused to count this as a win; do not play another round until the published package and House configuration are reviewed.`);
        }
        throw new Error(`Transaction ${digest} confirmed, but the ${activeOption.label} settlement event was missing or malformed. Verify the digest before playing again.`);
      }
      const payoutEvent = transaction?.events?.find((event) => event.eventType.endsWith('::RoundPayoutCreatedEvent'));
      const payoutData = eventJson(payoutEvent);
      const payoutId = payoutData?.payout_id ? String(moveScalar(payoutData.payout_id)) : '';
      const payoutAmount = payoutData ? parseEventBigInt(payoutData.amount) : null;
      const payoutPlayer = payoutData?.player ? String(payoutData.player) : '';
      if (parsedPayout > 0n) {
        if (!/^0x[0-9a-f]+$/i.test(payoutId) || payoutAmount !== parsedPayout || !sameSuiAddress(payoutPlayer, account.address)) {
          throw new Error(`Transaction ${digest} reported a winning payout without a valid owned RoundPayout claim object. Do not play another round until this digest is reviewed.`);
        }
        setPayoutClaim({ id: payoutId, asset, amount: payoutAmount });
      } else {
        if (payoutEvent) {
          throw new Error(`Transaction ${digest} created a payout object for a zero-payout result. Do not play another round until this digest is reviewed.`);
        }
        setPayoutClaim(null);
      }
      if (pendingCasinoIntent) {
        const settledCommitmentId = pendingCasinoIntent.commitmentId;
        window.localStorage.removeItem(casinoCommitmentStorageKey(network, casinoConfig.packageId, account.address));
        setPendingCommitmentIntent(null);
        setPendingCasinoCommitments((current) => current.filter((item) =>
          !settledCommitmentId || !sameSuiAddress(item.id || undefined, settledCommitmentId),
        ));
        pendingCasinoIntent = null;
      }
      confirmedOutcome = parsedOutcome;
      if (activeGame === 'jackpot') {
        const confirmedSlotSymbols = confirmedOutcome === null ? null : String(confirmedOutcome).padStart(3, '0').slice(-3).split('');
        stopSlotSpin(confirmedSlotSymbols || ['?', '?', '?']);
      }
      if (activeGame === 'wheel') {
        setNotice(`Round confirmed. Roulette is settling the on-chain result...`);
        if (confirmedOutcome !== null) {
          setWheelRotation((current) => {
            const currentDegrees = ((current % 360) + 360) % 360;
            const targetDegrees = (360 - ((confirmedOutcome * wheelArtworkSegmentDegrees + currentDegrees) % 360)) % 360;
            return current + 1440 + targetDegrees;
          });
        }
        // Keep the live spin class on the wheel while the verified target
        // travels through the final easing pass. The result modal is held
        // back until the pointer has visibly stopped on the winning slot.
        await new Promise((resolve) => window.setTimeout(resolve, wheelSpinDurationMs));
        setWheelSpinning(false);
        await new Promise((resolve) => window.setTimeout(resolve, wheelSettleDurationMs));
      }
        if (activeGame === 'dice') {
          // Paint the verified roll before showing the payout celebration. Without
          // this handoff, both state updates can batch into one render and the
          // reward modal hides the dice result on slower wallets/browsers.
          setDiceOutcome(confirmedOutcome);
          setNotice(`Dice result confirmed: ${confirmedOutcome} / 100. Reviewing the round before showing the reward.`);
          await new Promise<void>((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(() => resolve());
            });
          });
          await new Promise((resolve) => window.setTimeout(resolve, diceResultRevealDurationMs));
        }
       if (activeGame === 'plinko' && plinkoResult) {
          // Keep the verified bin as an animation target without exposing the
          // prize until the ball has visibly reached the bottom of the board.
          setPlinkoFlightTarget(plinkoResult.bin);
         setPlinkoDropState('dropping');
         setPlinkoOutcome(null);
         await new Promise((resolve) => window.setTimeout(resolve, 1_650));
         setPlinkoOutcome(plinkoResult.bin);
         setPlinkoDropState('settled');
          await new Promise<void>((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(() => resolve());
            });
          });
          await new Promise((resolve) => window.setTimeout(resolve, 650));
       }
      // The Move contract marks every non-zero Plinko return as `won`, but a
      // sub-1x result still loses money relative to the stake. Keep the raw
      // event validation above, while making the UI and ledger use profit
      // semantics so a 0.75x return is not presented as a win.
       const displayWon = activeGame === 'plinko'
        ? parsedPayout > requestedStake
        : won;
      const revenueFee = parsedStake * 250n / 10_000n;
       if (newGameIds.includes(activeGame)) {
         setArcadeReveal({
           game: activeGame,
            target,
           outcome: parsedOutcome,
           stake: parsedStake,
           payout: parsedPayout,
           won: displayWon,
           phase: 'revealing',
         });
         setNotice(`Result confirmed on-chain. Revealing the ${activeOption.label} outcome before showing the payout summary.`);
         await new Promise<void>((resolve) => {
           window.requestAnimationFrame(() => {
             window.requestAnimationFrame(() => resolve());
           });
         });
         await new Promise((resolve) => window.setTimeout(resolve, arcadeResultRevealDurationMs));
         setArcadeReveal((current) => current ? { ...current, phase: 'revealed' } : current);
         await new Promise((resolve) => window.setTimeout(resolve, arcadeResultHoldDurationMs));
       }
       setArcadeReveal(null);
      setLastSettlement({
        digest,
        game: activeGame,
        asset,
         target,
        stake: parsedStake,
        fee: revenueFee,
        outcome: parsedOutcome,
        payout: parsedPayout,
        won: displayWon,
      });
       // Keep the verified game result in view before the payout breakdown.
        setWinCelebrationOpen(false);
      setSubmittedRounds((current) => [{ game: activeOption.label, digest }, ...current].slice(0, 4));
      let chainIndexNotice = '';
      setCasinoSaveStatus('saving');
      const [leaderboardSynced, historySynced] = await Promise.all([
        refreshCasinoLeaderboard(),
        refreshCasinoRounds(),
      ]);
      setCasinoSaveStatus(leaderboardSynced && historySynced ? 'saved' : 'error');
      if (!leaderboardSynced || !historySynced) {
        chainIndexNotice = ' The on-chain settlement is confirmed; the read-only index may need a moment to catch up.';
      }
      const grossPayoutLabel = formatTokenAmount(parsedPayout, assetIsJason ? 6 : 9, 6);
      const netChangeLabel = formatSignedTokenAmount(parsedPayout - requestedStake, assetIsJason ? 6 : 9, 6);
       const wheelResultLabel = activeGame === 'wheel' && wheelSegments[parsedOutcome]
         ? `Roulette landed on slot ${parsedOutcome} / ${wheelSegments[parsedOutcome].label} ${wheelSegments[parsedOutcome].multiplier}`
         : '';
       const lossLabel = activeGame === 'jackpot'
        ? `Jackpot result ${String(parsedOutcome).padStart(3, '0')} did not match a winning combination, so no payout was sent.`
        : activeGame === 'wheel'
           ? `${wheelResultLabel}; this was a House segment, so no payout was sent.`
           : activeGame === 'dice'
             ? `Dice rolled ${parsedOutcome}, which did not meet the selected line, so no payout was sent.`
              : newGameIds.includes(activeGame)
                ? `${arcadeOutcomeLabel(activeGame, parsedOutcome, target)}. Gross return: ${grossPayoutLabel} ${assetLabel}; wallet net change: ${netChangeLabel} ${assetLabel}.`
                : `Plinko landed in bin ${plinkoResult?.bin} on the ${plinkoRiskLabels[plinkoRisk].toLowerCase()} lane. Gross return: ${grossPayoutLabel} ${assetLabel}; wallet net change: ${netChangeLabel} ${assetLabel}.`;
         const gameResultLabel = newGameIds.includes(activeGame)
           ? `${arcadeOutcomeLabel(activeGame, parsedOutcome, target)}. `
           : activeGame === 'plinko'
             ? `Plinko landed in bin ${plinkoResult?.bin} on the ${plinkoRiskLabels[plinkoRisk].toLowerCase()} lane. `
             : '';
      const claimNotice = parsedPayout > 0n
        ? ` The result was verified first; review the separate ${assetLabel} payout claim before signing it.`
        : '';
      const plinkoNotice = `Round confirmed on ${casinoConfig.network}. ${gameResultLabel}House gross return recorded: ${grossPayoutLabel} ${assetLabel}.${claimNotice} Wallet net change after the ${formatTokenAmount(requestedStake, assetIsJason ? 6 : 9, 6)} ${assetLabel} stake: ${netChangeLabel} ${assetLabel}. The separate ${formatTokenAmount(revenueFee, assetIsJason ? 6 : 9, 6)} ${assetLabel} transfer is the fixed 2.5% revenue fee.`;
      setNotice(`${activeGame === 'plinko' ? plinkoNotice : `Round confirmed on ${casinoConfig.network}. ${won ? `${gameResultLabel}${activeGame === 'wheel' ? `${wheelResultLabel}. ` : ''}House gross return recorded: ${grossPayoutLabel} ${assetLabel}.${claimNotice} ${parsedPayout > 0n ? '' : `Wallet net change after the ${formatTokenAmount(requestedStake, assetIsJason ? 6 : 9, 6)} ${assetLabel} stake: ${formatSignedTokenAmount(parsedPayout - requestedStake, assetIsJason ? 6 : 9, 6)} ${assetLabel}. `}The separate ${formatTokenAmount(revenueFee, assetIsJason ? 6 : 9, 6)} ${assetLabel} transfer is the fixed 2.5% revenue fee.` : lossLabel}`}${chainIndexNotice}`);
      setWagerConfirmed(false);
      await Promise.all([refreshHouseStatus(), refreshBalance(account.address)]);
    } catch (error) {
      if (activeGame === 'jackpot') stopSlotSpin(['?', '?', '?']);
      if (activeGame === 'wheel') setWheelSpinning(false);
      if (activeGame === 'plinko') {
        setPlinkoDropState('ready');
        setPlinkoOutcome(null);
        setPlinkoFlightTarget(null);
      }
      setArcadeReveal(null);
      if (pendingCasinoIntent && !pendingCasinoIntent.commitDigest && !pendingCasinoIntent.commitmentId) {
        window.localStorage.removeItem(casinoCommitmentStorageKey(network, casinoConfig.packageId, account.address));
        setPendingCommitmentIntent(null);
        setPendingCasinoCommitments((current) => current.filter((item) => item.id !== null));
      }
      if (activeGame === 'blackjack' && pendingOpenDigest) {
        setBlackjackPhase('opening');
        setBlackjackSessionRecoveryId(pendingOpenSessionId);
        setNotice(
          `Blackjack deal ${pendingOpenDigest.slice(0, 10)}… may already be confirmed. ${
            pendingOpenSessionId
              ? 'Use Reload confirmed hand to recover its session.'
              : 'Its session event could not be verified.'
          } Do not open another hand until this transaction is reconciled.`,
        );
      } else {
        if (activeGame === 'blackjack') {
          setBlackjackPhase('ready');
          setBlackjackOutcome(null);
        }
        setNotice(formatError(error));
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      setSubmitPhase('idle');
      setWalletApprovalStep(null);
    }
  };

  const openJasonLobbyControls = () => {
    const lobby = document.getElementById('jason-blackjack-lobby');
    if (!lobby) return;
    lobby.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      const input = lobby.querySelector<HTMLInputElement>('input[aria-label="Shared Blackjack table object ID"]');
      input?.focus();
    }, 350);
  };

  const renderBlackjackTable = () => assetIsJason && jasonTableV2Enabled
    ? <JasonBlackjackTableStage
      table={jasonTable}
      tableId={jasonTableId}
      accountAddress={account?.address}
      stake={stake}
      stakePresets={stakePresets}
      assetDecimals={assetDecimals}
      assetLabel={assetLabel}
      isSubmitting={isSubmitting}
      onTableIdChange={setJasonTableId}
      onStakeChange={(value) => { setStake(value); setWagerConfirmed(false); }}
      onCreateTable={() => void submitJasonTableAction('create')}
      onRefresh={() => void refreshJasonBlackjackTable()}
      onJoin={() => void submitJasonTableAction('join')}
      onReady={(ready) => void submitJasonTableAction('ready', undefined, ready)}
      onStart={() => void submitJasonTableAction('start')}
      onAction={(seat, action) => void submitJasonTableAction(action, seat)}
      onCancel={() => void submitJasonTableAction('cancel')}
      onExpire={() => void submitJasonTableAction(jasonTable?.phase === 0 ? 'expire' : 'timeout')}
      onRematch={() => void submitJasonTableAction('rematch')}
      onTransferHost={(address) => void submitJasonTableAction('transfer', undefined, undefined, address)}
      lobbies={jasonLobbies}
      lobbiesLoading={jasonLobbiesLoading}
      lobbiesError={jasonLobbiesError}
      onRefreshLobbies={() => void refreshJasonBlackjackLobbies()}
      onSelectLobby={(id) => { setJasonTableId(id); void refreshJasonBlackjackTable(id); }}
      onJoinLobby={(id) => { setJasonTableId(id); void submitJasonTableAction('join', undefined, undefined, undefined, id); }}
    />
    : <div className="casino-blackjack-one-shot">
      {casinoRailPaused && casinoConfig.network === 'mainnet' && <div className="mb-4 border border-[#ffdf5d]/35 bg-[#ffdf5d]/[.05] p-3 text-[10px] leading-relaxed text-[#ffdf5d]">
        Solo Blackjack uses the existing session entrypoints for Deal, Hit, Stand, and Forfeit. Mainnet signing remains paused until the published settlement and separate payout-claim flow pass wallet-preview verification; no package upgrade is needed for Hit/Stand.
      </div>}
      {blackjackPendingDigest && !blackjackSession && <div className="mb-4 border border-[#ffdf5d]/35 bg-[#ffdf5d]/[.05] p-3 text-[10px] leading-relaxed text-[#ffdf5d]" role="alert">
        <p>A Blackjack deal may already be confirmed. Do not open another hand until this transaction is reconciled.</p>
        {blackjackSessionRecoveryId && <button type="button" disabled={isSubmitting} onClick={() => void retryConfirmedBlackjackSession()} className="mt-2 border border-[#ffdf5d]/40 px-3 py-2 font-bold uppercase tracking-[.1em] disabled:opacity-50">{isSubmitting ? 'Reloading hand…' : 'Reload confirmed hand'}</button>}
        <a className="ml-3 underline" href={`https://suivision.xyz/txblock/${blackjackPendingDigest}`} target="_blank" rel="noreferrer">Check confirmed transaction</a>
      </div>}
      <BlackjackArenaDemo
        phase={blackjackPhase}
        playerCards={blackjackSession?.playerCards}
        dealerCards={blackjackSession?.dealerCards}
        resultPlayerTotal={blackjackOutcome === null ? undefined : Math.floor(blackjackOutcome / 100)}
        resultDealerTotal={blackjackOutcome === null ? undefined : blackjackOutcome % 100}
        stakeLabel={formatTokenAmount(blackjackSession?.wager ?? tokenStake ?? 0n, assetDecimals, 6)}
        assetLabel={assetLabel}
        isSubmitting={isSubmitting}
        onHit={() => void (blackjackSession ? submitBlackjackAction('hit') : submitRound())}
        onStand={() => void submitBlackjackAction('stand')}
        onForfeit={() => void submitBlackjackAction('forfeit')}
        onNewHand={resetBlackjackHand}
      />
    </div>;

  const renderPokerTable = () => (
    <PokerTableOnchain
      packageId={casinoConfig.packageId}
      network={casinoConfig.network || 'mainnet'}
      accountAddress={account?.address || null}
      currentNetwork={currentNetwork}
      asset={asset}
      jasonCoinType={casinoConfig.jasonCoinType}
      stake={stake}
      onStakeChange={(value) => { setStake(value); setWagerConfirmed(false); }}
      assetDecimals={assetDecimals}
      gasBudget={casinoGasBudgetMist}
      isSubmitting={isSubmitting}
      onBusyChange={setIsSubmitting}
      onNotice={setNotice}
    />
  );

  const renderActiveGameStage = () => {
    if (activeGame === 'blackjack') return renderBlackjackTable();
    if (activeGame === 'poker') {
      return renderPokerTable();
    }
    return (
      <div className={`jason-stage-visual jason-stage-${activeGame}`}>
        {activeGame === 'jackpot' && <div className="casino-game-stage casino-game-stage-jackpot"><CasinoStageSignal eyebrow="JACKPOT / THREE REELS" title="PULL THE HOUSE LEVER" status={slotSpinning ? 'SPINNING' : lastSettlement?.game === 'jackpot' ? 'VERIFIED' : 'READY'} detail="Three live reels · result from the confirmed PlayEvent" tone={lastSettlement?.game === 'jackpot' ? 'verified' : slotSpinning ? 'signal' : 'warning'} /><figure className="casino-slot-stage"><div className="casino-slot-art-frame"><img className="casino-slot-art" src={`${import.meta.env.BASE_URL}jackpot-jason-art.png`} alt={`Jason jackpot artwork with three reel windows and ${assetLabel} wager controls`} draggable="false" /><div className="casino-slot-reel-overlay" aria-live="polite" aria-label={slotSpinning ? 'Slot reels spinning' : `Slot result ${slotSymbols.join(' ')}`}>{slotSymbols.map((symbol, index) => <div className={`casino-slot-reel-window ${slotSpinning ? 'casino-slot-reel-window-spinning' : ''}`} key={index}><span className="casino-slot-digit" key={`${index}-${symbol}`}>{symbol}</span></div>)}</div></div><figcaption className="sr-only">Jason jackpot artwork with live reel overlays.</figcaption></figure></div>}
        {activeGame === 'wheel' && <div className="casino-game-stage casino-game-stage-wheel"><CasinoStageSignal eyebrow="ROULETTE / HOUSE SIGNAL" title="SPIN THE OUTCOME" status={wheelSpinning ? 'SPINNING' : lastSettlement?.game === 'wheel' ? 'VERIFIED' : 'READY'} detail="The pointer follows the confirmed slot" tone={lastSettlement?.game === 'wheel' ? 'verified' : wheelSpinning ? 'signal' : 'warning'} /><figure className="casino-wheel-stage"><div className="casino-wheel-art-frame"><div className="casino-wheel-frame-scanline" aria-hidden="true" /><img className="casino-wheel-art" src={`${import.meta.env.BASE_URL}roulette-wheel-art.png`} alt={`Roulette wheel artwork with contract payout multipliers for ${assetLabel} wagers`} draggable="false" /><div className={`casino-wheel-spin-window ${wheelSpinning ? 'casino-wheel-spin-window-active' : ''}`} aria-live="polite" aria-label={wheelSpinning ? 'Roulette wheel spinning' : 'Roulette wheel settled from the on-chain result'} style={{ transform: `rotate(${wheelRotation}deg)` }}><img className="casino-wheel-spin-art" src={`${import.meta.env.BASE_URL}roulette-wheel-art.png`} alt="" aria-hidden="true" draggable="false" /></div><div className={`casino-wheel-pointer ${wheelSpinning ? 'casino-wheel-pointer-live' : ''}`} /></div><div className="casino-wheel-telemetry" aria-live="polite"><div><span className="casino-wheel-telemetry-label mono">{wheelSpinning ? 'ROUND SIGNAL' : 'WHEEL STATUS'}</span><strong>{wheelSpinning ? 'SETTLING' : lastSettlement?.game === 'wheel' ? 'VERIFIED' : 'READY'}</strong></div><div className="casino-wheel-telemetry-result"><span className="casino-wheel-telemetry-label mono">{lastSettlement?.game === 'wheel' ? 'LAST RESULT' : 'ON-CHAIN RESULT'}</span><strong>{lastSettlement?.game === 'wheel' ? `SLOT ${lastSettlement.outcome}` : '—'}</strong><span className="mono">{lastSettlement?.game === 'wheel' && wheelSegments[lastSettlement.outcome] ? `${wheelSegments[lastSettlement.outcome].label} / ${wheelSegments[lastSettlement.outcome].multiplier}` : 'AWAITING MOVE EVENT'}</span></div></div><figcaption className="casino-wheel-caption mono">{wheelSpinning ? 'Wallet approved / waiting for Move randomness' : lastSettlement?.game === 'wheel' ? 'Verified from the confirmed PlayEvent' : 'Choose a wager, then let the House spin'}</figcaption></figure></div>}
        {activeGame === 'dice' && <div className="casino-game-stage casino-game-stage-dice casino-dice-console py-10"><CasinoStageSignal eyebrow="DICE RUN / 01—100" title="SET YOUR LINE" status={isSubmitting ? 'ROLLING' : diceOutcome === null ? 'READY' : 'VERIFIED'} detail="Choose a side · result settled by Sui randomness" tone={diceOutcome !== null ? 'verified' : isSubmitting ? 'signal' : 'warning'} /><figure className="casino-dice-stage"><div className={`casino-dice-art-frame ${isSubmitting ? 'casino-dice-art-frame-rolling' : ''}`}><img className="casino-dice-art" src={`${import.meta.env.BASE_URL}jason-style-hero.png`} alt="Blue Flame Jason dice run artwork with a target number" draggable="false" /><div className="casino-dice-art-target" aria-live="polite" aria-label={diceOutcome === null ? (isSubmitting ? 'Dice outcome pending wallet approval and on-chain settlement' : `Target ${diceLine} out of 100`) : `On-chain roll result ${diceOutcome} out of 100`}><span className="mono text-[9px] text-[#ff2dbd]">{diceOutcome === null ? (isSubmitting ? 'WAITING FOR SETTLEMENT' : 'TARGET') : 'ON-CHAIN ROLL'}</span><strong>{diceOutcome ?? (isSubmitting ? '—' : diceLine)}</strong><span className="mono text-[10px] text-[#f7f8ff]">/ 100</span></div><span className="casino-dice-art-mode">{diceAbove ? 'ROLL ABOVE' : 'ROLL UNDER'} {diceLine}</span></div><figcaption className="casino-dice-caption mono mt-6 text-center text-[10px] text-[#ffdf5d]">{isSubmitting ? 'Waiting for Move settlement' : diceOutcome === null ? 'Choose a side, then sign' : 'Result settled from Move / Random'}</figcaption></figure><div className="casino-dice-controls mt-8"><div className="casino-dice-readout-grid"><div className="casino-dice-readout casino-dice-readout-bet"><span className="casino-dice-readout-label mono">ACTIVE BET</span><strong>BET {diceAbove ? 'ABOVE' : 'UNDER'}</strong><span className="casino-dice-readout-value mono">LINE {diceLine} / 100</span></div><div className={`casino-dice-readout casino-dice-readout-result ${diceOutcome !== null ? 'casino-dice-readout-confirmed' : ''}`} aria-live="polite"><span className="casino-dice-readout-label mono">{isSubmitting ? 'SETTLEMENT STATUS' : diceOutcome === null ? 'ROUND STATUS' : 'CONFIRMED RESULT'}</span><strong>{isSubmitting ? 'PENDING' : diceOutcome === null ? 'READY' : `RESULT ${diceOutcome}`}</strong><span className="casino-dice-readout-value mono">{diceOutcome === null ? 'ON-CHAIN RANDOMNESS' : 'VERIFIED / MOVE EVENT'}</span></div></div><div className="casino-dice-track-panel"><div className="casino-dice-track-heading"><span className="casino-dice-readout-label mono">THRESHOLD TRACK</span><span className="casino-dice-track-mode mono">{diceAbove ? 'ROLL ABOVE LINE' : 'ROLL UNDER LINE'}</span></div><div className="casino-dice-range-wrap mt-5"><span className="casino-dice-target-marker" style={{ left: `${Math.max(0, Math.min(100, ((diceLine - 5) / 90) * 100))}%` }} aria-hidden="true" /><input aria-label="Dice target line" type="range" min="5" max="95" value={diceLine} disabled={isSubmitting} onChange={(event) => { setDiceLine(Number(event.target.value)); setDiceOutcome(null); setWagerConfirmed(false); }} className="casino-range w-full" />{diceOutcome !== null && <span className="casino-dice-result-marker" style={{ left: `${Math.max(0, Math.min(100, ((diceOutcome - 5) / 90) * 100))}%` }} aria-hidden="true"><span>RESULT {diceOutcome}</span></span>}</div><div className="casino-dice-range-labels mono mt-3 flex justify-between text-[9px] text-[#73878b]"><span>5 / LOW</span><span>50 / MID</span><span>95 / HIGH</span></div></div><button type="button" aria-pressed={diceAbove} onClick={() => { setDiceAbove((current) => !current); setDiceOutcome(null); setWagerConfirmed(false); }} disabled={isSubmitting} className="casino-dice-side-button outline-button mt-6 w-full px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]"><span className="casino-dice-side-button-signal" aria-hidden="true" /><span>Choose {diceAbove ? 'above' : 'under'} the line</span><span className="casino-dice-side-button-state mono" aria-hidden="true">{diceAbove ? 'ABOVE' : 'UNDER'}</span></button></div></div>}
        {activeGame === 'plinko' && <PlinkoStage outcome={plinkoOutcome} flightTarget={plinkoFlightTarget} risk={plinkoRisk} isSubmitting={isSubmitting} dropState={plinkoDropState} settlement={lastSettlement?.game === 'plinko' ? lastSettlement : null} assetDecimals={assetDecimals} assetLabel={assetLabel} onRiskChange={(risk) => { setPlinkoRisk(risk); setPlinkoOutcome(null); setPlinkoFlightTarget(null); setPlinkoDropState('ready'); setLastSettlement(null); setWagerConfirmed(false); }} />}
      </div>
    );
  };

  const renderModernGameStage = () => {
    if (activeGame === 'bingo') {
      return (
        <JasonPaidBingoRoom
          config={casinoConfig}
          wageringPaused={casinoWalletPreviewPlayPaused}
          onPractice={() => openPracticeGame('bingo')}
        />
      );
    }
    const roundInPlay = isSubmitting
      || slotSpinning
      || wheelSpinning
      || plinkoDropState === 'dropping'
      || blackjackPhase === 'active';
    const activeTableSeat = activeGame === 'blackjack' && account?.address && jasonTable?.phase === 2
      ? jasonTable.seats.find((seat) => seat.occupied && sameSuiAddress(seat.player, account.address))
      : undefined;
    const tableSettlement = activeTableSeat ? blackjackTableResult(activeTableSeat.result) : null;
    const roundSettled = lastSettlement?.game === activeGame
      || (activeGame === 'blackjack' && blackjackPhase === 'settled')
      || Boolean(tableSettlement);
    const renderModernLiveHud = () => {
      const settledLabel = roundSettled
        ? lastSettlement?.game === activeGame
          ? blackjackSettlementLabel(lastSettlement)
          : tableSettlement?.label || (activeGame === 'blackjack' ? 'WIN / LOSS / PUSH' : null)
        : null;
      return (
      <div
        className={`modern-live-hud ${roundInPlay ? 'is-active' : ''} ${roundSettled ? 'is-settled' : ''} ${activeHousePaused ? 'is-paused' : ''}`}
        style={{ '--live-progress': activeHousePaused ? '0%' : roundSettled ? '100%' : roundInPlay ? `${Math.max(4, Math.round(liveActionProgress * 100))}%` : '24%' } as CSSProperties}
        aria-live="polite"
      >
        <span><i /> LIVE ROUND / {activeOption.label}</span>
        <strong>{activeHousePaused ? 'PAUSED SAFELY' : casinoRailPaused ? 'LOCKED SAFELY' : settledLabel || (roundInPlay ? 'IN PLAY' : 'ROOM READY')}</strong>
        <small>{activeHousePaused || casinoRailPaused ? 'WALLET PREVIEW PROTECTION · NO WAGER CREATED' : isSubmitting ? 'MOVE IN FLIGHT · KEEP THIS ROOM OPEN' : roundInPlay ? 'ACTION WINDOW OPEN' : roundSettled ? 'RESULT VERIFIED ON SUI' : 'WAITING FOR YOUR SIGNED MOVE'}</small>
        <div className="modern-live-progress" aria-hidden="true"><i /></div>
        <div className="modern-live-action-readout">
          <span>LIVE ACTION</span>
          <strong>{activeHousePaused || casinoRailPaused ? 'SAFE PAUSE' : settledLabel || (roundInPlay ? `${Math.round(liveActionProgress * 100)}% SIGNAL` : 'READY TO START')}</strong>
        </div>
        <div className="modern-live-phases" aria-hidden="true">
          <span className={roundInPlay || roundSettled ? 'is-complete' : ''}>STAKE LOCK</span>
          <i />
          <span className={isSubmitting || roundSettled ? 'is-complete' : ''}>RANDOMNESS</span>
          <i />
          <span className={roundSettled ? 'is-complete' : ''}>VERIFIED</span>
        </div>
      </div>
      );
    };

    if (activeGame === 'blackjack') {
      return (
        <div className="modern-blackjack-room">
          {renderModernLiveHud()}
          <div className="modern-blackjack-room-head">
            <span className="modern-eyebrow">04 / BLACKJACK</span>
            <strong>DEALER'S TABLE</strong>
            <span className="modern-room-status"><i /> {blackjackPhase === 'active' ? 'YOUR MOVE' : blackjackPhase === 'settled' ? 'VERIFIED' : 'READY'}</span>
          </div>
          <div className="modern-blackjack-engine">{renderBlackjackTable()}</div>
          <div className="modern-blackjack-rules">
            <div className="modern-blackjack-rules-title"><span className="modern-eyebrow">QUICK RULES</span><strong>Beat the dealer. Stay under 22.</strong></div>
            <div className="modern-blackjack-rule-grid">
              <span><b>HIT</b><small>Draw another card</small></span>
              <span><b>STAND</b><small>Keep your hand</small></span>
              <span><b>21</b><small>Best possible total</small></span>
              <span><b>3:2</b><small>Natural blackjack payout</small></span>
            </div>
            <p>Your cards and the dealer total stay on the table. Use the buttons there when it is your move.</p>
          </div>
        </div>
      );
    }
    if (activeGame === 'poker') {
      return (
        <div className="modern-poker-room">
          {renderModernLiveHud()}
          <div className="modern-poker-room-banner"><span className="modern-eyebrow">06 / POKER</span><strong>NO-LIMIT AFTER HOURS</strong><span>LIVE MOVE TABLE / WALLET RAIL ONLINE</span></div>
          <div className="modern-poker-room-stats"><span><small>TABLE</small><b>JASON HIGH STAKES</b></span><span><small>PLAYERS</small><b>06 SEATS</b></span><span><small>STATUS</small><b>ON-CHAIN</b></span></div>
          {renderPokerTable()}
        </div>
      );
    }

    if (activeGame === 'jackpot') {
      return (
        <div className={`modern-game-stage modern-stage-jackpot ${slotSpinning || isSubmitting ? 'is-in-flight' : ''}`}>
          {renderModernLiveHud()}
          <div className="modern-stage-copy">
            <span className="modern-eyebrow">01 / JACKPOT</span>
            <h2>Three reels.<br /><em>One pull.</em></h2>
            <p>Every result is read from the confirmed Move event.</p>
              <span className="modern-stage-rule">{modernRoomRules.jackpot}</span>
          </div>
            <div className="modern-jackpot-scene">
            <div className="modern-neon-sign">JASON<br /><span>JACKPOT</span></div>
             <div className="modern-scene-sigil modern-scene-sigil-jackpot" aria-hidden="true">777</div>
            <div className="modern-jackpot-readout"><span>LIVE REEL FEED</span><strong>{slotSpinning ? 'ROLLING' : 'READY'}</strong><small>TRIPLE 7 PAYS 5X</small></div>
            <div className="modern-reels" aria-live="polite" aria-label={slotSpinning ? 'Slot reels spinning' : `Slot result ${slotSymbols.join(' ')}`}>
              {slotSymbols.map((symbol, index) => <span className={`modern-reel ${slotSpinning ? 'is-spinning' : ''}`} key={`${index}-${symbol}`}>{symbol}</span>)}
            </div>
            <div className="modern-jackpot-paytable"><span>PAYTABLE</span><b>7 7 7</b><strong>5.00X</strong><small>ANY OTHER COMBO / 0X</small></div>
          </div>
          <div className="modern-stage-footer"><span>{slotSpinning ? 'ROUND IN PROGRESS' : lastSettlement?.game === 'jackpot' ? 'RESULT VERIFIED' : 'READY TO PLAY'}</span><b>TRIPLE 7 / 5X</b></div>
        </div>
      );
    }

    if (activeGame === 'wheel') {
      return (
        <div className={`modern-game-stage modern-stage-wheel ${wheelSpinning || isSubmitting ? 'is-in-flight' : ''}`}>
          {renderModernLiveHud()}
          <div className="modern-stage-copy">
            <span className="modern-eyebrow">02 / ROULETTE</span>
            <h2>Spin the<br /><em>signal.</em></h2>
            <p>One wheel. Twelve slots. The Move event is the only result that counts.</p>
              <span className="modern-stage-rule">{modernRoomRules.wheel}</span>
          </div>
            <div className="modern-wheel-scene">
             <div className="modern-scene-sigil modern-scene-sigil-wheel" aria-hidden="true">12</div>
            <div className="modern-wheel-hud"><span>LIVE SIGNAL</span><strong>{wheelSpinning ? 'CALCULATING' : lastSettlement?.game === 'wheel' ? `SLOT ${lastSettlement.outcome}` : 'AWAITING SPIN'}</strong><small>12 OUTCOMES / 6 HOUSE SLOTS</small></div>
            <div className="modern-wheel-wrap">
              <span className="modern-wheel-pointer" aria-hidden="true" />
              <div className={`modern-wheel ${wheelSpinning ? 'is-spinning' : ''}`} style={{ transform: `rotate(${wheelRotation}deg)` }} aria-label={wheelSpinning ? 'Roulette wheel spinning' : 'Roulette wheel ready'}>
                <div className="modern-wheel-core">
                  <div className="modern-wheel-brand">
                    <strong>JASON</strong>
                    <span>LIVE ROULETTE</span>
                    <small>ON SUI</small>
                  </div>
                </div>
                {wheelSegments.map((segment, index) => <span key={`${segment.label}-${index}`} className={`modern-wheel-label ${segment.label === 'HOUSE' ? 'is-house' : ''} ${lastSettlement?.game === 'wheel' && lastSettlement.outcome === index ? 'is-hit' : ''}`} style={{ '--wheel-index': index, '--wheel-color': segment.color } as CSSProperties} aria-label={`Slot ${index}: ${segment.label}, ${segment.multiplier}`}><b>{segment.multiplier}</b><small>{segment.label}</small></span>)}
              </div>
              <div className={`modern-wheel-result ${lastSettlement?.game === 'wheel' ? 'is-verified' : ''}`} aria-live="polite">
                <span>RESULT</span>
                <strong>{lastSettlement?.game === 'wheel' && wheelSegments[lastSettlement.outcome] ? wheelSegments[lastSettlement.outcome].multiplier : '—'}</strong>
                <small>{lastSettlement?.game === 'wheel' && wheelSegments[lastSettlement.outcome] ? wheelSegments[lastSettlement.outcome].label : 'AWAITING SPIN'}</small>
              </div>
            </div>
            <div className="modern-wheel-prize-rail" aria-label="Roulette payout guide">
              <span className="modern-wheel-prize-title"><small>PRIZE MAP</small><b>WIN MULTIPLIERS</b></span>
              {wheelSegments.filter((segment) => segment.label !== 'HOUSE').filter((segment, index, all) => all.findIndex((candidate) => candidate.label === segment.label) === index).map((segment) => <span key={segment.label} className="modern-wheel-prize" style={{ '--prize-color': segment.color } as CSSProperties}><i />{segment.label}<b>{segment.multiplier}</b></span>)}
              <span className="modern-wheel-prize modern-wheel-prize-house"><i />HOUSE<b>0X</b></span>
            </div>
          </div>
          <div className="modern-stage-footer"><span>{wheelSpinning ? 'WAITING FOR MOVE' : lastSettlement?.game === 'wheel' ? `SLOT ${lastSettlement.outcome} / VERIFIED` : 'READY TO SPIN'}</span><b>COLORED SLOTS PAY · HOUSE SLOTS 0X</b></div>
        </div>
      );
    }

    if (activeGame === 'dice') {
      return (
        <div className={`modern-game-stage modern-stage-dice ${isSubmitting ? 'is-in-flight' : ''}`}>
          {renderModernLiveHud()}
          <div className="modern-stage-copy">
            <span className="modern-eyebrow">03 / HIGH / LOW</span>
            <h2>Pick a<br /><em>number.</em></h2>
            <p>Set the line. Choose a side. Let Sui randomness roll.</p>
              <span className="modern-stage-rule">{modernRoomRules.dice}</span>
          </div>
           <div className="modern-dice-scene">
             <div className="modern-scene-sigil modern-scene-sigil-dice" aria-hidden="true">100</div>
            <div className={`modern-dice ${isSubmitting ? 'is-rolling' : ''}`} aria-live="polite"><span>{diceOutcome ?? diceLine}</span><small>/ 100</small></div>
            <div className="modern-dice-mode">{diceAbove ? 'ROLL ABOVE' : 'ROLL UNDER'} {diceLine}</div>
            <div className="modern-dice-odds"><span>YOUR CALL</span><strong>{diceAbove ? 'HIGH' : 'LOW'}</strong><small>{diceAbove ? `ABOVE ${diceLine}` : `UNDER ${diceLine}`}</small></div>
          </div>
          <div className="modern-dice-track">
            <span>5</span><input aria-label="Dice target line" type="range" min="5" max="95" value={diceLine} disabled={isSubmitting} onChange={(event) => { setDiceLine(Number(event.target.value)); setDiceOutcome(null); setWagerConfirmed(false); }} /><span>95</span>
          </div>
          <button type="button" className="modern-switch" aria-pressed={diceAbove} onClick={() => { setDiceAbove((current) => !current); setDiceOutcome(null); setWagerConfirmed(false); }} disabled={isSubmitting}>ROLL {diceAbove ? 'UNDER' : 'ABOVE'} THE LINE</button>
          <div className="modern-stage-footer"><span>{diceOutcome === null ? 'NO RESULT YET' : `ROLL ${diceOutcome} / VERIFIED`}</span><b>ON-CHAIN RANDOMNESS</b></div>
        </div>
      );
    }

    if (newGameIds.includes(activeGame)) {
      const choices = arcadeChoiceOptions[activeGame] || [];
      const selectedChoice = arcadeChoiceValue(activeGame, arcadeChoice);
      const settlement = lastSettlement?.game === activeGame ? lastSettlement : null;
      const reveal = arcadeReveal?.game === activeGame ? arcadeReveal : null;
      const outcome = settlement?.outcome ?? reveal?.outcome ?? null;
      const contractWon = settlement?.won ?? reveal?.won ?? false;
      const resultPayout = settlement?.payout ?? reveal?.payout ?? null;
      const resultStake = settlement?.stake ?? reveal?.stake ?? null;
      // The Move event's `won` flag describes the contract branch, while the
      // room status should describe the wallet result. This matters for
      // pushes and for valid low-multiplier results that return less than the
      // stake after the house payout cap is applied.
      const resultPush = resultPayout !== null && resultStake !== null && resultPayout === resultStake;
      const resultWon = resultPayout !== null && resultStake !== null
        ? resultPayout > resultStake
        : contractWon;
      const resultLabel = (options: string[]) => outcome === null ? '—' : options[outcome] || String(outcome);
      const hiloRank = outcome === null ? '—' : ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][outcome - 1] || String(outcome);
      const rangeWidth = Number(selectedChoice) || 5;
      const rangeHalfWidth = Math.floor(rangeWidth / 2);
      const rangeLower = 50 - rangeHalfWidth;
      const rangeUpper = rangeLower + rangeWidth - 1;
      const rangeBandWidth = rangeUpper - rangeLower + 1;
      const rangeResult = outcome === null ? 50 : Math.max(0, Math.min(100, outcome));
      const outcomeLabel = outcome === null ? null : arcadeOutcomeLabel(activeGame, outcome, selectedChoice);
      const crashResultReady = activeGame === 'crash'
        && outcome !== null
        && (Boolean(settlement) || reveal?.phase === 'revealed');
      const crashVisibleMultiplier = crashResultReady && outcome !== null
        ? resultWon ? Number(selectedChoice) : 100 / outcome
        : null;
      const crashGraphProgress = crashVisibleMultiplier === null
        ? 0
        : Math.max(0, Math.min(1, Math.log(crashVisibleMultiplier) / Math.log(5)));
      const sicBoResult = activeGame === 'sicbo' && outcome !== null
        ? decodeSicBoOutcome(outcome)
        : null;
      const coinFace = outcome ?? arcadeChoice;
      const rpsHands = ['✊', '✋', '✌'];
      const rpsHouseChoice = outcome === null ? null : resultLabel(['ROCK', 'PAPER', 'SCISSORS']);
      const limboLivePosition = Math.min(92, Math.max(8, 8 + liveActionProgress * 84));
      const rangeLivePosition = outcome === null
        ? 50 + Math.sin(liveActionProgress * Math.PI * 8) * (isSubmitting ? 28 : 0)
        : rangeResult;
      const baccaratResultLabel = outcome === null ? null : resultLabel(['PLAYER', 'BANKER', 'TIE']);
       const liveSignal = Math.round(1 + liveActionProgress * 99);
      return (
        <div className={`modern-game-stage modern-stage-arcade modern-stage-${activeGame} ${isSubmitting ? 'is-in-flight' : ''}`}>
          {renderModernLiveHud()}
          {housePackPaused && <div className="house-pack-warning" role="status">
            <strong>REAL-MONEY WAGERS LOCKED</strong>
            <span>{housePackPendingReleaseChecks.length
              ? `The current mainnet package, live game rules, and House reserves are pinned. Remaining release check: ${housePackPendingReleaseChecks.join(', ')}.`
              : 'The current mainnet release checks passed. Browser wagering still requires its separate safety switch.'}</span>
          </div>}
          <div className="modern-stage-copy">
            <span className="modern-eyebrow">{activeOption.kicker}</span>
            <h2>{activeGame === 'crash' ? <>Ride the<br /><em>curve.</em></> :
              activeGame === 'sicbo' ? <>Read the<br /><em>dice.</em></> :
              activeGame === 'craps' ? <>Play the<br /><em>pass line.</em></> :
              activeGame === 'casinoWar' ? <>Challenge the<br /><em>house.</em></> :
              activeGame === 'dragonTiger' ? <>Choose your<br /><em>side.</em></> :
              activeGame === 'darts' ? <>Hit your<br /><em>target.</em></> :
              activeGame === 'threeDoors' ? <>Choose a<br /><em>door.</em></> :
              activeGame === 'teddyPicker' ? <>Grab a<br /><em>prize.</em></> :
              activeGame === 'duckRace' ? <>Pick your<br /><em>duck.</em></> :
              activeGame === 'coinflip' ? <>Call the<br /><em>flip.</em></> :
              activeGame === 'rps' ? <>Beat the<br /><em>house.</em></> :
              activeGame === 'limbo' ? <>Name your<br /><em>limit.</em></> :
              activeGame === 'mines' ? <>Find a<br /><em>safe tile.</em></> :
              activeGame === 'keno' ? <>Pick a<br /><em>number.</em></> :
              activeGame === 'hilo' ? <>Read the<br /><em>card.</em></> :
              activeGame === 'range' ? <>Draw your<br /><em>range.</em></> :
              activeGame === 'tower' ? <>Choose your<br /><em>floor.</em></> :
              activeGame === 'baccarat' ? <>Back your<br /><em>side.</em></> :
              <>Ride the<br /><em>line.</em></>}</h2>
            <p>{modernRoomInstructions[activeGame] ?? activeOption.description} The signed Move result is final.</p>
             <span className="modern-stage-rule">{modernRoomRules[activeGame]}</span>
            <div className="modern-room-howto" aria-label="How to play">
              <span className="modern-room-howto-label">HOW TO PLAY</span>
              <div className="modern-room-steps">
                <span><b>01</b> CHOOSE</span>
                <i aria-hidden="true">→</i>
                <span><b>02</b> SET STAKE</span>
                <i aria-hidden="true">→</i>
                <span><b>03</b> SIGN</span>
              </div>
            </div>
            {housePackGameIds.includes(activeGame) && <button type="button" className="house-pack-practice-button" onClick={() => openPracticeGame(activeGame as PracticeGameId)}>
              Open local practice room <ArrowLeft size={13} className="rotate-180" />
            </button>}
          </div>
          {reveal && !settlement && <div className={`modern-arcade-reveal modern-arcade-reveal-${resultPush ? 'push' : resultWon ? 'win' : 'loss'} ${reveal.phase === 'revealed' ? 'is-revealed' : 'is-calculating'}`} aria-live="assertive">
            <span>{reveal.phase === 'revealed' ? 'RESULT REVEALED' : 'CHAIN RESULT CONFIRMED'}</span>
            <strong>{resultPush ? 'PUSH' : resultWon ? 'WIN SIGNAL' : 'LOSS SIGNAL'}</strong>
            <small>OUTCOME {outcome} · REVIEWING THE SETTLED ROUND</small>
          </div>}

           {activeGame === 'coinflip' && <div className="modern-coinflip-scene">
             <div className={`modern-coin ${isSubmitting ? 'is-flipping' : ''} ${outcome !== null ? 'is-settled' : ''} ${coinFace === 0 ? 'is-heads-result' : 'is-tails-result'}`} aria-label={`Coin showing ${coinFace === 0 ? 'heads' : 'tails'}`} aria-live="polite" data-testid="status-coinflip-face">
                <span className="modern-coin-face modern-coin-heads"><img className="modern-coin-brand-logo" src={`${import.meta.env.BASE_URL}suibets-royale-logo.png`} alt="" aria-hidden="true" /><strong>HEADS</strong><small>FRONT / 01</small></span>
                <span className="modern-coin-face modern-coin-tails"><img className="modern-coin-brand-logo modern-coin-brand-logo-alt" src={`${import.meta.env.BASE_URL}suibets-royale-logo.png`} alt="" aria-hidden="true" /><strong>TAILS</strong><small>BACK / 02</small></span>
             </div>
             <div className="modern-coin-edge-label" aria-hidden="true"><span>50 / 50</span><i /></div>
              <div className="modern-coinflip-readout" data-testid="status-coinflip-result"><small>THE CALL</small><strong>{choices[arcadeChoice]}</strong><span>{outcome === null ? 'WAITING FOR THE FLIP' : `RESULT / ${resultLabel(['HEADS', 'TAILS'])} · ${resultWon ? 'WIN' : 'LOSS'}`}</span></div>
             <div className="modern-coinflip-controls" aria-label="Choose coin side">
                {choices.map((choice, index) => <button key={choice} type="button" className={`modern-coin-choice ${index === 0 ? 'is-heads' : 'is-tails'} ${arcadeChoice === index ? 'is-active' : ''}`} aria-pressed={arcadeChoice === index} onClick={() => { setArcadeChoice(index); setLastSettlement(null); setArcadeReveal(null); setWagerConfirmed(false); }} disabled={isSubmitting} data-testid={`button-coinflip-${choice.toLowerCase()}`}><span>{index === 0 ? '01' : '02'}</span><b>{choice}</b><small>{index === 0 ? 'FRONT' : 'BACK'}</small></button>)}
             </div>
            <div className="modern-coinflip-rail"><i /><i /><i /><i /><i /></div>
          </div>}

           {activeGame === 'rps' && <div className="modern-rps-scene">
             <div className="modern-rps-player">
               <span>YOUR THROW</span>
               <div className={`modern-rps-hand modern-rps-hand-${choices[arcadeChoice].toLowerCase()}`} aria-hidden="true">{rpsHands[arcadeChoice]}</div>
               <strong>{choices[arcadeChoice]}</strong>
               <small>LOCKED BEFORE SIGNING</small>
             </div>
              <div className={`modern-rps-versus ${outcome !== null ? 'is-revealed' : ''}`}>
                <span className="modern-rps-countdown">{outcome === null ? (isSubmitting ? 'HOUSE THROW IN FLIGHT' : 'HOUSE THROW HIDDEN') : 'HOUSE THROW VERIFIED'}</span>
                <strong>VS</strong>
                <span>{outcome === null ? 'WAITING FOR THE MOVE' : resultPush ? 'SAME THROW · PUSH' : resultWon ? 'YOUR THROW WINS' : 'HOUSE THROW WINS'}</span>
              </div>
               <div className={`modern-rps-house ${outcome !== null ? 'is-revealed' : ''}`}>
                 <span>PROTOCOL-RANDOM OPPONENT</span>
                 <div className={`modern-rps-hand modern-rps-hand-${rpsHouseChoice?.toLowerCase() ?? 'hidden'}`} aria-label={rpsHouseChoice ? `Verified house throw: ${rpsHouseChoice}` : 'House throw hidden'}>{outcome === null ? '?' : rpsHands[outcome]}</div>
                 <strong>{outcome === null ? 'HIDDEN' : rpsHouseChoice}</strong>
                 <b>{outcome === null ? (isSubmitting ? 'REVEALING…' : 'REVEALED AFTER SETTLEMENT') : resultPush ? 'PUSH' : resultWon ? 'YOU WIN' : 'YOU LOSE'}</b>
               </div>
            <div className="modern-rps-ring" aria-hidden="true" />
             <div className="modern-rps-controls" aria-label="Choose your RPS move">
                {choices.map((choice, index) => <button key={choice} type="button" className={arcadeChoice === index ? 'is-active' : ''} aria-pressed={arcadeChoice === index} onClick={() => { setArcadeChoice(index); setLastSettlement(null); setArcadeReveal(null); setWagerConfirmed(false); }} disabled={isSubmitting} data-testid={`button-rps-${choice.toLowerCase()}`}>{choice}</button>)}
             </div>
               <div className="modern-rps-match-note"><i /> HOUSE THROW GENERATED AFTER SIGNING <span>same throw pushes · winning throw pays</span></div>
          </div>}

          {activeGame === 'limbo' && <div className="modern-limbo-scene">
             <div className="modern-limbo-meter" data-testid="status-limbo-runway">
               <span className="modern-limbo-ceiling-label">CEILING / TARGET LINE</span>
               <span className="modern-limbo-flight" style={{ left: `${outcome === null ? limboLivePosition : Math.min(92, Math.max(8, outcome))}%` }}><i /><b>{outcome === null ? (isSubmitting ? 'LIVE' : 'ARMED') : 'VERIFIED'}</b></span>
                <span className="modern-limbo-target" style={{ left: `${Math.min(92, Math.max(8, selectedChoice * 1.8))}%` }}><b>{selectedChoice}<em>%</em></b><i /></span>
               <span className="modern-limbo-baseline" />
               <strong>{outcome === null ? (isSubmitting ? 'RUN' : 'READY') : `${outcome}%`}</strong>
                <small className="modern-limbo-runway-start">1 / LOW</small>
               <small className="modern-limbo-runway-end">100 / HIGH</small>
             </div>
              <div className="modern-limbo-readout"><small>SIGNAL THRESHOLD</small><b>{selectedChoice}<em>%</em></b><span>{outcome === null ? (isSubmitting ? 'SIGNAL CLIMBING / RESULT PENDING' : 'LOWER THRESHOLD / HIGHER RETURN') : `VERIFIED SIGNAL ${outcome}/100 · ${outcome <= selectedChoice ? 'CLEARED' : 'MISSED'}`}</span></div>
             <div className="modern-limbo-grid" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <i key={index} />)}</div>
          </div>}

           {activeGame === 'mines' && <div className="modern-mines-scene">
             <div className="modern-mines-board" aria-label="Mines 100-box selection board. Unselected boxes stay concealed after the result.">
                {Array.from({ length: 100 }, (_, index) => {
                  const selected = arcadeChoice === index;
                  const revealed = selected && outcome !== null;
                  const mine = revealed && minesBoxIsMine(index, outcome);
                  return <button
                    key={index}
                    type="button"
                    className={`${selected ? 'is-selected' : ''} ${revealed ? mine ? 'is-mine' : 'is-safe' : ''}`}
                    aria-label={`Box ${index + 1}${selected ? ', selected' : ''}${revealed ? mine ? ', mine' : ', safe' : ''}`}
                    aria-pressed={selected}
                    onClick={() => { setArcadeChoice(index); setLastSettlement(null); setArcadeReveal(null); setWagerConfirmed(false); }}
                    disabled={isSubmitting}
                    data-testid={`button-mines-box-${index + 1}`}
                  >
                    <span>{revealed ? mine ? 'MINE' : 'SAFE' : selected ? 'PICK' : '·'}</span>
                    <small>{String(index + 1).padStart(2, '0')}</small>
                  </button>;
               })}
             </div>
             <div className="modern-mines-readout">
               <small>100 BOXES / {minesFixedMineCount}% MINE ODDS</small>
               <strong>{choices[arcadeChoice]}</strong>
               <b>{outcome === null ? 'CHOOSE A BOX' : `${expectedArcadeWin(activeGame, selectedChoice, outcome) ? 'SAFE BOX' : 'MINE HIT'} / VERIFIED`}</b>
               <span>Select one box before signing. The chain generates the result after your move and verifies only that box. Other boxes stay concealed. Safe return: 1.26× gross.</span>
             </div>
           </div>}

          {activeGame === 'keno' && <div className="modern-keno-scene">
             <div className="modern-keno-draw" data-testid="status-keno-draw"><span>DRAWN NUMBER</span><strong>{outcome === null ? '—' : String(outcome).padStart(2, '0')}</strong><small>{outcome === null ? 'AWAITING THE HOUSE DRAW' : outcome === arcadeChoice ? 'YOUR NUMBER HIT' : 'NUMBER MISSED'}</small></div>
             <div className="modern-keno-board" aria-label="Keno numbered draw board">{choices.map((choice, index) => <button key={choice} type="button" className={`${arcadeChoice === index ? 'is-picked' : ''} ${outcome === index ? 'is-drawn' : ''}`} onClick={() => { setArcadeChoice(index); setLastSettlement(null); setArcadeReveal(null); setWagerConfirmed(false); }} disabled={isSubmitting} data-testid={`button-keno-number-${choice}`}><span>{String(choice).padStart(2, '0')}</span><small>{arcadeChoice === index ? 'PICK' : outcome === index ? 'DRAW' : 'OPEN'}</small></button>)}</div>
          </div>}

          {activeGame === 'hilo' && <div className="modern-hilo-scene">
            <div className={`modern-playing-card ${outcome !== null ? 'is-revealed' : ''}`} aria-live="polite"><span>{hiloRank}</span><strong>{outcome === null ? 'FACE DOWN' : 'HOUSE DRAW'}</strong><small>{outcome === null ? 'HOUSE DECK' : 'RANK ONLY / NO SUIT EVENT'}</small></div>
             <div className="modern-hilo-call"><small>YOUR CALL</small><b>{choices[arcadeChoice]}</b><span>{outcome === null ? 'HIGH OR LOW / 1.96X' : `CARD ${hiloRank} / ${resultWon ? 'WIN' : 'LOSS'}`}</span></div>
            <div className="modern-hilo-lines"><i /><i /><i /></div>
          </div>}

          {activeGame === 'range' && <div className="modern-range-scene">
              <div className="modern-range-target" data-testid="status-range-target"><span>PRECISION BAND / 0—100</span><strong>±{rangeHalfWidth}%</strong><small>CENTER LOCK / 50</small></div>
              <div className="modern-range-instrument">
                <span className="modern-range-instrument-label">ROLL RADAR</span>
                <div className="modern-range-track" data-testid="status-range-track">
                  <i style={{ left: `${rangeLower}%`, width: `${rangeBandWidth}%` }} />
                  <span className="modern-range-centerline"><b>50</b></span>
                  <b className={outcome === null ? 'is-pending' : 'is-verified'} style={{ left: `${rangeLivePosition}%` }}>{outcome === null ? (isSubmitting ? 'LIVE' : '?') : outcome}</b>
                  <span className="modern-range-tick">0</span><span className="modern-range-tick">25</span><span className="modern-range-tick">50</span><span className="modern-range-tick">75</span><span className="modern-range-tick">100</span>
                </div>
                <div className="modern-range-instrument-legend"><span>LOW</span><span>WINNING BAND</span><span>HIGH</span></div>
              </div>
              <div className="modern-range-readout"><small>ROLL SIGNAL</small><strong>{outcome === null ? (isSubmitting ? 'SCANNING' : 'READY') : contractWon ? 'IN RANGE' : 'OUTSIDE'}</strong><span>{outcome === null ? (isSubmitting ? 'RADAR MOVING / RESULT PENDING' : 'THE BAND IS CENTERED ON 50') : `VERIFIED ROLL ${rangeResult}/100`}</span></div>
          </div>}

          {activeGame === 'tower' && <div className="modern-tower-scene">
              <div className="modern-tower-stack" data-testid="status-tower-ascent"><span className="modern-tower-peak">PEAK / 03</span><span className="modern-tower-lift" aria-hidden="true" />{choices.map((choice, index) => <button key={choice} type="button" className={`${arcadeChoice === index ? 'is-picked' : ''} ${outcome === index ? 'is-result' : ''}`} onClick={() => { setArcadeChoice(index); setLastSettlement(null); setArcadeReveal(null); setWagerConfirmed(false); }} disabled={isSubmitting} data-testid={`button-tower-floor-${index + 1}`}><span className="modern-tower-floor-number">{String(index + 1).padStart(2, '0')}</span><span className="modern-tower-floor-name">{choice}</span><b>{outcome === index ? 'REACHED' : index === arcadeChoice ? 'YOUR PICK' : 'LOCKED'}</b></button>).reverse()}<span className="modern-tower-ground">GROUND / 00</span></div>
              <div className="modern-tower-readout"><small>ASCENT STATUS</small><strong>{outcome === null ? (isSubmitting ? 'CLIMB IN PROGRESS' : 'CHOOSE A FLOOR') : `FLOOR ${outcome + 1} / VERIFIED`}</strong><span>{outcome === null ? (isSubmitting ? 'LIFT SIGNAL MOVING / RESULT PENDING' : 'ONE SIGNAL / THREE FLOORS') : resultWon ? 'THE TOWER HELD' : 'THE TOWER FELL'}</span><i>{outcome === null ? 'SELECT A FLOOR TO ARM THE LIFT' : `ON-CHAIN SIGNAL · ${outcomeLabel}`}</i></div>
          </div>}

          {activeGame === 'baccarat' && <div className="modern-baccarat-scene">
             <button type="button" className={`modern-baccarat-side ${arcadeChoice === 0 ? 'is-picked' : ''} ${outcome !== null ? 'is-revealed' : ''} ${outcome === 0 || outcome === 2 ? 'is-result' : ''}`} aria-label={`Player hand${outcome === null ? ' hidden until settlement' : ' revealed'}`} onClick={() => { setArcadeChoice(0); setLastSettlement(null); setArcadeReveal(null); setWagerConfirmed(false); }} disabled={isSubmitting}>
              <span className="modern-baccarat-side-label">PLAYER HAND</span>
              <div className="modern-baccarat-cards"><i>{outcome === null ? '·' : 'P'}</i><i>{outcome === null ? '·' : '✦'}</i></div>
              <strong>{outcome === null ? 'WAITING' : outcome === 0 ? 'WIN' : outcome === 2 ? 'TIE' : 'LOSS'}</strong>
              <small>{arcadeChoice === 0 ? 'YOUR CALL' : 'OPEN SIDE'}</small>
            </button>
            <div className={`modern-baccarat-center ${outcome !== null ? 'is-revealed' : ''}`}><span>DEALER TABLE / BACCARAT</span><div className="modern-baccarat-shoe" aria-hidden="true"><i /><i /><i /></div><strong>{baccaratResultLabel ?? (isSubmitting ? 'DEALING…' : 'DEAL')}</strong><small>{outcome === null ? 'CARD VALUES HIDDEN UNTIL VERIFIED' : 'ON-CHAIN HAND RESULT'}</small></div>
             <button type="button" className={`modern-baccarat-side ${arcadeChoice === 1 ? 'is-picked' : ''} ${outcome !== null ? 'is-revealed' : ''} ${outcome === 1 || outcome === 2 ? 'is-result' : ''}`} aria-label={`Banker hand${outcome === null ? ' hidden until settlement' : ' revealed'}`} onClick={() => { setArcadeChoice(1); setLastSettlement(null); setArcadeReveal(null); setWagerConfirmed(false); }} disabled={isSubmitting}>
              <span className="modern-baccarat-side-label">BANKER HAND</span>
              <div className="modern-baccarat-cards"><i>{outcome === null ? '·' : 'B'}</i><i>{outcome === null ? '·' : '✦'}</i></div>
              <strong>{outcome === null ? 'WAITING' : outcome === 1 ? 'WIN' : outcome === 2 ? 'TIE' : 'LOSS'}</strong>
              <small>{arcadeChoice === 1 ? 'YOUR CALL' : 'OPEN SIDE'}</small>
            </button>
          </div>}

          {housePackGameIds.includes(activeGame) && <section className={`house-pack-scene house-pack-scene-${activeGame}`} aria-label={`${activeOption.label} game table`}>
            <div className="house-pack-scene-heading"><span>{activeOption.label.toUpperCase()} / MAINNET CONTRACT</span><b>{outcome === null ? (isSubmitting ? 'RESOLVING' : 'WAGERS LOCKED') : 'MOVE VERIFIED'}</b></div>
            {activeGame === 'crash' && <div className="house-pack-crash-table">
              <div className="house-pack-crash-screen" data-testid="status-crash-confirmed-result"><small>{crashResultReady && resultWon ? 'AUTO CASH-OUT' : 'CRASH POINT'}</small><strong>{crashResultReady && outcome !== null ? `${(resultWon ? Number(selectedChoice) : 100 / outcome).toFixed(2)}×` : '—.——×'}</strong><span>{crashResultReady ? resultWon ? `TARGET ${selectedChoice}× CLEARED` : 'CRASHED BEFORE TARGET' : `TARGET ${selectedChoice}× · RESULT HIDDEN`}</span></div>
              <div className={`house-pack-crash-chart ${crashResultReady ? 'is-confirmed' : ''}`} data-testid="status-crash-line" role="img" aria-label={crashResultReady ? `Confirmed Crash line reached ${crashVisibleMultiplier?.toFixed(2)} times` : 'Crash line waiting for the confirmed on-chain result'}>
                <div className="house-pack-crash-chart__grid" aria-hidden="true"><i /><i /><i /><i /></div>
                <svg viewBox="0 0 100 70" preserveAspectRatio="none" aria-hidden="true">
                  <path pathLength="100" style={{ strokeDasharray: `${crashGraphProgress * 100} 100` }} d="M 4 64 C 18 63, 24 58, 34 55 S 51 45, 61 38 S 77 22, 94 7" />
                </svg>
                <span className="house-pack-crash-chart__cursor" style={{ left: `${8 + crashGraphProgress * 82}%`, top: `${82 - crashGraphProgress * 68}%` }} aria-hidden="true" />
                <small>{crashResultReady ? resultWon ? `VERIFIED CASH-OUT ${selectedChoice}×` : `VERIFIED CRASH ${outcome === null ? '' : (100 / outcome).toFixed(2)}×` : 'NO PREVIEW · SIGNED RESULT REQUIRED'}</small>
              </div>
            </div>}
            {activeGame === 'sicbo' && <div className="house-pack-dice-table">
              <div className="house-pack-dice-cube">SIC</div><div className="house-pack-dice-cube">BO</div><div className="house-pack-dice-cube">3D</div>
              <strong>{sicBoResult ? `TOTAL ${sicBoResult.total}` : 'THREE DICE'}</strong><span>{sicBoResult ? `${sicBoResult.dice.join(' · ')} / ${outcomeLabel}` : 'Exact dice appear after a confirmed reveal'}</span>
            </div>}
            {activeGame === 'craps' && <div className="house-pack-craps-table">
              <div><small>COME-OUT</small><strong>{outcome === null ? '—' : Math.floor(outcome / 100)}</strong></div>
              <span className="house-pack-craps-point">PASS LINE</span>
              <div><small>FINAL ROLL</small><strong>{outcome === null ? '—' : outcome % 100}</strong></div>
              <p>Point-roll sequence is capped at 32 rolls in the contract.</p>
            </div>}
            {(activeGame === 'casinoWar' || activeGame === 'dragonTiger') && <div className="house-pack-duel-table">
              <div className={`house-pack-card ${arcadeChoice === 0 ? 'is-picked' : ''}`}><small>{activeGame === 'casinoWar' ? 'PLAYER' : 'DRAGON'}</small><strong>{outcome === null ? '??' : playingCardLabel(Math.floor(outcome / 100))}</strong></div>
              <span className="house-pack-duel-vs">VS</span>
              <div className={`house-pack-card ${arcadeChoice === 1 ? 'is-picked' : ''}`}><small>{activeGame === 'casinoWar' ? 'HOUSE' : 'TIGER'}</small><strong>{outcome === null ? '??' : playingCardLabel(outcome % 100)}</strong></div>
              <p>{outcome === null ? 'Ranks stay hidden until the confirmed reveal.' : outcomeLabel}</p>
            </div>}
            {activeGame === 'darts' && <div className="house-pack-grid-table house-pack-grid-darts">
              {choices.map((choice, index) => <div key={choice} className={`${arcadeChoice === index ? 'is-picked' : ''} ${outcome === index ? 'is-result' : ''}`}>
                <span>{['◎', '20', '19', '◌'][index]}</span><small>{choice}</small>
              </div>)}
            </div>}
            {activeGame === 'threeDoors' && <div className="house-pack-doors">
              {choices.map((choice, index) => <div key={choice} className={`${arcadeChoice === index ? 'is-picked' : ''} ${outcome === index ? 'is-prize' : ''}`}>
                <span>{outcome === index ? '✦' : String.fromCharCode(65 + index)}</span><b>{outcome === null ? choice : outcome === index ? 'PRIZE' : 'BUST'}</b>
              </div>)}
            </div>}
            {activeGame === 'teddyPicker' && <div className="house-pack-capsules">
              {choices.map((choice, index) => <div key={choice} className={arcadeChoice === index ? 'is-picked' : ''}>
                <span className="house-pack-capsule"><i>J</i></span><b>{choice}</b>
              </div>)}
              <div className="house-pack-prize-map" aria-label="Published token prize tiers">
                {[['EMPTY', '35%', '0×'], ['STANDARD', '30%', '1×'], ['RARE', '20%', '1.5×'], ['PREMIUM', '10%', '2×'], ['LEGENDARY', '5%', '3×']].map(([tier, chance, payout]) =>
                  <div key={tier}><small>{tier}</small><b>{payout}</b><span>{chance}</span></div>)}
              </div>
              <p>{outcome === null ? 'Token gross return · same fixed odds for every capsule lane · fee is separate.' : outcomeLabel}</p>
            </div>}
            {activeGame === 'duckRace' && <div className={`house-pack-duck-race ${isSubmitting ? 'is-racing' : ''}`}>
              {choices.map((choice, index) => <div key={choice} className={`house-pack-duck-lane ${arcadeChoice === index ? 'is-picked' : ''} ${outcome === index ? 'is-winner' : ''}`}>
                <span>{choice}</span><i className="house-pack-duck">🦆</i><b>{outcome === index ? 'WINNER' : outcome === null ? 'READY' : 'FINISHED'}</b>
              </div>)}
              <p>{outcome === null ? 'Four equally likely lanes · select your winner before signing.' : outcomeLabel}</p>
            </div>}
          </section>}

            <div className="modern-arcade-picker" aria-label={`${activeOption.label} controls`}>
                {activeGame !== 'coinflip' && activeGame !== 'rps' && activeGame !== 'mines' && activeGame !== 'keno' && activeGame !== 'tower' && activeGame !== 'baccarat' && choices.map((choice, index) => <button key={choice} type="button" className={arcadeChoice === index ? 'is-active' : ''} aria-pressed={arcadeChoice === index} onClick={() => { setArcadeChoice(index); setLastSettlement(null); setArcadeReveal(null); setWagerConfirmed(false); }} disabled={isSubmitting}>{choice}</button>)}
          </div>
           {settlement && <div className={`modern-arcade-result-card ${resultPush ? 'is-push' : resultWon ? 'is-win' : 'is-loss'}`} data-testid={`casino-result-review-${activeGame}`} aria-live="polite">
             <div className="modern-arcade-result-card-head">
               <div><span>ROUND RESULT / MOVE VERIFIED</span><strong>{resultPush ? 'PUSH · STAKE RETURNED' : resultWon ? 'YOU WON' : 'ROUND LOST'}</strong></div>
               <span className="modern-arcade-result-outcome">{outcomeLabel}</span>
             </div>
             <p>{arcadeResultExplanation(activeGame, arcadeChoice, selectedChoice, outcome ?? 0, resultWon, resultPayout ?? 0n, resultStake ?? 0n)}</p>
             <div className="modern-arcade-result-card-footer">
               <span><small>GROSS RETURN</small><b>{resultPayout === null ? '—' : `${formatTokenAmount(resultPayout, assetDecimals, 6)} ${assetLabel}`}</b></span>
               <span><small>WALLET NET</small><b className={resultWon ? 'is-positive' : resultPush ? 'is-push' : 'is-negative'}>{resultPayout === null || resultStake === null ? '—' : `${formatSignedTokenAmount(resultPayout - resultStake, assetDecimals, 6)} ${assetLabel}`}</b></span>
               <button type="button" className="modern-arcade-payout-button" onClick={() => setWinCelebrationOpen(true)}>Open payout breakdown <ArrowLeft size={13} className="rotate-180" /></button>
             </div>
           </div>}
            <div className="modern-stage-footer"><span>{settlement ? `${outcomeLabel} / VERIFIED` : reveal ? (reveal.phase === 'revealed' ? `${outcomeLabel} / REVEALED` : 'WAITING FOR RESULT REVEAL') : isSubmitting ? 'WAITING FOR MOVE' : housePackGameIds.includes(activeGame) ? 'LOCAL PRACTICE / MAINNET LOCKED' : 'READY TO PLAY'}</span><b>{housePackGameIds.includes(activeGame) ? 'PRACTICE IS LOCAL · NO WALLET ACTION' : 'ON-CHAIN OUTCOME · FIXED 2.5% FEE'}</b></div>
        </div>
      );
    }

    return (
      <div className={`modern-game-stage modern-stage-plinko ${plinkoDropState === 'dropping' || isSubmitting ? 'is-in-flight' : ''}`}>
        {renderModernLiveHud()}
        <div className="modern-stage-copy">
          <span className="modern-eyebrow">05 / PLINKO</span>
          <h2>Drop into<br /><em>the dark.</em></h2>
          <p>Pick your risk lane, then release the ball through the live board.</p>
           <span className="modern-stage-rule">{modernRoomRules.plinko}</span>
        </div>
         <div className="modern-plinko-scene">
           <div className="modern-scene-sigil modern-scene-sigil-plinko" aria-hidden="true">DROP</div>
          <div className="modern-plinko-banner"><span>RISK BOARD</span><strong>{plinkoRiskLabels[plinkoRisk]} LANE</strong><small>DROP / BOUNCE / VERIFY</small></div>
          <div className="modern-plinko-board">
            {Array.from({ length: 28 }, (_, index) => <i key={index} />)}
             {(plinkoDropState === 'dropping' || plinkoOutcome !== null) && (
               <span
                 className={`modern-plinko-ball ${plinkoDropState === 'dropping' ? 'is-dropping' : 'is-settled'}`}
                 style={{ '--plinko-target-x': `${(((plinkoOutcome ?? plinkoFlightTarget ?? 4) + 0.5) / plinkoBins.length) * 100}%` } as CSSProperties}
                 aria-hidden="true"
               />
             )}
             <strong>{plinkoOutcome === null ? 'DROP' : plinkoMultiplierLabel(plinkoRisk, plinkoOutcome)}</strong>
          </div>
          <div className="modern-plinko-result" aria-live="polite">
            <span>LANDED PRIZE</span>
            <strong>{plinkoOutcome === null ? '—' : plinkoMultiplierLabel(plinkoRisk, plinkoOutcome)}</strong>
            <small>{plinkoOutcome === null ? 'AWAITING DROP' : `BIN ${plinkoOutcome + 1} / VERIFIED`}</small>
          </div>
           {lastSettlement?.game === 'plinko' && <div className={`modern-arcade-result-card modern-plinko-result-card ${plinkoSettlementTone(lastSettlement) === 'win' ? 'is-win' : plinkoSettlementTone(lastSettlement) === 'push' ? 'is-push' : 'is-loss'}`} data-testid="casino-result-review-plinko" aria-live="polite">
             <div className="modern-arcade-result-card-head">
               <div><span>ROUND RESULT / MOVE VERIFIED</span><strong>{plinkoSettlementTone(lastSettlement) === 'win' ? 'YOU WON' : plinkoSettlementTone(lastSettlement) === 'push' ? 'PUSH · STAKE RETURNED' : 'ROUND LOST'}</strong></div>
               <span className="modern-arcade-result-outcome">BIN {(lastSettlement.outcome % 10) + 1} · {plinkoMultiplierLabel(plinkoRisk, lastSettlement.outcome % 10)}</span>
             </div>
             <p> The ball landed in bin {(lastSettlement.outcome % 10) + 1} on the {plinkoRiskLabels[plinkoRisk].toLowerCase()} lane. The confirmed Move event returned {formatTokenAmount(lastSettlement.payout, assetDecimals, 6)} {assetLabel}; wallet net is {formatSignedTokenAmount(lastSettlement.payout - lastSettlement.stake, assetDecimals, 6)} {assetLabel}.</p>
             <div className="modern-arcade-result-card-footer">
               <span><small>GROSS RETURN</small><b>{formatTokenAmount(lastSettlement.payout, assetDecimals, 6)} {assetLabel}</b></span>
               <span><small>WALLET NET</small><b className={plinkoSettlementTone(lastSettlement) === 'win' ? 'is-positive' : plinkoSettlementTone(lastSettlement) === 'push' ? 'is-push' : 'is-negative'}>{formatSignedTokenAmount(lastSettlement.payout - lastSettlement.stake, assetDecimals, 6)} {assetLabel}</b></span>
               <button type="button" className="modern-arcade-payout-button" onClick={() => setWinCelebrationOpen(true)}>Open payout breakdown <ArrowLeft size={13} className="rotate-180" /></button>
             </div>
           </div>}
          <div className="modern-plinko-payouts" aria-label="Plinko prize map">
            <div className="modern-plinko-payout-heading"><span>PRIZE MAP</span><b>{plinkoRiskLabels[plinkoRisk]} RISK</b></div>
              <div className="modern-plinko-payout-grid">{plinkoBins.map((bin) => <span key={bin} className={plinkoOutcome === bin ? 'is-hit' : ''}><b>{plinkoMultiplierLabel(plinkoRisk, bin)}</b><small>BIN {bin + 1}</small></span>)}</div>
             <p className="modern-plinko-payout-note">GROSS RETURN MAP · shown before drop. A 5.00× result returns 5× the stake; net profit is the return minus the stake and the separate 2.5% fee.</p>
          </div>
        </div>
        <div className="modern-risk-picker" aria-label="Plinko risk">
           {(['low', 'medium', 'high'] as PlinkoRisk[]).map((risk) => <button key={risk} type="button" className={plinkoRisk === risk ? 'is-active' : ''} onClick={() => { setPlinkoRisk(risk); setPlinkoOutcome(null); setPlinkoFlightTarget(null); setPlinkoDropState('ready'); setLastSettlement(null); setWagerConfirmed(false); }} disabled={isSubmitting}>{risk.toUpperCase()}</button>)}
        </div>
        <div className="modern-stage-footer"><span>{plinkoDropState === 'dropping' ? 'BALL IN MOTION' : plinkoOutcome === null ? 'READY TO DROP' : 'RESULT VERIFIED'}</span><b>{plinkoRiskLabels[plinkoRisk]} RISK</b></div>
      </div>
    );
  };

  const selectModernGame = (game: (typeof availableGameOptions)[number]) => {
    const blackjackCanSwitch = !blackjackSession || blackjackPhase === 'settled';
    if (isSubmitting || !blackjackCanSwitch) return;
    if (blackjackSession || blackjackPhase === 'settled') resetBlackjackHand();

    setPracticeGameId(null);
    setSelectedSharedRoom(null);
    setActiveGame(game.id);
    setArcadeChoice(0);
    setArcadeReveal(null);
    if (!payoutClaim) setLastSettlement(null);
    setWagerConfirmed(false);
    setNotice(payoutClaim
      ? 'A payout claim is ready. Claim it before starting another round.'
      : game.id === 'bingo' && paidBingoLocked
        ? `Paid JASON Bingo stays locked until its package, ABI, House, keeper, and wallet-preview checks pass: ${paidBingoReleaseChecks.join(', ') || 'explicit release approval'}.`
      : housePackGameIds.includes(game.id) && !casinoConfig.houseGamesEnabled
        ? `Mainnet game selected. Wagers remain locked; remaining release checks: ${houseGamesPendingReleaseChecks(casinoConfig).join(', ') || 'separate browser approval'}.`
        : `Table selected. Review the live limit and confirm your real ${assetLabel} wager.`);

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.querySelector('.casino-modern-room')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    });
  };

  const openPracticeGame = (gameId: PracticeGameId) => {
    const blackjackCanSwitch = !blackjackSession || blackjackPhase === 'settled';
    if (isSubmitting || !blackjackCanSwitch) return;
    if (blackjackSession || blackjackPhase === 'settled') resetBlackjackHand();
    setSelectedSharedRoom(null);
    setPracticeGameId(gameId);
    setNotice('Local practice only. No wallet, tokens, wagers, or on-chain randomness are used.');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.getElementById('floor')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    });
  };

  const selectSharedRoom = (room: 'horse' | 'tic') => {
    const blackjackCanSwitch = !blackjackSession || blackjackPhase === 'settled';
    if (isSubmitting || !blackjackCanSwitch) return;
    if (blackjackSession || blackjackPhase === 'settled') resetBlackjackHand();
    setPracticeGameId(null);
    setSelectedSharedRoom(room);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.getElementById('floor')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    });
  };

  const renderModernCasino = () => (
    <main className="casino-modern-page" data-testid="casino-modern-page">
      {winCelebrationOpen && lastSettlement && <div className={`casino-payout-celebration ${lastSettlement.payout > 0n ? 'is-cash-out' : 'is-loss'}`} role="dialog" aria-modal="true" aria-labelledby="casino-payout-title">
        <div className="casino-payout-card">
          <button type="button" className="casino-payout-close" onClick={() => setWinCelebrationOpen(false)} aria-label="Close payout celebration"><X size={18} /></button>
           <div className="casino-payout-layout">
            <div className="casino-payout-art-wrap"><img className="casino-payout-mark" src={`${import.meta.env.BASE_URL}suibets-royale-logo.png`} alt="SuiBets Royale logo" /><strong className="casino-payout-art-amount">{lastSettlement.payout > 0n ? '+' : ''}{formatTokenAmount(lastSettlement.payout, lastSettlement.asset === 'jason' ? 6 : 9, 6)} <small>{displayTokenSymbol(lastSettlement.asset === 'jason' ? 'JASON' : 'SUI')}</small></strong></div>
                <div className="casino-payout-summary"><span className="casino-payout-eyebrow mono">MOVE VERIFIED / {availableGameOptions.find((game) => game.id === lastSettlement.game)?.label || 'CASINO'}</span><strong id="casino-payout-title">{settlementHeadline(lastSettlement)}</strong><p>{settlementOutcomeLabel(lastSettlement)}. Gross return {formatTokenAmount(lastSettlement.payout, lastSettlement.asset === 'jason' ? 6 : 9, 6)} {displayTokenSymbol(lastSettlement.asset === 'jason' ? 'JASON' : 'SUI')} against a {formatTokenAmount(lastSettlement.stake, lastSettlement.asset === 'jason' ? 6 : 9, 6)} stake. {payoutClaim ? 'The winning balance is held in a separate claim object until you approve the payout.' : 'The wallet change below is the confirmed result of this round.'}</p>{payoutClaim && <button type="button" className="casino-payout-continue" disabled={isSubmitting} onClick={() => void claimPayout()}>{isSubmitting ? 'Waiting for wallet' : `Claim ${formatTokenAmount(payoutClaim.amount, payoutClaim.asset === 'jason' ? 6 : 9, 6)} ${displayTokenSymbol(payoutClaim.asset === 'jason' ? 'JASON' : 'SUI')}`} <Check size={15} /></button>}<button type="button" className="casino-payout-continue" onClick={() => setWinCelebrationOpen(false)}>Continue <Check size={15} /></button></div>
          </div>
        </div>
      </div>}
      <header className="casino-modern-header">
         <a href={import.meta.env.BASE_URL} className="casino-modern-brand" data-testid="link-casino-home"><img className="casino-modern-logo" src={`${import.meta.env.BASE_URL}suibets-royale-logo.png`} alt="SuiBets Royale logo" /><span><b>SuiBets Royale</b><small>CASINO / SUI</small></span></a>
        <nav className="casino-modern-nav" aria-label="Casino sections"><a href="#slot-rooms">Slots</a><a href="#games">Games</a><a href="#games">Practice rooms</a><a href="#floor">Live floor</a><a href="#dashboard">My plays</a><a href="#leaderboard">Leaderboard</a><Link href="/fairness">Fairness</Link></nav>
        <div className="casino-modern-wallet">{account && <span><small>{assetLabel} BALANCE</small><b>{walletBalanceLabel}</b></span>}{account ? <button type="button" onClick={() => void changeWallet()} data-testid="button-casino-change-wallet"><WalletCards size={15} /> Change</button> : <button type="button" onClick={openWalletPicker} data-testid="button-casino-connect"><WalletCards size={15} /> Connect wallet</button>}<ConnectModal key={walletModalNonce} ref={(element) => { walletModalRef.current = element; }} open={walletPickerOpen && !account} /></div>
      </header>
       <div className="casino-modern-ticker"><span><i /> {casinoConfig.network || 'OFFLINE'}</span><span>{casinoRailPaused ? 'BROWSER WAGERS PAUSED' : `HOUSE ${activeHousePaused ? 'PAUSED' : 'LIVE'}`}</span><span>ROUND {houseStatus?.round.toString() || '—'}</span><span>2.5% FEE</span></div>
      <section className="casino-modern-hero">
         <div className="casino-modern-hero-copy"><span className="modern-eyebrow">SUIBETS ROYALE / PRIVATE FLOOR</span><h1>PLAY<br /><em>AFTER DARK.</em></h1><p>On-chain rooms. One round at a time. Built for the Sui night shift.</p><a href="#games" className="modern-primary-cta">Enter the floor <ArrowLeft size={16} className="rotate-180" /></a></div>
          <div className="casino-modern-hero-art"><div className="modern-hero-orbit" /><div className="modern-hero-emblem"><img src={`${import.meta.env.BASE_URL}suibets-royale-logo.png`} alt="SuiBets Royale logo" /><i /></div><span className="modern-hero-tag">THE HOUSE<br /><b>{casinoRailPaused ? 'WAGERS PAUSED' : 'IS ONLINE'}</b></span></div>
        <div className="casino-modern-hero-stats"><span><small>NETWORK</small><b>{casinoConfig.network || 'OFFLINE'}</b></span><span><small>ROUND</small><b>{houseStatus?.round.toString() || '—'}</b></span><span><small>VAULT</small><b>{houseStatus ? `${formatTokenAmount(houseStatus.vaultMist, assetDecimals, 2)} ${assetLabel}` : '—'}</b></span></div>
      </section>
      <section id="slot-rooms" className="casino-slot-collection" aria-labelledby="casino-slot-collection-title">
        <div className="casino-slot-collection-heading">
          <div>
            <span className="modern-eyebrow">SUIBETS ROYALE / FIVE REEL WORLDS</span>
            <h2 id="casino-slot-collection-title">Choose your<br /><em>slot room.</em></h2>
          </div>
          <p>Five distinct worlds, one verified spin at a time. Select a room to open its reels.</p>
        </div>
        <div className="casino-slot-collection-rule" aria-hidden="true"><span /></div>
        <div className="casino-slot-room-grid">
          {slotRooms.map((room) => (
            <Link
              key={room.id}
              href={`/casino/slots?game=${room.id}`}
              className="casino-slot-room"
              style={{ '--slot-room-accent': room.accent } as CSSProperties}
              aria-label={`${room.title}: ${room.feature}. Open slot room.`}
            >
              <span className="casino-slot-room-top"><small>{room.subtitle}</small><span aria-hidden="true"><ArrowLeft size={13} className="rotate-180" /></span></span>
              <span className="casino-slot-room-artwork" aria-hidden="true">
                <img src={room.artwork} alt="" draggable="false" />
                <span />
              </span>
              <span className="casino-slot-room-title">{room.title}</span>
              <span className="casino-slot-room-feature">{room.feature}</span>
              <span className="casino-slot-room-tagline">{room.tagline}</span>
            </Link>
          ))}
        </div>
        <div className="casino-slot-collection-footer" aria-hidden="true">
          <span>SELECT YOUR ROOM</span>
          <span className="casino-slot-collection-footer-mark" />
          <span>JASON / SUI</span>
        </div>
      </section>
       <section id="games" className="casino-modern-games">
         <div className="casino-modern-section-heading">
           <div>
             <span className="modern-eyebrow">THE CASINO FLOOR</span>
             <h2>Find your<br /><em>table.</em></h2>
           </div>
           <div className="casino-modern-section-copy">
             <p>Pick a room, set your stake, and let the House deal the next verified move.</p>
             <div className="casino-modern-category-rail" aria-label="Game categories">
               <span className="is-active">ALL GAMES</span>
               <span>ORIGINALS</span>
               <span>TABLE GAMES</span>
               <span>HIGH VOLATILITY</span>
             </div>
           </div>
         </div>
         <div className="casino-modern-game-toolbar">
            <span><b>{availableGameOptions.length + sharedRoomOptions.length + hiddenPracticeOptions.length}</b> ROOMS LISTED</span>
           <span className="casino-modern-toolbar-live"><i /> {casinoRailPaused ? 'BROWSER WAGERS PAUSED' : `HOUSE STATUS / ${activeHousePaused ? 'PAUSED' : 'LIVE'}`}</span>
           <span>SWIPE TO EXPLORE</span>
         </div>
        <div className="casino-modern-game-grid">
          {availableGameOptions.map((game, index) => {
            const Icon = game.icon;
            const active = !selectedSharedRoom && activeGame === game.id;
            const packLocked = game.id === 'bingo'
              ? paidBingoLocked
              : housePackGameIds.includes(game.id) && !casinoConfig.houseGamesEnabled;
            const pendingReleaseChecks = game.id === 'bingo'
              ? paidBingoReleaseChecks
              : packLocked ? houseGamesPendingReleaseChecks(casinoConfig) : [];
            const cardStatus = packLocked ? 'LOCKED' : casinoRailPaused ? 'WAGERS PAUSED' : 'OPEN';
            return (
              <button
                type="button"
                key={game.id}
                onClick={() => selectModernGame(game)}
                className={`casino-modern-game-card modern-game-card-${game.id} ${active ? 'is-active' : ''} ${game.id === 'poker' ? 'is-poker' : ''}`}
                data-testid={`button-casino-game-${game.id}`}
                aria-label={packLocked
                  ? `${game.label} locked. Release checks still required: ${pendingReleaseChecks.join(', ')}.`
                  : casinoRailPaused
                    ? `${game.label} selected for preview. Browser wagering is paused.`
                    : `Open ${game.label}`}
              >
                <img src={houseGameArtwork[game.id] || `${import.meta.env.BASE_URL}${game.art}`} alt={`${game.label} game artwork`} loading="lazy" draggable="false" />
                <span className="modern-card-number">{String(index + 1).padStart(2, '0')}</span>
                <span className="modern-card-icon"><Icon size={17} /></span>
                <span className="modern-card-info">
                  <small>{game.kicker.split(' / ')[1] || game.kicker}</small>
                  <strong>{game.label}</strong>
                  <em>{cardStatus} <ArrowLeft size={13} className="rotate-180" /></em>
                  {packLocked && <span className="modern-card-lock-reason">Release checks: {pendingReleaseChecks.join(', ')}</span>}
                </span>
              </button>
            );
          })}
          {sharedRoomOptions.map((shared, index) => {
            const Icon = shared.icon;
            const active = selectedSharedRoom === shared.room;
            return (
              <button
                type="button"
                key={shared.id}
                onClick={() => selectSharedRoom(shared.room)}
                className={`casino-modern-game-card casino-modern-shared-game-card modern-game-card-${shared.id} ${active ? 'is-active' : ''}`}
                data-testid={`button-casino-game-${shared.id}`}
                aria-pressed={active}
                aria-label={`Select ${shared.label}. Opens shared room details; any action remains subject to its existing wallet and package gates.`}
              >
                <span className="modern-shared-card-mark" aria-hidden="true"><Icon size={52} strokeWidth={1.25} /></span>
                <span className="modern-card-number">{String(availableGameOptions.length + index + 1).padStart(2, '0')}</span>
                <span className="modern-card-icon"><Icon size={17} /></span>
                <span className="modern-card-info">
                  <small>{shared.kicker}</small>
                  <strong>{shared.label}</strong>
                  <em>{casinoConfig.sharedGamesEnabled && !casinoRailPaused ? 'ROOM STATE LIVE' : 'WAGERS LOCKED'} <ArrowLeft size={13} className="rotate-180" /></em>
                </span>
              </button>
            );
          })}
          {hiddenPracticeOptions.map((game, index) => {
            const Icon = game.icon;
            const active = practiceGameId === game.id;
            return (
              <button
                type="button"
                key={game.id}
                onClick={() => openPracticeGame(game.id)}
                className={`casino-modern-game-card modern-game-card-${game.id} ${active ? 'is-active' : ''} is-practice-only`}
                data-testid={`button-casino-game-${game.id}`}
                aria-pressed={active}
                aria-label={`${game.label}, local practice only. Open the local practice room.`}
              >
                <img src={game.art} alt={`${game.label} game artwork`} loading="lazy" draggable="false" />
                <span className="modern-card-number">{String(availableGameOptions.length + sharedRoomOptions.length + index + 1).padStart(2, '0')}</span>
                <span className="modern-card-icon"><Icon size={17} /></span>
                <span className="modern-card-info">
                  <small>{game.kicker}</small>
                  <strong>{game.label}</strong>
                  <em>LOCAL PRACTICE <ArrowLeft size={13} className="rotate-180" /></em>
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <section id="floor" className="casino-modern-floor">
        <div className="casino-modern-floor-head"><div><span className="modern-eyebrow">LIVE ROOM / {practiceGameId ? 'LOCAL PRACTICE' : selectedSharedRoom ? 'SHARED TABLES' : activeOption.label}</span><h2>{practiceGameId ? practiceGameLabel(practiceGameId) : selectedSharedRoom === 'horse' ? 'Horse-Race Pools' : selectedSharedRoom === 'tic' ? 'Tic-Tac-Toe' : activeOption.label}</h2></div><span className={`modern-room-status ${practiceGameId || selectedSharedRoom ? 'pending' : wagerState.toLowerCase()}`}><i /> {practiceGameId ? 'PRACTICE ONLY' : selectedSharedRoom ? 'SHARED ROOM' : wagerState}</span></div>
        <div className={`casino-modern-room ${practiceGameId ? 'casino-modern-room-practice' : ''} ${selectedSharedRoom ? 'casino-modern-room-shared' : ''} ${activeGame === 'bingo' ? 'casino-modern-room-bingo' : ''}`}>
          {practiceGameId ? (
            <PracticeGamePack gameId={practiceGameId} onClose={() => setPracticeGameId(null)} />
          ) : selectedSharedRoom ? (
            <div className="casino-modern-stage casino-modern-stage-shared">
              <SharedGamesRoom room={selectedSharedRoom} />
            </div>
          ) : <>
          <div className="casino-modern-stage">{renderModernGameStage()}</div>
          {activeGame !== 'bingo' && <aside className="casino-modern-wager">
            <div className="modern-wager-head"><span className="modern-eyebrow">WAGER CONTROL</span><h3>Set your stake.</h3><div><span>{assetLabel}</span><span>{activeOption.risk}</span></div></div>
           {activeGame !== 'poker' && !(activeGame === 'blackjack' && (blackjackSession || (assetIsJason && jasonTableV2Enabled))) && (
             <div
               className={`modern-approval-guide ${walletApprovalStep ? `is-${walletApprovalStep}` : ''}`}
               role="status"
               aria-live="polite"
               data-testid="wallet-approval-guide"
             >
               <span className="modern-approval-guide-label">WALLET APPROVALS</span>
               <strong>
                 {walletApprovalStep === 'reveal'
                   ? 'First approval confirmed — wait for the reveal request'
                   : walletApprovalStep === 'payout'
                     ? 'Round verified — approve the payout claim'
                     : walletApprovalStep === 'round'
                       ? 'Approve the round transaction in your wallet'
                       : casinoConfig.claimablePlayEnabled
                         ? 'One approval settles this round'
                         : 'This round uses two wallet approvals'}
               </strong>
               <p>
                 {walletApprovalStep === 'reveal'
                    ? 'Approve the follow-up reveal to settle this round. If the page refreshes, reconnect this wallet and use Reveal & settle below.'
                   : walletApprovalStep === 'payout'
                     ? 'The result is already verified. Review and approve this separate claim to transfer the payout to your wallet.'
                     : walletApprovalStep === 'round'
                       ? casinoConfig.claimablePlayEnabled
                         ? 'Keep this page open while the round is verified. A win may require a separate payout-claim approval.'
                          : 'This first approval locks the stake. After it confirms, approve the reveal. If the page refreshes, reconnect this wallet to recover the pending round.'
                       : casinoConfig.claimablePlayEnabled
                         ? 'Approve the round once, then keep this page open until its result is verified. A win may require a separate payout claim.'
                          : 'Approve the stake lock, then approve the reveal. A win may require a separate payout claim. Pending rounds can be recovered after a refresh.'}
               </p>
             </div>
           )}
            {(pendingCasinoCommitments.length > 0 || pendingCommitmentError || (account && pendingCommitmentLoading)) && (
              <section className="modern-pending-commitments" role="status" aria-live="polite" data-testid="pending-casino-commitments">
                <div className="modern-pending-commitments-head">
                  <strong>{pendingCommitmentError ? 'ROUND STATUS NEEDS A RETRY' : 'UNSETTLED ROUND — ACTION REQUIRED'}</strong>
                  <button type="button" disabled={pendingCommitmentLoading || isSubmitting} onClick={() => void refreshPendingCasinoCommitments()}>
                    {pendingCommitmentLoading ? 'Checking…' : 'Refresh'}
                  </button>
                </div>
                {pendingCommitmentError
                  ? <p>The network could not check your wallet. New wagers stay locked until your pending rounds are checked. {pendingCommitmentError}</p>
                  : pendingCommitmentLoading && !pendingCasinoCommitments.length
                    ? <p>Checking your wallet for a stake already locked by an earlier approval. Keep this page open; a slow network will not clear the round.</p>
                    : <p>Finish this round before placing another wager. The commitment is saved in this browser and recovered from your wallet on-chain after a refresh.</p>}
                {pendingCasinoCommitments.map((commitment) => {
                  const decimals = commitment.asset === 'jason' ? 6 : 9;
                  const label = gameOptions.find((option) => option.id === commitment.game)?.label || commitment.game;
                  const revealIsSubmitted = Boolean(
                    pendingCommitmentIntent?.commitmentId
                    && commitment.id
                    && sameSuiAddress(pendingCommitmentIntent.commitmentId, commitment.id)
                    && pendingCommitmentIntent.revealDigest,
                  );
                  return (
                    <div className="modern-pending-commitment" key={commitment.id || 'pending-commit-check'}>
                      <div>
                        <b>{label} / {formatTokenAmount(commitment.stake, decimals, 6)} {commitment.asset.toUpperCase()}</b>
                        <small>{commitment.id ? `COMMITMENT ${shortenAddress(commitment.id)}` : commitment.digest ? `STAKE TRANSACTION ${commitment.digest.slice(0, 10)}…` : 'WAITING FOR THE WALLET TRANSACTION TO APPEAR ON-CHAIN'}</small>
                      </div>
                      {commitment.id ? (
                        <button
                          type="button"
                          disabled={isSubmitting || (casinoWalletPreviewPlayPaused && !revealIsSubmitted)}
                          onClick={() => void settlePendingCasinoCommitment(commitment)}
                        >
                          {isSubmitting
                            ? 'Checking…'
                            : revealIsSubmitted
                              ? 'Check reveal status'
                              : casinoWalletPreviewPlayPaused
                                ? 'Reveal paused'
                                : 'Reveal & settle'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={pendingCommitmentLoading || Boolean(commitment.digest)}
                          onClick={() => {
                            if (!pendingCommitmentIntent || !account?.address || !casinoConfig.network) return;
                            const confirmedNoApproval = window.confirm(
                              'Only clear this recovery notice if you did not approve the first stake transaction in your wallet. If you approved it, keep this notice and continue refreshing until the commitment appears.',
                            );
                            if (!confirmedNoApproval) return;
                            window.localStorage.removeItem(casinoCommitmentStorageKey(casinoConfig.network, casinoConfig.packageId, account.address));
                            setPendingCommitmentIntent(null);
                            setPendingCasinoCommitments([]);
                            setNotice('Recovery notice cleared. No on-chain commitment was found during the last check.');
                          }}
                        >
                          {commitment.digest ? 'Waiting for chain' : 'Clear if never approved'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </section>
            )}
             {plinkoCapMismatch && <p className="modern-cap-warning" role="alert">PLINKO PAUSED: the live House cap is {houseStatus?.maxPayoutBps.toString()} bps, below the advertised 5.00× edge bin. Wagering stays locked until the authorized House limit is raised; no winning result will be silently capped.</p>}
            {activeGame === 'blackjack' && assetIsJason && jasonTableV2Enabled && <div className="modern-table-note">Stake control is on the live table.<button type="button" onClick={openJasonLobbyControls}>Jump to table <ArrowLeft size={14} className="rotate-180" /></button></div>}
            {!(activeGame === 'blackjack' && assetIsJason && jasonTableV2Enabled) && <>
              <label className="modern-stake-field"><small>AMOUNT / {assetLabel}</small><div><input type="number" min={houseStatus ? formatTokenAmount(houseStatus.minBet, assetDecimals, assetDecimals) : undefined} max={houseStatus ? formatTokenAmount(houseStatus.maxBet, assetDecimals, assetDecimals) : undefined} step={assetIsJason ? '0.000001' : '0.001'} value={stake} disabled={isSubmitting || (activeGame === 'blackjack' && !!blackjackSession && blackjackPhase === 'active')} onChange={(event) => { setStake(event.target.value); setWagerConfirmed(false); }} /><b>{assetLabel}</b></div></label>
              <div className="modern-stake-limits"><span>MIN {houseStatus ? formatTokenAmount(houseStatus.minBet, assetDecimals) : '—'}</span><span>MAX {houseStatus ? formatTokenAmount(houseStatus.maxBet, assetDecimals) : '—'}</span></div>
              <div className="modern-stake-presets">{stakePresets.map((preset) => <button key={preset.value} type="button" disabled={isSubmitting || (activeGame === 'blackjack' && !!blackjackSession && blackjackPhase === 'active')} onClick={() => { setStake(preset.value); setWagerConfirmed(false); }}>{preset.label}</button>)}</div>
              {tokenStake !== null && <p className="modern-exact-wager" data-testid="casino-exact-wager"><small>EXACT INPUT</small><strong>{formatTokenAmount(tokenStake, assetDecimals, 6)} {assetLabel}</strong></p>}
              {houseStatus && !activeHousePaused && <label className="modern-confirm"><input type="checkbox" checked={wagerConfirmed} disabled={bettingBlocked || isSubmitting || wagerOutsideLimits || (activeGame === 'blackjack' && !!blackjackSession && blackjackPhase === 'active')} onChange={(event) => setWagerConfirmed(event.target.checked)} /><span>I understand this is a real {assetLabel} wager with a 2.5% fee.</span></label>}
            </>}
            {activeGame === 'blackjack' && assetIsJason && jasonTableV2Enabled ? <button type="button" className="modern-sign-button" onClick={openJasonLobbyControls}>Create or join table <ArrowLeft size={15} className="rotate-180" /></button> : activeGame === 'blackjack' && blackjackSession ? <div className="modern-action-note">Use Hit / Stand on the table.</div> : activeGame === 'poker' ? <div className="modern-action-note">Use the shared table controls to fund a seat and sign each verified turn.</div> : <button type="button" disabled={isSubmitting || bettingBlocked || wagerOutsideLimits} onClick={() => void submitRound()} className="modern-sign-button">{isSubmitting ? 'Waiting for wallet' : bettingBlocked ? (bingoCardContractUnavailable ? 'Paid Bingo upgrade required' : housePackPaused ? housePackReleaseBlockLabel : houseGamePayoutCapMismatch ? 'House payout cap too low' : plinkoCapMismatch ? 'Plinko cap review required' : casinoRailPaused ? 'Settlement paused safely' : activeHousePaused ? 'House paused' : wagerReserveExceeded ? 'House reserve exceeded' : houseUnderfunded ? 'House underfunded' : 'Play unavailable') : tokenStake !== null ? `Review ${formatTokenAmount(tokenStake, assetDecimals, 6)} ${assetLabel}` : 'Review & sign'} <Zap size={16} /></button>}
            <p className={`modern-notice ${wagerState.toLowerCase()}`} role="status">{notice}</p>
              {lastSettlement && <div className="modern-settlement" data-testid="status-casino-settlement"><div><span>{blackjackSettlementLabel(lastSettlement)}</span><b>{availableGameOptions.find((game) => game.id === lastSettlement.game)?.label}</b></div><strong>{payoutClaim ? 'PAYOUT READY TO CLAIM' : `${formatSignedTokenAmount(lastSettlement.payout - lastSettlement.stake, lastSettlement.asset === 'jason' ? 6 : 9, 6)} ${settlementTokenSymbol(lastSettlement)}`}</strong>{payoutClaim && <div className="modern-payout-claim"><span>SEPARATE CLAIM / WALLET PREVIEW SAFE</span><b>{formatTokenAmount(payoutClaim.amount, payoutClaim.asset === 'jason' ? 6 : 9, 6)} {displayTokenSymbol(payoutClaim.asset === 'jason' ? 'JASON' : 'SUI')}</b><button type="button" disabled={isSubmitting} onClick={() => void claimPayout()}>{isSubmitting ? 'Waiting for wallet' : 'Claim payout'} <Check size={14} /></button></div>}<a href={`https://suivision.xyz/txblock/${lastSettlement.digest}`} target="_blank" rel="noreferrer">View on-chain proof <ArrowLeft size={13} className="rotate-180" /></a></div>}
          </aside>}
          </>}
        </div>
      </section>
       <section id="dashboard" className="casino-modern-dashboard">
         <div className="casino-modern-dashboard-head">
           <div><span className="modern-eyebrow">YOUR CASINO DASHBOARD / {assetLabel}</span><h2>Your plays.</h2><p>Recent settlement records are read directly from Sui events and link to their confirmed transactions.</p></div>
           <div className="casino-modern-dashboard-actions">
             <Link className="casino-modern-fairness-link" href="/fairness"><ShieldAlert size={13} /> VERIFY A ROUND <ArrowLeft size={12} className="rotate-180" /></Link>
             <span className="casino-modern-dashboard-status">{casinoRoundsLoading ? 'SYNCING' : casinoRoundsError ? 'SYNC ERROR' : account ? `${casinoRounds.length} ROUNDS` : 'CONNECT WALLET'}</span>
           </div>
         </div>
         {casinoRoundsError && <p className="casino-modern-dashboard-error">{casinoRoundsError}</p>}
         {!account && <p className="modern-empty-ledger">Connect the wallet used to play to load its persistent history.</p>}
         {account && !casinoRoundsLoading && !casinoRoundsError && !casinoRounds.length && <p className="modern-empty-ledger">No settled rounds for this wallet yet.</p>}
         {account && casinoRounds.length > 0 && <div className="casino-modern-history-list">
           {casinoRounds.map((round) => {
             const stakeAmount = BigInt(round.stake);
             const payoutAmount = BigInt(round.payout);
             const status = round.won ? 'WIN' : payoutAmount === stakeAmount ? 'PUSH' : 'LOSS';
             const gameLabel = gameOptions.find((game) => game.id === round.game)?.label || round.game.toUpperCase();
             return <article key={round.digest} className={`casino-modern-history-row is-${status.toLowerCase()}`}>
               <div className="casino-modern-history-result"><span>{status}</span><strong>{gameLabel}</strong><small>{new Date(round.createdAt).toLocaleString()}</small></div>
               <div><small>STAKE</small><b>{formatStoredTokenAmount(round.stake, assetDecimals)} {assetLabel}</b></div>
               <div><small>GROSS RETURN</small><b>{formatStoredTokenAmount(round.payout, assetDecimals)} {assetLabel}</b></div>
               <div><small>NET RESULT</small><b>{formatStoredSignedTokenAmount(round.net, assetDecimals)} {assetLabel}</b></div>
               <div><small>FEE</small><b>{formatStoredTokenAmount(round.fee, assetDecimals)} {assetLabel}</b></div>
               <a href={`https://suivision.xyz/txblock/${round.digest}`} target="_blank" rel="noreferrer">TX PROOF <ArrowLeft size={12} className="rotate-180" /></a>
             </article>;
           })}
         </div>}
       </section>
        <section id="leaderboard" className="casino-modern-ledger">
          <div>
            <span className="modern-eyebrow">RECENT VERIFIED ROUNDS / {assetLabel}</span>
            <h2>House ledger.</h2>
            <p>Ranked from recent settlement events emitted by the active package; this is not an all-time record.</p>
          </div>
          <div>
            {casinoLeaderboardError && <p className="modern-empty-ledger" role="alert">{casinoLeaderboardError}</p>}
            {casinoLeaderboardLoading && !casinoLeaderboard.length && <p className="modern-empty-ledger" role="status">Reading verified Sui settlement events…</p>}
            {!casinoLeaderboardLoading && !casinoLeaderboardError && !casinoLeaderboard.length && <p className="modern-empty-ledger">No verified settled rounds in the current chain window.</p>}
            {casinoLeaderboard.length > 0 && <div className="modern-ledger-list">{casinoLeaderboard.slice(0, 5).map((entry) => <div key={entry.playerAddress}><span>{String(entry.rank).padStart(2, '0')}</span><b>{shortenAddress(entry.playerAddress)}</b><small>{entry.wins} wins / {entry.gamesPlayed} games</small><strong>{formatStoredTokenAmount(entry.totalPayout, assetDecimals)} {assetLabel}</strong></div>)}</div>}
          </div>
        </section>
        <div className="casino-modern-vip-wrap">
          <RoyalVipPassport
            walletAddress={account?.address || null}
            network={casinoConfig.network || currentNetwork || 'Sui'}
            assetLabel={assetLabel}
            loading={casinoLeaderboardLoading}
            error={casinoLeaderboardError}
            member={currentLeaderboardMember ? {
              rank: currentLeaderboardMember.rank,
              gamesPlayed: currentLeaderboardMember.gamesPlayed,
              wins: currentLeaderboardMember.wins,
              winRate: currentLeaderboardMember.winRate,
              totalStaked: `${formatStoredTokenAmount(currentLeaderboardMember.totalStaked, assetDecimals)} ${assetLabel}`,
              totalPayout: `${formatStoredTokenAmount(currentLeaderboardMember.totalPayout, assetDecimals)} ${assetLabel}`,
              bestPayout: `${formatStoredTokenAmount(currentLeaderboardMember.bestPayout, assetDecimals)} ${assetLabel}`,
              lastPlayedAt: currentLeaderboardMember.lastPlayedAt,
            } : null}
            onConnect={openWalletPicker}
          />
        </div>
      <footer className="casino-modern-footer"><span>SUIBETS ROYALE / HOUSE RULES</span><small>Every round is signed on Sui.</small></footer>
    </main>
  );

  return renderModernCasino();

  /*
  return (
    <main className="casino-page min-h-[100dvh] text-[#f7f8ff]">
      {winCelebrationOpen && lastSettlement && <div className={`casino-payout-celebration ${lastSettlement.payout > 0n ? 'is-cash-out' : 'is-loss'}`} role="dialog" aria-modal="true" aria-labelledby="casino-payout-title">
        <div className="casino-payout-card">
          <div className="casino-payout-grid" />
          <button type="button" className="casino-payout-close" onClick={() => setWinCelebrationOpen(false)} aria-label="Close payout celebration"><X size={18} /></button>
          <div className="casino-payout-layout relative z-10">
            <div className="casino-payout-art-wrap">
              {lastSettlement.payout > 0n
                ? <img
                    className="casino-payout-art"
                    src={`${import.meta.env.BASE_URL}cash-out-art.png`}
                    alt="Verified JASON settlement artwork"
                    draggable="false"
                    onError={(event) => {
                      const fallbackArtwork = lastSettlement.game === 'plinko'
                        ? 'plinko-medium-risk-art.png'
                        : lastSettlement.game === 'blackjack'
                           ? 'jason-style-hero.png'
                          : 'casino-slot-art.png';
                      event.currentTarget.onerror = null;
                      event.currentTarget.src = `${import.meta.env.BASE_URL}${fallbackArtwork}`;
                      event.currentTarget.alt = `${lastSettlement.game} settlement artwork`;
                    }}
                  />
                : <div className="casino-payout-result-art" aria-hidden="true"><CircleDollarSign size={46} /><span>ROUND<br />SETTLED</span></div>}
              <strong className="casino-payout-art-amount" aria-label={`Gross payout ${formatTokenAmount(lastSettlement.payout, lastSettlement.asset === 'jason' ? 6 : 9, 6)} ${lastSettlement.asset === 'jason' ? 'JASON' : 'SUI'}`}>{lastSettlement.payout > 0n ? '+' : ''}{formatTokenAmount(lastSettlement.payout, lastSettlement.asset === 'jason' ? 6 : 9, 6)} <small>{lastSettlement.asset === 'jason' ? 'JASON' : 'SUI'}</small></strong>
              <span className="casino-payout-art-caption">{lastSettlement.payout > 0n ? 'GROSS PAYOUT / STAKE + WINNINGS' : 'NO PAYOUT / RESULT VERIFIED'}</span>
            </div>
            <div className="casino-payout-summary">
              <span className="casino-payout-eyebrow mono">SETTLEMENT / MOVE VERIFIED</span>
              <strong id="casino-payout-title">{settlementHeadline(lastSettlement)}</strong>
              <p>{availableGameOptions.find((game) => game.id === lastSettlement.game)?.label || 'Casino game'} completed on-chain. The wallet change below is the confirmed result of this round.</p>
              <div className="casino-payout-summary-grid">
                <span><small>STAKE SENT</small><b>−{formatTokenAmount(lastSettlement.stake, lastSettlement.asset === 'jason' ? 6 : 9, 6)} {lastSettlement.asset === 'jason' ? 'JASON' : 'SUI'}</b></span>
                <span><small>WALLET NET</small><b className={lastSettlement.payout >= lastSettlement.stake ? 'is-positive' : 'is-negative'}>{formatSignedTokenAmount(lastSettlement.payout - lastSettlement.stake, lastSettlement.asset === 'jason' ? 6 : 9, 6)} {lastSettlement.asset === 'jason' ? 'JASON' : 'SUI'}</b></span>
              </div>
              <button type="button" className="casino-payout-continue" onClick={() => setWinCelebrationOpen(false)}>{lastSettlement.payout > 0n ? 'Continue playing' : 'Close result'} <Check size={15} /></button>
            </div>
          </div>
        </div>
      </div>}
      <header className="border-b border-white/10 bg-[#070b20]/90 backdrop-blur-md">
        <div className="section-wrap flex min-h-[76px] items-center justify-between gap-5">
          <a href={import.meta.env.BASE_URL} className="flex items-center gap-3 text-[#f7f8ff]" data-testid="link-casino-home">
            <span className="grid h-10 w-10 place-items-center border border-[#ff2dbd] text-[#ff2dbd]"><ArrowLeft size={18} /></span>
            <span><span className="mono block text-[8px] text-[#67c7ff]">SuiBets Royale / Sui on-chain</span><span className="display text-3xl tracking-wide">SUIBETS CASINO</span></span>
          </a>
           <nav className="casino-top-nav" aria-label="Casino sections">
             <a href="#tables">Games</a>
             <a href="#leaderboard">Leaderboard</a>
             <a href="#jason-blackjack-lobby">Live tables</a>
           </nav>
          <div className="relative flex items-center gap-3">
             <div className="casino-wallet-summary hidden sm:block">
               <span className="casino-wallet-summary-label mono">BALANCE / {assetLabel}</span>
               <strong>{walletBalanceLabel}</strong>
               <span className="casino-wallet-summary-meta">{account ? walletLabel : `Wallet / ${casinoConfig.network || 'disabled'}`}</span>
             </div>
             {account ? <button type="button" onClick={() => void changeWallet()} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-casino-change-wallet"><WalletCards size={14} /> Change wallet</button> : <button type="button" onClick={openWalletPicker} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" data-testid="button-casino-connect"><WalletCards size={14} /> Connect Sui</button>}
             <ConnectModal key={walletModalNonce} ref={(element) => { walletModalRef.current = element; }} open={walletPickerOpen && !account} />
          </div>
        </div>
      </header>

      <div className="casino-scanline pointer-events-none fixed inset-x-0 top-0 z-20 h-px" />
      <div className="casino-live-rail" aria-label="Live casino status">
        <div className="section-wrap flex gap-2 overflow-x-auto py-2">
          <span className="casino-status-pill casino-status-pill-live"><i /> {casinoConfig.network || 'OFFLINE'}</span>
          <span className="casino-status-pill"><i className={activeHousePaused || casinoRailPaused ? 'is-warning' : ''} /> {casinoRailPaused ? 'BROWSER WAGERS PAUSED' : `HOUSE ${activeHousePaused ? 'PAUSED' : 'LIVE'}`}</span>
          <span className="casino-status-pill">ROUND {houseStatus?.round.toString() || '—'}</span>
          <span className="casino-status-pill">FEE 2.5%</span>
          <span className="casino-status-pill">STATE {wagerState}</span>
        </div>
      </div>
      <section className="casino-hero section-wrap grid gap-10 py-12 lg:grid-cols-[.78fr_1.22fr] lg:items-end lg:py-16">
        <div>
          <div className="flex flex-wrap items-center gap-3"><span className="casino-badge mono text-[9px] text-[#ffdf5d]"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ffdf5d]" /> Sui casino / {casinoConfig.network || 'disabled'}</span><span className="mono text-[9px] text-[#73878b]">Move settlement / secure randomness</span></div>
          <h1 className="display mt-6 text-[clamp(4rem,11vw,8.5rem)] leading-[.78] text-[#f7f8ff]">THE HOUSE<br /><span className="text-[#ff2dbd]">JUST PULLED UP.</span></h1>
          <p className="mt-7 max-w-xl text-base leading-relaxed text-[#b4bdbe] sm:text-lg">The selected House owns a dedicated {assetLabel} vault, validates every live wager, reserves the worst-case payout before accepting it, generates the outcome on-chain, and emits a public audit event for every round.</p>
          <div className="mt-8 flex flex-wrap gap-3"><a href="#tables" className="lime-button inline-flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]">Enter the tables <Zap size={16} /></a><a href={`${import.meta.env.BASE_URL}missions`} className="outline-button inline-flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]">Back to missions <ArrowLeft size={15} /></a></div>
          <div className="casino-hero-metrics mt-8">
            <div><span className="mono">VERIFIED</span><strong>Move events</strong></div>
            <div><span className="mono">RANDOMNESS</span><strong>On-chain</strong></div>
            <div><span className="mono">ASSET</span><strong>{assetLabel}</strong></div>
          </div>
        </div>
         <div className="casino-table casino-house-card relative border border-[#67c7ff]/30 p-5 sm:p-7">
           <div className="casino-house-card-grid" aria-hidden="true" />
           <div className="casino-house-card-glow" aria-hidden="true" />
           <div className="casino-house-status absolute right-5 top-5 flex items-center gap-2 text-[#67c7ff]"><CircleDollarSign size={17} /><span className="mono text-[8px]">PUBLIC HOUSE STATUS</span></div>
          <span className="mono text-[9px] text-[#67c7ff]">LIVE OBJECT READ / {casinoConfig.network || 'NO NETWORK'}</span>
           <div className="casino-house-vault mt-9 flex items-end justify-between gap-5 border-b border-white/10 pb-6"><div><p className="mono text-[9px] text-[#73878b]">Vault liquidity / {assetLabel}</p><p className="casino-house-vault-amount mt-2 text-5xl font-semibold tabular-nums text-[#ffdf5d]">{houseStatus ? formatTokenAmount(houseStatus.vaultMist, assetDecimals) : '—'} <span className="text-lg text-[#f7f8ff]">{assetLabel}</span></p></div><button type="button" onClick={() => void refreshHouseStatus()} className="meme-icon-button casino-house-refresh" aria-label="Refresh live House status" title="Refresh live House status"><RefreshCw size={15} /></button></div>
           <div className="casino-house-metrics mt-5 grid gap-3 sm:grid-cols-4">
             <div className="casino-house-metric border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">STATUS</span><p className={`mt-2 text-sm ${activeHousePaused ? 'text-[#ff806b]' : 'text-[#67c7ff]'}`}>{activeHousePaused ? 'PAUSED' : statusLabel(houseStatus, houseLoading)}</p></div>
             <div className="casino-house-metric border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">ROUND</span><p className="mt-2 text-xl text-[#f7f8ff]">{houseStatus?.round.toString() || '—'}</p></div>
             <div className="casino-house-metric border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">LIVE MIN</span><p className="mt-2 text-xl text-[#67c7ff]">{houseStatus ? formatTokenAmount(houseStatus.minBet, assetDecimals) : '—'}</p></div>
             <div className="casino-house-metric border border-white/10 bg-white/[.03] p-3"><span className="mono text-[8px] text-[#73878b]">LIVE MAX</span><p className="mt-2 text-xl text-[#f7f8ff]">{houseStatus ? formatTokenAmount(houseStatus.maxBet, assetDecimals) : '—'}</p></div>
          </div>
          <p className="mt-5 text-[10px] leading-relaxed text-[#73878b]">{houseError || (houseStatus ? `Last read from ${houseStatus.checkedNetwork}. The live maximum reserve is ${formatTokenAmount(maxReserve || 0n, assetDecimals)} ${assetLabel}.` : 'The package, House, and RevenueConfig must all validate on one configured network before play is enabled.')}</p>
          {balanceError && account && <p className="mt-2 text-[10px] text-[#ff806b]">Wallet balance unavailable: {balanceError}</p>}
        </div>
      </section>

      <section id="tables" className="border-y border-white/10 bg-[#08111f] py-14 sm:py-20">
        <div className="section-wrap">
          <div className="casino-floor-heading flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="mono text-[10px] text-[#ff2dbd]">Live floor / select a room</p><h2 className="display mt-3 text-6xl leading-[.8] text-[#f7f8ff] sm:text-8xl">PLAY<br /><span className="text-[#67c7ff]">THE FLOOR.</span></h2></div><p className="max-w-sm text-sm leading-relaxed text-[#9eadaf]">Choose a game, set your exact stake, and verify settlement from Move events. Poker remains a shared-table preview until its mainnet rail is enabled.</p></div>
              <div className="casino-floor-toolbar mt-8">
                <div className="casino-asset-toggle flex flex-wrap items-center gap-2 border border-white/10 bg-[#050817] p-2"><span className="mono px-3 text-[9px] text-[#73878b]">WAGER ASSET</span>{(['sui', ...(casinoConfig.jasonEnabled ? ['jason'] : [])] as WagerAsset[]).map((option) => <button key={option} type="button" disabled={isSubmitting || Boolean(blackjackSession && blackjackPhase !== 'settled')} onClick={() => { if (blackjackSession || blackjackPhase === 'settled') resetBlackjackHand(); setAsset(option); setStake(option === 'jason' ? '1' : '0.01'); setWagerConfirmed(false); setNotice(`${option === 'jason' ? 'JASON' : 'SUI'} House selected. Review the live limits before signing.`); }} className={`border px-4 py-2 text-[10px] font-bold uppercase tracking-[.12em] ${asset === option ? 'border-[#ff2dbd] bg-[#ff2dbd]/10 text-[#f7f8ff]' : 'border-white/10 text-[#9eadaf]'}`}>{option === 'jason' ? 'JASON / 6 decimals' : 'SUI / live'}</button>)}</div>
                <div className="casino-pro-mode" aria-label="Jason Pro Mode">
                  <span className="casino-pro-mode-mark"><Sparkles size={14} /></span>
                  <span><b className="mono">JASON PRO MODE</b><strong>HOUSE EDITION</strong></span>
                  <small>GTA night drive / live casino floor</small>
                </div>
              </div>
              {activeGame === 'blackjack'
                ? renderBlackjackTable()
                : activeGame === 'poker'
                  ? renderPokerTable()
                  : <CasinoLiveRoomPreview
                    activeGame={activeGame}
                    assetLabel={assetLabel}
                    assetDecimals={assetDecimals}
                    activeHousePaused={activeHousePaused}
                    houseStatus={houseStatus}
                    submittedRounds={submittedRounds}
                    table={jasonTable}
                    accountAddress={account?.address}
                  />}
               <div className="casino-game-grid mt-5">{availableGameOptions.map((game, index) => { const Icon = game.icon; const active = activeGame === game.id; const packLocked = housePackGameIds.includes(game.id) && !casinoConfig.houseGamesEnabled; return <button type="button" key={game.id} onClick={() => { if (!isSubmitting && !blackjackSession) { setActiveGame(game.id); setArcadeChoice(0); setWagerConfirmed(false); setNotice(packLocked ? 'Source-only room selected. Wagering stays locked until the exact package is published, verified, and pinned in app configuration.' : `Table selected. Review the live limit and confirm your real ${assetLabel} wager.`); } }} className={`casino-game-button casino-game-button-${game.id} text-left ${active ? 'casino-game-button-active' : ''}`} style={{ '--game-art': `url(${import.meta.env.BASE_URL}${game.art})` } as CSSProperties} data-testid={`button-casino-game-${game.id}`}><div className="casino-game-card-body"><div className="casino-game-card-top"><span className="casino-game-number">{String(index + 1).padStart(2, '0')}</span><Icon size={18} /></div><div className="casino-game-card-heading"><span className="casino-game-kicker mono">{game.kicker}</span><span className="casino-status-pill casino-status-pill-small">{packLocked ? 'LOCKED' : game.id === 'poker' ? 'PREVIEW' : 'OPEN'}</span></div><h3 className="display">{game.label}</h3><p>{game.description}</p><div className="casino-game-card-footer"><span className="casino-game-card-risk">{game.risk}</span><span className="casino-status-pill casino-status-pill-small">{packLocked ? active ? 'Selected · locked' : 'Locked' : active ? 'Selected' : 'Open room'} {active && <Check size={12} className="ml-1 inline" />}</span></div><div className="casino-game-card-cta"><span><i /> {packLocked ? 'Package verification required' : game.id === 'poker' ? 'Preview room' : 'Table open'}</span><span>{packLocked ? 'Locked' : active ? 'In focus' : 'View table'} <ArrowLeft size={13} className="rotate-180" /></span></div></div></button>; })}</div>
              <div className="casino-proof-strip mt-4">
                <div className="casino-proof-strip-main">
                  <span className="mono">FAIRNESS</span>
                  <strong>Randomness stays on-chain</strong>
                  <p>The browser never supplies the roll, wheel slot, or payout.</p>
                </div>
                <div>
                  <span className="mono">RECENT ROUNDS</span>
                  <strong>{submittedRounds.length ? `${Math.min(submittedRounds.length, 10)} verified this session` : 'Awaiting first round'}</strong>
                  <div className="casino-round-chips" aria-label="Last ten submitted rounds">
                    {submittedRounds.slice(-10).map((round, index) => <a key={`${round.digest}-${index}`} href={`https://suivision.xyz/txblock/${round.digest}`} target="_blank" rel="noreferrer" title={`Open ${round.game} transaction`}><span>{index + 1}</span>{round.game.slice(0, 3).toUpperCase()}</a>)}
                    {!submittedRounds.length && <span className="casino-round-chip-empty">No rounds yet</span>}
                  </div>
                </div>
                <div>
                  <span className="mono">HOUSE LIQUIDITY</span>
                  <strong>{houseStatus ? `${formatTokenAmount(houseStatus.vaultMist, assetDecimals, 2)} ${assetLabel}` : 'Reading live vault'}</strong>
                  <p>{houseStatus ? `Round ${houseStatus.round.toString()} / ${houseStatus.checkedNetwork}` : 'The vault is checked before play.'}</p>
                </div>
              </div>

          <div className="casino-console mt-6 grid gap-8 border border-[#67c7ff]/30 p-5 sm:p-8 lg:grid-cols-[1.1fr_.9fr]">
              <div><div className="casino-console-heading flex items-center justify-between gap-4 border-b border-white/10 pb-5"><div><span className="mono text-[9px] text-[#67c7ff]">{activeOption.kicker}</span><h3 className="display mt-2 text-5xl text-[#f7f8ff]">{activeOption.label}</h3><p className="casino-console-subtitle">{activeOption.description}</p></div><span className={`casino-live-dot casino-live-dot-${wagerState.toLowerCase()} mono text-[8px]`}><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full" /> {wagerState}</span></div>
                {activeGame === 'jackpot' && <div className="casino-game-stage casino-game-stage-jackpot"><CasinoStageSignal eyebrow="JACKPOT / THREE REELS" title="PULL THE HOUSE LEVER" status={slotSpinning ? 'SPINNING' : lastSettlement?.game === 'jackpot' ? 'VERIFIED' : 'READY'} detail="Three live reel windows · the winning combination is read from the confirmed PlayEvent" tone={lastSettlement?.game === 'jackpot' ? 'verified' : slotSpinning ? 'signal' : 'warning'} /><figure className="casino-slot-stage"><div className="casino-slot-art-frame"><img className="casino-slot-art" src={`${import.meta.env.BASE_URL}jason-style-hero.png`} alt={`Blue Flame Jason jackpot artwork with three reel windows and ${assetLabel} wager controls`} draggable="false" /><div className="casino-slot-reel-overlay" aria-live="polite" aria-label={slotSpinning ? 'Slot reels spinning' : `Slot result ${slotSymbols.join(' ')}`}>{slotSymbols.map((symbol, index) => <div className={`casino-slot-reel-window ${slotSpinning ? 'casino-slot-reel-window-spinning' : ''}`} key={index}><span className="casino-slot-digit" key={`${index}-${symbol}`}>{symbol}</span></div>)}</div></div><figcaption className="sr-only">Blue Flame Jason jackpot artwork with live reel overlays. Use the signed wager controls beside this image to place a real {assetLabel} round.</figcaption></figure></div>}
                 {activeGame === 'wheel' && <div className="casino-game-stage casino-game-stage-wheel"><CasinoStageSignal eyebrow="ROULETTE / HOUSE SIGNAL" title="SPIN THE OUTCOME" status={wheelSpinning ? 'SPINNING' : lastSettlement?.game === 'wheel' ? 'VERIFIED' : 'READY'} detail="The pointer follows the confirmed slot · artwork never overrides the on-chain payout" tone={lastSettlement?.game === 'wheel' ? 'verified' : wheelSpinning ? 'signal' : 'warning'} /><figure className="casino-wheel-stage"><div className="casino-wheel-art-frame"><div className="casino-wheel-frame-scanline" aria-hidden="true" /><img className="casino-wheel-art" src={`${import.meta.env.BASE_URL}roulette-wheel-art.png`} alt={`Roulette wheel artwork with contract payout multipliers for ${assetLabel} wagers`} draggable="false" /><div className={`casino-wheel-spin-window ${wheelSpinning ? 'casino-wheel-spin-window-active' : ''}`} aria-live="polite" aria-label={wheelSpinning ? 'Roulette wheel spinning' : 'Roulette wheel settled from the on-chain result'} style={{ transform: `rotate(${wheelRotation}deg)` }}><img className="casino-wheel-spin-art" src={`${import.meta.env.BASE_URL}roulette-wheel-art.png`} alt="" aria-hidden="true" draggable="false" /></div><div className={`casino-wheel-pointer ${wheelSpinning ? 'casino-wheel-pointer-live' : ''}`} /></div><div className="casino-wheel-telemetry" aria-live="polite"><div><span className="casino-wheel-telemetry-label mono">{wheelSpinning ? 'ROUND SIGNAL' : 'WHEEL STATUS'}</span><strong>{wheelSpinning ? 'SETTLING' : lastSettlement?.game === 'wheel' ? 'VERIFIED' : 'READY'}</strong></div><div className="casino-wheel-telemetry-result"><span className="casino-wheel-telemetry-label mono">{lastSettlement?.game === 'wheel' ? 'LAST RESULT' : 'ON-CHAIN RESULT'}</span><strong>{lastSettlement?.game === 'wheel' ? `SLOT ${lastSettlement.outcome}` : '—'}</strong><span className="mono">{lastSettlement?.game === 'wheel' && wheelSegments[lastSettlement.outcome] ? `${wheelSegments[lastSettlement.outcome].label} / ${wheelSegments[lastSettlement.outcome].multiplier}` : 'AWAITING MOVE EVENT'}</span></div></div><figcaption className="casino-wheel-caption mono">{wheelSpinning ? 'Wallet approved / waiting for Move randomness' : lastSettlement?.game === 'wheel' ? 'Verified from the confirmed PlayEvent' : 'Choose a wager, then let the House spin'}</figcaption></figure></div>}
                  {activeGame === 'dice' && <div className="casino-game-stage casino-game-stage-dice casino-dice-console py-10"><CasinoStageSignal eyebrow="DICE RUN / 01—100" title="SET YOUR LINE" status={isSubmitting ? 'ROLLING' : diceOutcome === null ? 'READY' : 'VERIFIED'} detail="Choose above or under · the result is generated and settled by Sui randomness" tone={diceOutcome !== null ? 'verified' : isSubmitting ? 'signal' : 'warning'} /><figure className="casino-dice-stage"><div className={`casino-dice-art-frame ${isSubmitting ? 'casino-dice-art-frame-rolling' : ''}`}><img className="casino-dice-art" src={`${import.meta.env.BASE_URL}dice-run-art.png`} alt="Blue Flame Jason dice run artwork with a target number" draggable="false" /><div className="casino-dice-art-target" aria-live="polite" aria-label={diceOutcome === null ? (isSubmitting ? 'Dice outcome pending wallet approval and on-chain settlement' : `Target ${diceLine} out of 100`) : `On-chain roll result ${diceOutcome} out of 100`}><span className="mono text-[9px] text-[#ff2dbd]">{diceOutcome === null ? (isSubmitting ? 'WAITING FOR SETTLEMENT' : 'TARGET') : 'ON-CHAIN ROLL'}</span><strong>{diceOutcome ?? (isSubmitting ? '—' : diceLine)}</strong><span className="mono text-[10px] text-[#f7f8ff]">/ 100</span></div><span className="casino-dice-art-mode">{diceAbove ? 'ROLL ABOVE' : 'ROLL UNDER'} {diceLine}</span></div><figcaption className="casino-dice-caption mono mt-6 text-center text-[10px] text-[#ffdf5d]">{isSubmitting ? 'Waiting for wallet approval and Move / Random settlement' : diceOutcome === null ? 'Choose a side, then press Review & sign' : 'Result settled from Move / Random'}</figcaption></figure><div className="casino-dice-controls mt-8"><div className="casino-dice-readout-grid"><div className="casino-dice-readout casino-dice-readout-bet"><span className="casino-dice-readout-label mono">ACTIVE BET</span><strong>BET {diceAbove ? 'ABOVE' : 'UNDER'}</strong><span className="casino-dice-readout-value mono">LINE {diceLine} / 100</span></div><div className={`casino-dice-readout casino-dice-readout-result ${diceOutcome !== null ? 'casino-dice-readout-confirmed' : ''}`} aria-live="polite"><span className="casino-dice-readout-label mono">{isSubmitting ? 'SETTLEMENT STATUS' : diceOutcome === null ? 'ROUND STATUS' : 'CONFIRMED RESULT'}</span><strong>{isSubmitting ? 'PENDING' : diceOutcome === null ? 'READY' : `RESULT ${diceOutcome}`}</strong><span className="casino-dice-readout-value mono">{diceOutcome === null ? 'ON-CHAIN RANDOMNESS' : 'VERIFIED / MOVE EVENT'}</span></div></div><div className="casino-dice-track-panel"><div className="casino-dice-track-heading"><span className="casino-dice-readout-label mono">THRESHOLD TRACK</span><span className="casino-dice-track-mode mono">{diceAbove ? 'ROLL ABOVE LINE' : 'ROLL UNDER LINE'}</span></div><div className="casino-dice-range-wrap mt-5"><span className="casino-dice-target-marker" style={{ left: `${Math.max(0, Math.min(100, ((diceLine - 5) / 90) * 100))}%` }} aria-hidden="true" /><input aria-label="Dice target line" type="range" min="5" max="95" value={diceLine} disabled={isSubmitting} onChange={(event) => { setDiceLine(Number(event.target.value)); setDiceOutcome(null); setWagerConfirmed(false); }} className="casino-range w-full" />{diceOutcome !== null && <span className="casino-dice-result-marker" style={{ left: `${Math.max(0, Math.min(100, ((diceOutcome - 5) / 90) * 100))}%` }} aria-hidden="true"><span>RESULT {diceOutcome}</span></span>}</div><div className="casino-dice-range-labels mono mt-3 flex justify-between text-[9px] text-[#73878b]"><span>5 / LOW</span><span>50 / MID</span><span>95 / HIGH</span></div><p className="casino-dice-track-note mono mt-3 text-[8px] text-[#73878b]">{diceOutcome === null ? 'Pink track = target line · the roll appears after wallet approval' : 'Pink track = target · yellow marker = confirmed on-chain result'}</p></div><button type="button" aria-pressed={diceAbove} onClick={() => { setDiceAbove((current) => !current); setDiceOutcome(null); setWagerConfirmed(false); }} disabled={isSubmitting} className="casino-dice-side-button outline-button mt-6 w-full px-4 py-3 text-[10px] font-bold uppercase tracking-[.12em]"><span className="casino-dice-side-button-signal" aria-hidden="true" /><span>Choose {diceAbove ? 'above' : 'under'} the line</span><span className="casino-dice-side-button-state mono" aria-hidden="true">{diceAbove ? 'ABOVE' : 'UNDER'}</span></button></div></div>}
                 {activeGame === 'blackjack' && <div className="casino-game-stage casino-blackjack-console-note">
                   <CasinoStageSignal
                     eyebrow="BLACKJACK / LIVE TABLE"
                     title="TABLE ABOVE"
                     status={blackjackPhase === 'active' ? 'IN PLAY' : blackjackPhase === 'settled' ? 'VERIFIED' : 'READY'}
                     detail="The interactive table is anchored in the selected-room view above."
                     tone={blackjackPhase === 'active' ? 'signal' : blackjackPhase === 'settled' ? 'verified' : 'warning'}
                   />
                   <p className="casino-special-caption">Use the live table above to deal, hit, stand, or forfeit. The wager control remains here so the stake and wallet confirmation stay together.</p>
                 </div>}
                 {activeGame === 'poker' && <div className="casino-game-stage casino-blackjack-console-note">
                   <CasinoStageSignal
                     eyebrow="POKER / NO-LIMIT ARENA"
                     title="READ THE BLUFF"
                     status="PREVIEW ONLY"
                     detail="Broadcast-style table, dealer station, player seats, chips, and board are staged above."
                     tone="warning"
                   />
                   <p className="casino-special-caption">The room is intentionally visual until the published poker contract and verified hand settlement flow are connected. No wallet action is available from this preview.</p>
                 </div>}
              {activeGame === 'plinko' && <PlinkoStage outcome={plinkoOutcome} flightTarget={plinkoFlightTarget} risk={plinkoRisk} isSubmitting={isSubmitting} dropState={plinkoDropState} settlement={lastSettlement?.game === 'plinko' ? lastSettlement : null} assetDecimals={assetDecimals} assetLabel={assetLabel} onRiskChange={(risk) => { setPlinkoRisk(risk); setPlinkoOutcome(null); setPlinkoFlightTarget(null); setPlinkoDropState('ready'); setLastSettlement(null); setWagerConfirmed(false); }} />}
            </div>

              <aside className="casino-wager-aside border-l-0 border-white/10 lg:border-l lg:pl-8">
               <div className="casino-wager-header"><div><span className="mono text-[9px] text-[#67c7ff]">WAGER CONTROL / {activeOption.kicker}</span><h4 className="display mt-2 text-3xl text-[#f7f8ff]">SET YOUR STAKE</h4></div><span className="casino-wager-network mono">{assetLabel} / {casinoConfig.network || 'OFFLINE'}</span></div>
               <div className="casino-wager-state"><span className="casino-status-pill casino-status-pill-live"><i /> {wagerState}</span><span>{activeOption.risk}</span><span>2.5% fee</span></div>
                {activeGame === 'blackjack' && assetIsJason && jasonTableV2Enabled && <div className="casino-blackjack-wager-moved mt-7"><span className="mono">STAKE CONTROL MOVED</span><strong>Use the live table dock above.</strong><p>Choose your JASON amount beside the table, then join or ready your seat without leaving the game view.</p></div>}
                {!(activeGame === 'blackjack' && assetIsJason && jasonTableV2Enabled) && <>
               <label className="casino-wager-field mt-7 block"><span className="mono text-[9px] text-[#73878b]">Stake amount / {houseStatus ? 'live limits' : 'enter an amount'}</span><div className="casino-wager-input mt-2 flex items-center border border-white/15 bg-[#050817]"><input type="number" min={houseStatus ? formatTokenAmount(houseStatus.minBet, assetDecimals, assetDecimals) : undefined} max={houseStatus ? formatTokenAmount(houseStatus.maxBet, assetDecimals, assetDecimals) : undefined} step={assetIsJason ? '0.000001' : '0.001'} value={stake} disabled={isSubmitting} onChange={(event) => { setStake(event.target.value); setWagerConfirmed(false); }} className="w-full bg-transparent px-4 py-4 text-xl text-[#f7f8ff] outline-none" /><span className="mono pr-4 text-[9px] text-[#67c7ff]">{assetLabel}</span></div></label>
              <div className="mt-3 flex justify-between text-[9px] text-[#73878b]"><span>MIN {houseStatus ? formatTokenAmount(houseStatus.minBet, assetDecimals) : '—'}</span><span>MAX {houseStatus ? formatTokenAmount(houseStatus.maxBet, assetDecimals) : '—'}</span></div>
               <div className="casino-stake-presets mt-4 grid grid-cols-4 gap-2">{stakePresets.map((preset) => <button key={preset.value} type="button" disabled={isSubmitting} onClick={() => { setStake(preset.value); setWagerConfirmed(false); }} className="border border-white/15 px-2 py-2 text-[9px] text-[#9eadaf] transition-colors hover:border-[#ff2dbd] hover:text-[#f7f8ff]">{preset.label}</button>)}</div>
                  {tokenStake !== null && <p className="casino-exact-wager mono mt-4 border border-[#ffdf5d]/25 bg-[#ffdf5d]/[.04] p-3 text-[9px] leading-relaxed text-[#ffdf5d]" data-testid="casino-exact-wager"><span className="block text-[8px] tracking-[.12em] text-[#f7f8ff]">APP INPUT / ALWAYS EXACT</span><strong className="mt-1 block text-sm text-[#ffdf5d]">{formatTokenAmount(tokenStake, assetDecimals, 6)} {assetLabel}</strong><span className="mt-2 block">The wallet approval is a simulated balance-change preview, not the wager field. It can show a different number such as −5,000 JASON after the simulated settlement. This app blocks signing unless the transaction’s encoded stake is exactly {formatTokenAmount(tokenStake, assetDecimals, 6)} {assetLabel}.</span></p>}
                {houseStatus && !activeHousePaused && <label className="casino-confirm-row mt-6 flex cursor-pointer items-start gap-3 border border-[#67c7ff]/30 bg-[#67c7ff]/[.04] p-3 text-[10px] leading-relaxed text-[#d8daeb]"><input type="checkbox" checked={wagerConfirmed} disabled={bettingBlocked || isSubmitting || wagerOutsideLimits} onChange={(event) => setWagerConfirmed(event.target.checked)} className="mt-0.5 accent-[#ff2dbd]" /><span>I understand this is a real {assetLabel} wager on <strong className="text-[#67c7ff]">{casinoConfig.network || 'an unavailable network'}</strong>. I reviewed the live limits and understand the 2.5% fee.</span></label>}
                {activeGame === 'blackjack' && assetIsJason && jasonTableV2Enabled
                  ? <button type="button" className="casino-sign-button lime-button mt-7 flex w-full items-center justify-center border border-[#67c7ff]/35 bg-[#67c7ff]/[.06] px-4 py-4 text-center text-xs font-bold uppercase tracking-[.12em]" onClick={openJasonLobbyControls}>Create or join a table <ArrowLeft className="rotate-90" size={16} /></button>
                   : activeGame === 'blackjack' && blackjackSession
                   ? <div className="casino-sign-button mt-7 border border-[#67c7ff]/35 bg-[#67c7ff]/[.06] px-4 py-4 text-center text-xs font-bold uppercase tracking-[.12em] text-[#67c7ff]">Use Hit / Stand on the table</div>
                    : activeGame === 'poker'
                      ? <div className="casino-sign-button mt-7 border border-[#ff806b]/40 bg-[#ff806b]/[.06] px-4 py-4 text-center text-xs font-bold uppercase tracking-[.12em] text-[#ff806b]">Poker preview / wallet rail locked</div>
                      : <button type="button" disabled={isSubmitting || bettingBlocked || wagerOutsideLimits} onClick={() => void submitRound()} className="casino-sign-button lime-button mt-7 flex w-full items-center justify-center gap-2 px-4 py-4 text-xs font-bold uppercase tracking-[.14em]">{isSubmitting ? 'Waiting for wallet' : bettingBlocked ? (bingoCardContractUnavailable ? 'Paid Bingo upgrade required' : housePackPaused ? housePackReleaseBlockLabel : houseGamePayoutCapMismatch ? 'House payout cap too low' : activeHousePaused ? 'House paused' : wagerReserveExceeded ? 'House reserve exceeded' : houseUnderfunded ? 'House underfunded' : 'Play unavailable') : tokenStake !== null ? `Review ${formatTokenAmount(tokenStake, assetDecimals, 6)} ${assetLabel} & sign` : 'Review & sign'} <Zap size={16} /></button>}
                </>}
               <p className={`casino-notice casino-notice-${wagerState.toLowerCase()} mt-4 min-h-[58px] text-xs leading-relaxed`} role="status">{notice}</p>
               {lastSettlement && <div className="border border-[#ddff3f]/35 bg-[#ddff3f]/[.05] p-3" data-testid="status-casino-settlement">
                 <div className="flex items-center justify-between gap-3">
                  <span className={`mono text-[9px] ${lastSettlement.won ? 'text-[#ddff3f]' : 'text-[#ffdf5d]'}`}>{blackjackSettlementLabel(lastSettlement)}</span>
                   <span className="mono text-[8px] text-[#73878b]">{gameOptions.find((game) => game.id === lastSettlement.game)?.label || 'Casino game'}</span>
                 </div>
                 <div className="mt-3 grid grid-cols-1 gap-3 text-[10px] sm:grid-cols-2">
                     <span className="text-[#b4bdbe]">On-chain outcome <strong className="ml-1 text-[#f7f8ff]">{lastSettlement.outcome}{lastSettlement.game === 'wheel' && wheelSegments[lastSettlement.outcome] ? ` / ${wheelSegments[lastSettlement.outcome].label}` : ''}</strong></span>
                    <span className="text-right text-[#b4bdbe]">Stake sent (verified) <strong className="ml-1 text-[#ff8e8e]">−{formatTokenAmount(lastSettlement.stake, lastSettlement.asset === 'jason' ? 6 : 9, 6)} {settlementTokenSymbol(lastSettlement)}</strong></span>
                    <span className="text-[#b4bdbe]">House return (gross) <strong className="ml-1 text-[#f7f8ff]">+{formatTokenAmount(lastSettlement.payout, lastSettlement.asset === 'jason' ? 6 : 9, 6)} {settlementTokenSymbol(lastSettlement)}</strong></span>
                    <span className="text-right text-[#b4bdbe]">Wallet net change <strong className={`ml-1 ${lastSettlement.payout >= lastSettlement.stake ? 'text-[#ddff3f]' : 'text-[#ff8e8e]'}`}>{formatSignedTokenAmount(lastSettlement.payout - lastSettlement.stake, lastSettlement.asset === 'jason' ? 6 : 9, 6)} {settlementTokenSymbol(lastSettlement)}</strong></span>
                    <span className="text-[#b4bdbe]">Revenue fee (house) <strong className="ml-1 text-[#ffdf5d]">+{formatTokenAmount(lastSettlement.fee, lastSettlement.asset === 'jason' ? 6 : 9, 6)} {settlementTokenSymbol(lastSettlement)}</strong></span>
                 </div>
                   <details className="casino-proof-details mt-3">
                     <summary className="mono">On-chain proof</summary>
                     <div className="mt-3 border-t border-white/10 pt-3">
                       <p className="mono text-[8px] leading-relaxed text-[#73878b]">Explorer balance changes may show only the net result. Check Events → PlayEvent for the exact stake and gross payout.</p>
                       <a href={`https://suivision.xyz/txblock/${lastSettlement.digest}`} target="_blank" rel="noreferrer" className="mono mt-3 inline-flex text-[9px] text-[#67c7ff] underline decoration-[#67c7ff]/40 underline-offset-4 hover:text-[#ddff3f]">Open transaction details →</a>
                     </div>
                   </details>
               </div>}
               <div className="mt-6 border-t border-white/10 pt-5"><span className="mono text-[9px] text-[#73878b]">Submitted this session</span><div className="mt-3 space-y-2">{submittedRounds.length ? submittedRounds.map((entry) => <a key={entry.digest} href={`https://suivision.xyz/txblock/${entry.digest}`} target="_blank" rel="noreferrer" className="block truncate border border-white/10 bg-white/[.02] px-3 py-2 text-[10px] text-[#67c7ff] hover:text-[#ddff3f]">{entry.game} / {entry.digest}</a>) : <p className="mt-3 text-[10px] text-[#73878b]">No signed rounds in this session.</p>}</div></div>
               <LiveCasinoChat network={casinoConfig.network || currentNetwork || ''} asset={assetLabel as 'SUI' | 'JASON'} walletAddress={account?.address} />
            </aside>
          </div>

           <div id="leaderboard" className="casino-leaderboard mt-6 border border-[#ff2dbd]/25 bg-[#050817]/80 p-5 sm:p-7" data-testid="casino-leaderboard">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <span className="mono text-[9px] text-[#ff2dbd]">ALL THREE GAMES / {assetLabel}</span>
                <h3 className="display mt-2 text-4xl text-[#f7f8ff]">HOUSE LEADERBOARD</h3>
                <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#73878b]">Settled rounds saved to the Railway PostgreSQL ledger. Rankings are based on total on-chain payout.</p>
              </div>
              <span className={`casino-leaderboard-status mono text-[8px] ${casinoSaveStatus === 'error' || casinoLeaderboardError ? 'text-[#ff806b]' : 'text-[#ddff3f]'}`}>
                {casinoSaveStatus === 'saving' ? 'SYNCING DATABASE' : casinoSaveStatus === 'saved' ? 'DATABASE SYNCED' : casinoSaveStatus === 'error' ? 'SYNC ERROR' : 'LIVE LEDGER'}
              </span>
            </div>
            {casinoLeaderboardError && <p className="mt-4 border border-[#ff806b]/30 bg-[#ff806b]/[.06] p-3 text-[10px] leading-relaxed text-[#ffb0a3]">{casinoLeaderboardError}</p>}
            {casinoLeaderboardLoading && !casinoLeaderboard.length && <p className="mt-5 text-xs text-[#73878b]">Reading settled rounds from the database...</p>}
            {!casinoLeaderboardLoading && !casinoLeaderboardError && !casinoLeaderboard.length && <p className="mt-5 text-xs text-[#73878b]">No settled {assetLabel} rounds have been saved yet.</p>}
            {casinoLeaderboard.length > 0 && <div className="mt-5 space-y-2">
              {casinoLeaderboard.map((entry) => <div key={entry.playerAddress} className="casino-leaderboard-row grid gap-3 border border-white/10 bg-white/[.025] p-3 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:items-center">
                <span className="casino-leaderboard-rank display text-3xl text-[#67c7ff]">{String(entry.rank).padStart(2, '0')}</span>
                <div className="min-w-0">
                  <p className="mono truncate text-[10px] text-[#f7f8ff]">{shortenAddress(entry.playerAddress)}</p>
                  <p className="mt-1 text-[10px] text-[#73878b]">{entry.wins} win{entry.wins === 1 ? '' : 's'} / {entry.gamesPlayed} games · {entry.winRate}% win rate</p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="display text-2xl text-[#ddff3f]">{formatStoredTokenAmount(entry.totalPayout, assetDecimals)} <span className="mono text-[9px] text-[#f7f8ff]">{assetLabel}</span></p>
                  <p className="mt-1 text-[9px] text-[#73878b]">Best payout {formatStoredTokenAmount(entry.bestPayout, assetDecimals)} {assetLabel}</p>
                </div>
              </div>)}
            </div>}
          </div>

        </div>
      </section>
      <footer className="border-t border-white/10 bg-[#050817] py-7"><div className="section-wrap flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left"><div><span className="display text-2xl text-[#f7f8ff]">SUIBETS ROYALE <span className="text-[#ff2dbd]">/</span> HOUSE RULES</span><span className="mono mt-1 block text-[8px] text-[#73878b]">SuiBets Royale · Sui · every round is signed</span></div><div className="flex items-center gap-2 text-[#67c7ff]"><Sparkles size={15} /><span className="mono text-[9px]">Verify the package before you play</span></div></div></footer>
    </main>
  );
  */
}