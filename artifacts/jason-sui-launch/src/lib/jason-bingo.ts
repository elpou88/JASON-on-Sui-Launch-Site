export const JASON_BINGO_CARD_PRICE_MIST = 100_000_000n;
export const JASON_BINGO_MAX_CARDS = 100;
export const JASON_BINGO_POOL_SIZE = 200;
export const JASON_BINGO_NUMBERS_PER_CARD = 100;
export const JASON_BINGO_DRAW_COUNT = 20;
export const JASON_BINGO_WIN_HITS = 10;
export const JASON_BINGO_PAYOUT_BPS = 160;
export const JASON_BINGO_FEE_BPS = 250;
export const JASON_BINGO_PENDING_PHASE = 0;
export const JASON_BINGO_SETTLED_PHASE = 1;

export type JasonBingoRoundView = {
  id: string;
  houseId: string;
  player: string;
  cardCount: number;
  stakeMist: bigint;
  reserveMist: bigint;
  phase: number;
  cards: number[];
  draws: number[];
  hits: number[];
  winningCards: number[];
  payoutMist: bigint;
  feeMist: bigint;
  houseRound: bigint;
  payoutClaimed: boolean;
};

export type JasonBingoDynamicField = {
  name: { type: string; bcs: Uint8Array };
  value?: { type?: string; bcs?: Uint8Array };
};

export function jasonBingoPayoutPerWinningCardMist() {
  return JASON_BINGO_CARD_PRICE_MIST * BigInt(JASON_BINGO_PAYOUT_BPS) / 100n;
}

export function jasonBingoReservePerCardMist() {
  const fee = JASON_BINGO_CARD_PRICE_MIST * BigInt(JASON_BINGO_FEE_BPS) / 10_000n;
  return jasonBingoPayoutPerWinningCardMist() + fee;
}

export function jasonBingoRequiredReserveMist(cardCount: number) {
  if (!Number.isInteger(cardCount) || cardCount < 1 || cardCount > JASON_BINGO_MAX_CARDS) {
    throw new Error(`Choose between 1 and ${JASON_BINGO_MAX_CARDS} Bingo cards.`);
  }
  return BigInt(cardCount) * jasonBingoReservePerCardMist();
}

export function jasonBingoAffordableCards(vaultMist: bigint, lockedMist: bigint, minBetMist: bigint, maxBetMist: bigint) {
  if (lockedMist > vaultMist
    || minBetMist > JASON_BINGO_CARD_PRICE_MIST
    || maxBetMist < JASON_BINGO_CARD_PRICE_MIST) {
    return 0;
  }
  const free = vaultMist - lockedMist;
  const affordable = free / jasonBingoReservePerCardMist();
  return Number(affordable > BigInt(JASON_BINGO_MAX_CARDS) ? BigInt(JASON_BINGO_MAX_CARDS) : affordable);
}

function objectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function moveScalar(value: unknown): unknown {
  const record = objectRecord(value);
  if (!record) return value;
  if ('value' in record) return record.value;
  if ('bytes' in record) return record.bytes;
  return value;
}

function readUint(value: unknown, label: string) {
  const scalar = moveScalar(value);
  if (typeof scalar !== 'string' && typeof scalar !== 'number' && typeof scalar !== 'bigint') {
    throw new Error(`Bingo round ${label} is missing or malformed.`);
  }
  try {
    const parsed = BigInt(scalar);
    if (parsed < 0n) throw new Error();
    return parsed;
  } catch {
    throw new Error(`Bingo round ${label} is missing or malformed.`);
  }
}

function decodeBase64Bytes(value: string, label: string) {
  if (value === '') return [];
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value) || value.length % 4 !== 0) {
    throw new Error(`Bingo round ${label} is missing or malformed.`);
  }
  try {
    const decoded = atob(value);
    return Array.from(decoded, (character) => character.charCodeAt(0));
  } catch {
    throw new Error(`Bingo round ${label} is missing or malformed.`);
  }
}

function readVector(value: unknown, label: string) {
  const scalar = moveScalar(value);
  if (typeof scalar === 'string') {
    return decodeBase64Bytes(scalar, label);
  }
  if (scalar instanceof Uint8Array) {
    return Array.from(scalar);
  }
  const record = objectRecord(scalar);
  const entries = Array.isArray(scalar)
    ? scalar
    : record && Array.isArray(record.elements)
      ? record.elements
      : null;
  if (!entries) throw new Error(`Bingo round ${label} is missing or malformed.`);
  return entries.map((entry, index) => {
    const number = readUint(entry, `${label}[${index}]`);
    if (number > 255n) throw new Error(`Bingo round ${label}[${index}] is outside u8.`);
    return Number(number);
  });
}

function readBoolean(value: unknown, label: string) {
  const scalar = moveScalar(value);
  if (scalar === true || scalar === 'true') return true;
  if (scalar === false || scalar === 'false') return false;
  throw new Error(`Bingo round ${label} is missing or malformed.`);
}

function readAddress(value: unknown, label: string) {
  const scalar = moveScalar(value);
  if (typeof scalar !== 'string' || !/^0x[0-9a-f]{1,64}$/i.test(scalar)) {
    throw new Error(`Bingo round ${label} is missing or malformed.`);
  }
  return scalar;
}

export function parseJasonBingoRound(id: string, json: Record<string, unknown> | null | undefined): JasonBingoRoundView {
  const top = objectRecord(json);
  const fields = objectRecord(top?.fields) ?? top;
  if (!fields) throw new Error('Bingo round object content is unavailable.');

  const phase = Number(readUint(fields.phase, 'phase'));
  const cardCount = Number(readUint(fields.card_count, 'card count'));
  const round: JasonBingoRoundView = {
    id,
    houseId: readAddress(fields.house_id, 'House ID'),
    player: readAddress(fields.player, 'player'),
    cardCount,
    stakeMist: readUint(fields.stake_amount, 'stake'),
    reserveMist: readUint(fields.reserve_amount, 'reserve'),
    phase,
    cards: readVector(fields.card_numbers, 'cards'),
    draws: readVector(fields.draw_numbers, 'draws'),
    hits: readVector(fields.card_hits, 'hits'),
    winningCards: readVector(fields.winning_cards, 'winning cards'),
    payoutMist: readUint(fields.payout_amount, 'payout'),
    feeMist: readUint(fields.fee_amount, 'fee'),
    houseRound: readUint(fields.house_round, 'House round'),
    payoutClaimed: readBoolean(fields.payout_claimed, 'payout claimed'),
  };
  assertVerifiedJasonBingoRound(round);
  return round;
}

export function assertVerifiedJasonBingoRound(round: JasonBingoRoundView) {
  if (!Number.isInteger(round.cardCount)
    || round.cardCount < 1
    || round.cardCount > JASON_BINGO_MAX_CARDS
    || round.stakeMist !== BigInt(round.cardCount) * JASON_BINGO_CARD_PRICE_MIST
    || round.reserveMist !== jasonBingoRequiredReserveMist(round.cardCount)
    || round.feeMist !== round.stakeMist * BigInt(JASON_BINGO_FEE_BPS) / 10_000n) {
    throw new Error('Bingo round purchase does not match the approved price, card limit, fee, or reserve.');
  }

  if (round.phase === JASON_BINGO_PENDING_PHASE) {
    if (round.cards.length || round.draws.length || round.hits.length || round.winningCards.length || round.payoutMist !== 0n) {
      throw new Error('Pending Bingo round unexpectedly contains a result.');
    }
    return round;
  }
  if (round.phase !== JASON_BINGO_SETTLED_PHASE) {
    throw new Error('Bingo round has an unknown phase.');
  }
  if (round.cards.length !== round.cardCount * JASON_BINGO_NUMBERS_PER_CARD
    || round.draws.length !== JASON_BINGO_DRAW_COUNT
    || round.hits.length !== round.cardCount
    || round.winningCards.length !== round.cardCount) {
    throw new Error('Settled Bingo round has an incomplete card or draw record.');
  }

  const uniqueDraws = new Set(round.draws);
  if (uniqueDraws.size !== JASON_BINGO_DRAW_COUNT
    || round.draws.some((number) => number < 1 || number > JASON_BINGO_POOL_SIZE)) {
    throw new Error('Settled Bingo draw is not 20 unique numbers from 1–200.');
  }

  let winCount = 0;
  for (let cardIndex = 0; cardIndex < round.cardCount; cardIndex += 1) {
    const start = cardIndex * JASON_BINGO_NUMBERS_PER_CARD;
    const numbers = round.cards.slice(start, start + JASON_BINGO_NUMBERS_PER_CARD);
    if (numbers.length !== JASON_BINGO_NUMBERS_PER_CARD
      || new Set(numbers).size !== JASON_BINGO_NUMBERS_PER_CARD
      || numbers.some((number) => number < 1 || number > JASON_BINGO_POOL_SIZE)) {
      throw new Error(`Bingo card ${cardIndex + 1} is not 100 unique numbers from 1–200.`);
    }
    const actualHits = numbers.reduce((total, number) => total + Number(uniqueDraws.has(number)), 0);
    const won = actualHits >= JASON_BINGO_WIN_HITS;
    if (round.hits[cardIndex] !== actualHits || round.winningCards[cardIndex] !== Number(won)) {
      throw new Error(`Bingo card ${cardIndex + 1} does not match the verified draw.`);
    }
    winCount += Number(won);
  }

  const expectedPayout = BigInt(winCount) * jasonBingoPayoutPerWinningCardMist();
  if (round.payoutMist !== expectedPayout) {
    throw new Error('Bingo payout does not match the fixed 1.60× gross payout per winning card.');
  }
  if (round.payoutMist + round.feeMist > round.reserveMist) {
    throw new Error('Bingo round payout and fee exceed the locked House reserve.');
  }
  return round;
}

function normalizeMoveAddress(value: string) {
  const normalized = value.toLowerCase().replace(/^0x0+([0-9a-f]+)$/, '0x$1');
  return normalized === '0x' ? '0x0' : normalized;
}

function normalizeMoveType(value: string) {
  return value.replace(/0x[0-9a-f]+/gi, (address) => normalizeMoveAddress(address));
}

function decodeUleb128(bytes: Uint8Array) {
  let value = 0;
  let shift = 0;
  let offset = 0;
  while (offset < bytes.length) {
    const byte = bytes[offset];
    value |= (byte & 0x7f) << shift;
    offset += 1;
    if ((byte & 0x80) === 0) return { value, offset };
    shift += 7;
    if (shift > 28) break;
  }
  throw new Error('Bingo pending-round list has an invalid BCS length prefix.');
}

export function decodeJasonBingoPendingRoundIds(fields: JasonBingoDynamicField[], originalPackageId: string) {
  const expectedKeyType = `${normalizeMoveAddress(originalPackageId)}::casino::JasonBingoPendingRoundsKey`;
  const matches = fields.filter((field) => normalizeMoveType(field.name.type) === expectedKeyType);
  if (matches.length > 1) throw new Error('The JASON House has duplicate Bingo pending-round fields.');
  const field = matches[0];
  if (!field) return [];
  if (field.name.bcs.length !== 1 || field.name.bcs[0] !== 1) {
    throw new Error('The Bingo pending-round key does not match the expected BCS value.');
  }
  const value = field.value;
  if (!value?.type || !value.type.replace(/\s+/g, '').match(/^vector<0x0*2::object::ID>$/i)
    || !(value.bcs instanceof Uint8Array)) {
    throw new Error('The Bingo pending-round list is missing a valid vector<object::ID> value.');
  }
  const decodedLength = decodeUleb128(value.bcs);
  const { value: count, offset } = decodedLength;
  if (value.bcs.length !== offset + count * 32) {
    throw new Error('The Bingo pending-round list has an invalid BCS payload length.');
  }
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const start = offset + index * 32;
    const bytes = value.bcs.slice(start, start + 32);
    ids.push(`0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`);
  }
  return ids;
}

export function decodeJasonBingoHouseEnabled(fields: JasonBingoDynamicField[], originalPackageId: string) {
  const expectedKeyType = `${normalizeMoveAddress(originalPackageId)}::casino::JasonBingoEnabledKey`;
  const matches = fields.filter((field) => normalizeMoveType(field.name.type) === expectedKeyType);
  if (matches.length > 1) throw new Error('The JASON House has duplicate Bingo release fields.');
  const field = matches[0];
  if (!field) return false;
  if (field.name.bcs.length !== 1 || field.name.bcs[0] !== 1) {
    throw new Error('The Bingo release key does not match the expected BCS value.');
  }
  if (field.value?.type !== 'bool'
    || !(field.value.bcs instanceof Uint8Array)
    || field.value.bcs.length !== 1
    || (field.value.bcs[0] !== 0 && field.value.bcs[0] !== 1)) {
    throw new Error('The Bingo release flag is missing a valid BCS bool value.');
  }
  return field.value.bcs[0] === 1;
}

export function decodeJasonBingoKeeperAddress(fields: JasonBingoDynamicField[], originalPackageId: string) {
  const expectedKeyType = `${normalizeMoveAddress(originalPackageId)}::casino::JasonBingoKeeperKey`;
  const matches = fields.filter((field) => normalizeMoveType(field.name.type) === expectedKeyType);
  if (matches.length > 1) throw new Error('The JASON House has duplicate Bingo keeper fields.');
  const field = matches[0];
  if (!field) return null;
  if (field.name.bcs.length !== 1 || field.name.bcs[0] !== 1) {
    throw new Error('The Bingo keeper key does not match the expected BCS value.');
  }
  if (field.value?.type !== 'address'
    || !(field.value.bcs instanceof Uint8Array)
    || field.value.bcs.length !== 32) {
    throw new Error('The Bingo keeper field is missing a valid 32-byte Sui address.');
  }
  return `0x${Array.from(field.value.bcs, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

export function validateJasonBingoKeeperCandidate(input: {
  candidate: string;
  adminAddress: string;
  revenueRecipient: string;
}) {
  const trimmed = input.candidate.trim();
  if (!/^0x[0-9a-f]{1,64}$/i.test(trimmed)) {
    return { ok: false as const, normalized: '', reason: 'Enter a valid Sui wallet address (0x…).' };
  }
  const normalized = normalizeMoveAddress(trimmed);
  if (normalized === '0x0') {
    return { ok: false as const, normalized: '', reason: 'The Bingo keeper address cannot be the zero address.' };
  }
  if (input.adminAddress && normalized === normalizeMoveAddress(input.adminAddress)) {
    return { ok: false as const, normalized: '', reason: 'The Bingo keeper must be separate from the connected AdminCap wallet.' };
  }
  if (input.revenueRecipient && normalized === normalizeMoveAddress(input.revenueRecipient)) {
    return { ok: false as const, normalized: '', reason: 'The Bingo keeper cannot be the protocol revenue recipient.' };
  }
  const canonical = `0x${trimmed.slice(2).toLowerCase().padStart(64, '0')}`;
  return { ok: true as const, normalized: canonical, reason: '' };
}

export function canEnableJasonBingoOnHouse(input: {
  keeperAddress: string | null;
  house: {
    vaultMist: bigint;
    minBet: bigint;
    maxBet: bigint;
    maxPayoutBps: bigint;
  };
  lockedReserveMist: bigint;
}) {
  if (!input.keeperAddress || normalizeMoveAddress(input.keeperAddress) === '0x0') {
    return { ok: false as const, reason: 'Register a dedicated Bingo keeper wallet before enabling paid Bingo.' };
  }
  if (JASON_BINGO_CARD_PRICE_MIST < input.house.minBet || JASON_BINGO_CARD_PRICE_MIST > input.house.maxBet) {
    return { ok: false as const, reason: 'The 100 JASON card price must fall within the House minimum and maximum bet limits.' };
  }
  if (input.house.maxPayoutBps < BigInt(JASON_BINGO_PAYOUT_BPS)) {
    return { ok: false as const, reason: 'The House payout cap must be at least 1.60× before enabling paid Bingo.' };
  }
  const oneCardReserve = jasonBingoReservePerCardMist();
  if (input.house.vaultMist < input.lockedReserveMist
    || input.house.vaultMist - input.lockedReserveMist < oneCardReserve) {
    return { ok: false as const, reason: 'The free House vault must cover at least 162.5 JASON (one-card reserve) before enabling paid Bingo.' };
  }
  return { ok: true as const, reason: '' };
}
