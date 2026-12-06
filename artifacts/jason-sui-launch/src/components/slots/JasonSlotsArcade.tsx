import { useCallback, useEffect, useRef, useState } from "react";
import { ConnectModal } from "@mysten/dapp-kit-react/ui";
import { useCurrentNetwork, useDAppKit, useWalletConnection } from "@mysten/dapp-kit-react";
import type { SuiClientTypes } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Link } from "wouter";
import { loadCasinoConfig } from "@/lib/casino-config";
import { JASON_SLOTS_MAX_BET_MIST, loadJasonSlotsConfig } from "@/lib/jason-slots-config";
import { getReadClient, getWalletReadClient } from "@/lib/dapp-kit";
import { readFungibleBalance } from "@/lib/sui-coin-discovery";
import SlotArcadeView, {
  type SlotGameId,
  type SlotLastResult,
  type SlotPendingRound,
  type SlotToken,
} from "@/components/slots/SlotArcadeView";

const slotsConfig = loadJasonSlotsConfig();
const casinoConfig = loadCasinoConfig();
const SUI_TYPE = "0x2::sui::SUI";
const GAS_BUDGET = 50_000_000n;
const SUI_SLOTS_MAX_BET_MIST = 100_000_000n;
const GAME_IDS: SlotGameId[] = [
  "afterburn",
  "tidal-vault",
  "sunforge",
  "chronodrift",
  "jadefire-fortune",
];
const TOKEN_DECIMALS: Record<SlotToken, number> = { SUI: 9, JASON: 6 };

type SlotHouseState = {
  paused: boolean;
  minBet: bigint;
  maxBet: bigint;
  round: bigint;
  vault: bigint;
  lockedReserve: bigint;
};

type SlotClaim = { id: string; amount: bigint; token: SlotToken; packageId: string };
type SlotDeployment = {
  packageId: string;
  typeOriginPackageId: string;
  suiHouseId: string;
  jasonHouseId: string;
  unifiedPackage: boolean;
};
type OwnedSlotState = { pending: SlotPendingRound[]; claims: SlotClaim[] };
type EventRecord = {
  eventType?: string;
  json?: unknown;
  parsedJson?: unknown;
  eventJson?: unknown;
  parsed?: unknown;
};
type SlotObjectRef = { objectId: string; version: string; digest: string };

function coinTypeFor(token: SlotToken) {
  return token === "SUI" ? SUI_TYPE : slotsConfig.jasonCoinType;
}

function houseIdFor(token: SlotToken) {
  return token === "SUI" ? slotsConfig.suiHouseId : slotsConfig.jasonHouseId;
}

function slotDeployments(): SlotDeployment[] {
  const deployments: SlotDeployment[] = [];
  if (slotsConfig.packageId && slotsConfig.suiHouseId && slotsConfig.jasonHouseId) {
    deployments.push({
      packageId: slotsConfig.packageId,
      typeOriginPackageId: slotsConfig.typeOriginPackageId,
      suiHouseId: slotsConfig.suiHouseId,
      jasonHouseId: slotsConfig.jasonHouseId,
      unifiedPackage: slotsConfig.unifiedPackage,
    });
  }
  if (
    slotsConfig.network !== "mainnet"
    &&
    slotsConfig.legacyPackageId
    && slotsConfig.legacySuiHouseId
    && slotsConfig.legacyJasonHouseId
    && !deployments.some((deployment) => normalizeType(deployment.packageId) === normalizeType(slotsConfig.legacyPackageId))
  ) {
    deployments.push({
      packageId: slotsConfig.legacyPackageId,
      typeOriginPackageId: slotsConfig.legacyTypeOriginPackageId || slotsConfig.legacyPackageId,
      suiHouseId: slotsConfig.legacySuiHouseId,
      jasonHouseId: slotsConfig.legacyJasonHouseId,
      unifiedPackage: false,
    });
  }
  return deployments;
}

function normalizeType(value: string) {
  return value
    .replace(/0x([0-9a-f]{1,64})/gi, (_match, address: string) => `0x${address.padStart(64, "0")}`)
    .replace(/\s+/g, "")
    .toLowerCase();
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") return {};
  const object = value as Record<string, unknown>;
  if (object.fields && typeof object.fields === "object") {
    return object.fields as Record<string, unknown>;
  }
  return object;
}

function scalar(value: unknown): string {
  if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") {
    return String(value);
  }
  if (value && typeof value === "object") {
    const object = record(value);
    if (object.value !== undefined) return scalar(object.value);
    if (object.bytes !== undefined) return scalar(object.bytes);
    if (object.id !== undefined) return scalar(object.id);
  }
  return "";
}

function bigintField(value: unknown, label: string) {
  const text = scalar(value);
  if (!/^\d+$/.test(text)) throw new Error(`The confirmed ${label} field is invalid.`);
  return BigInt(text);
}

function numberField(value: unknown, label: string) {
  const parsed = Number(scalar(value));
  if (!Number.isSafeInteger(parsed)) throw new Error(`The confirmed ${label} field is invalid.`);
  return parsed;
}

function addressField(value: unknown) {
  const text = scalar(value);
  if (!/^0x[0-9a-f]{1,64}$/i.test(text)) return "";
  return `0x${text.slice(2).padStart(64, "0").toLowerCase()}`;
}

function boolField(value: unknown) {
  return value === true || scalar(value).toLowerCase() === "true";
}

function vectorField(value: unknown, label: string): unknown[] {
  const candidates = [value];
  for (let depth = 0; depth < 5 && candidates.length; depth += 1) {
    const candidate = candidates.shift();
    if (Array.isArray(candidate)) return candidate;
    if (ArrayBuffer.isView(candidate) && !(candidate instanceof DataView)) {
      return Array.from(candidate as unknown as ArrayLike<unknown>);
    }
    if (typeof candidate === "string") {
      const text = candidate.trim();
      if (text.startsWith("[") || text.startsWith("{")) {
        try {
          candidates.push(JSON.parse(text));
        } catch {
          // Keep trying supported wrapper shapes before rejecting the vector.
        }
      } else if (/^(?:[a-z0-9+/]{4})*(?:[a-z0-9+/]{2}==|[a-z0-9+/]{3}=)?$/i.test(text)) {
        try {
          candidates.push(Array.from(atob(text), (character) => character.charCodeAt(0)));
        } catch {
          // Malformed base64 is rejected below rather than treated as an outcome.
        }
      }
      continue;
    }
    const object = record(candidate);
    for (const key of ["contents", "value", "bytes"]) {
      const nested = object[key];
      if (Array.isArray(nested) || ArrayBuffer.isView(nested)) {
        candidates.push(nested);
      } else if (typeof nested === "string") {
        candidates.push(nested);
      } else if (nested && typeof nested === "object") {
        candidates.push(nested);
      }
    }
  }
  throw new Error(`The confirmed ${label} vector is invalid.`);
}

function parseUnits(value: string, decimals: number): bigint | null {
  const match = value.trim().match(/^(\d+)(?:\.(\d*))?$/);
  if (!match || (match[2] ?? "").length > decimals) return null;
  const fraction = (match[2] ?? "").padEnd(decimals, "0");
  return BigInt(match[1]) * 10n ** BigInt(decimals) + BigInt(fraction || "0");
}

function formatUnits(value: bigint, decimals: number, maxDecimals = 5) {
  const scale = 10n ** BigInt(decimals);
  const whole = value / scale;
  const fraction = (value % scale).toString().padStart(decimals, "0").slice(0, maxDecimals).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

function normalizeGameCode(value: unknown): SlotGameId {
  const code = numberField(value, "game");
  const game = GAME_IDS[code];
  if (!game) throw new Error("The confirmed event contains an unknown slot game.");
  return game;
}

function eventData(event: EventRecord | undefined) {
  if (!event) return null;
  const raw = event.json ?? event.parsedJson ?? event.eventJson ?? event.parsed;
  if (typeof raw === "string") {
    try {
      return record(JSON.parse(raw));
    } catch {
      return null;
    }
  }
  return record(raw);
}

function findEvent(events: EventRecord[] | undefined, suffix: string) {
  return events?.find((event) => event.eventType?.endsWith(`::${suffix}`));
}

function asU8Vector(value: unknown, label: string) {
  const values = vectorField(value, label).map((item) => numberField(item, label));
  if (values.some((item) => item < 0 || item > 255)) {
    throw new Error(`The confirmed ${label} vector contains an invalid value.`);
  }
  return values;
}

function assertGrid(values: number[], label: string) {
  if (values.length !== 15 || values.some((value) => value > 7)) {
    throw new Error(`The confirmed ${label} grid is invalid.`);
  }
}

function expectedBonusStepCount(gameId: SlotGameId, count: number) {
  if (gameId === "jadefire-fortune") return count >= 4 && count <= 10;
  const expected = gameId === "tidal-vault" || gameId === "chronodrift" ? 3 : 4;
  return count === expected;
}

function formatPending(
  objectId: string,
  fields: Record<string, unknown>,
  token: SlotToken,
  deployment: SlotDeployment,
): SlotPendingRound {
  const gameId = normalizeGameCode(fields.game);
  const deadlineMs = bigintField(fields.reveal_deadline_ms, "reveal deadline");
  const now = Date.now();
  return {
    id: objectId,
    packageId: deployment.packageId,
    typeOriginPackageId: deployment.typeOriginPackageId,
    houseId: token === "SUI" ? deployment.suiHouseId : deployment.jasonHouseId,
    unifiedPackage: deployment.unifiedPackage,
    round: "Pending",
    gameId,
    stake: formatUnits(bigintField(fields.wager, "wager"), TOKEN_DECIMALS[token]),
    token,
    expiresAt: new Date(Number(deadlineMs)).toLocaleString(),
    expireAtEpochMs: Number(deadlineMs),
    revealAvailable: BigInt(now) <= deadlineMs,
    expireAvailable: BigInt(now) > deadlineMs + 10_000n,
  };
}

function createdObjectRef(effects: SuiClientTypes.TransactionEffects | undefined, objectId: string): SlotObjectRef | undefined {
  const change = effects?.changedObjects.find((item) =>
    addressField(item.objectId) === addressField(objectId) &&
    item.idOperation === "Created" &&
    item.outputState === "ObjectWrite",
  );
  if (!change?.outputVersion || !change.outputDigest) return undefined;
  return { objectId: change.objectId, version: change.outputVersion, digest: change.outputDigest };
}

function commitmentWasDeleted(effects: SuiClientTypes.TransactionEffects | undefined, objectId: string) {
  return Boolean(effects?.changedObjects.some((item) =>
    addressField(item.objectId) === addressField(objectId) &&
    item.idOperation === "Deleted" &&
    item.outputState === "DoesNotExist",
  ));
}

async function loadOwnedSlots(network: NonNullable<typeof slotsConfig.network>, owner: string): Promise<OwnedSlotState> {
  const client = getWalletReadClient(network);
  const pending: SlotPendingRound[] = [];
  const claims: SlotClaim[] = [];
  const deployments = slotDeployments();
  if (deployments.length === 0) {
    throw new Error("No configured casino slots package is available to inspect.");
  }
  let cursor: string | null = null;

  do {
    const page: SuiClientTypes.ListOwnedObjectsResponse<{ json: true }> = await client.listOwnedObjects({
      owner,
      limit: 50,
      cursor,
      include: { json: true } as const,
    });
    for (const owned of page.objects) {
      const type = normalizeType(owned.type);
      const fields = record(owned.json);
      for (const deployment of deployments) {
        for (const token of ["SUI", "JASON"] as const) {
          const pendingType = normalizeType(`${deployment.typeOriginPackageId}::slots::SlotCommitment<${coinTypeFor(token)}>`);
          const payoutType = normalizeType(`${deployment.typeOriginPackageId}::slots::SlotPayout<${coinTypeFor(token)}>`);
          const expectedHouseId = token === "SUI" ? deployment.suiHouseId : deployment.jasonHouseId;
          if (type === pendingType) {
            if (
              addressField(fields.player) !== addressField(owner) ||
              addressField(fields.house_id) !== addressField(expectedHouseId)
            ) {
              throw new Error("A wallet-owned slot commitment does not match its owner or configured house.");
            }
            pending.push({
              ...formatPending(owned.objectId, fields, token, deployment),
              objectRef: { objectId: owned.objectId, version: owned.version, digest: owned.digest },
            });
          } else if (type === payoutType) {
            claims.push({
              id: owned.objectId,
              amount: bigintField(fields.amount, "payout"),
              token,
              packageId: deployment.packageId,
            });
          }
        }
      }
    }
    cursor = page.hasNextPage ? page.cursor : null;
    if (page.hasNextPage && !cursor) {
      throw new Error("The wallet returned an incomplete owned-object page.");
    }
  } while (cursor);

  pending.sort((left, right) => Number(left.expiresAt ? Date.parse(left.expiresAt) : 0) - Number(right.expiresAt ? Date.parse(right.expiresAt) : 0));
  claims.sort((left, right) => left.id.localeCompare(right.id));
  return { pending, claims };
}

async function readSlotHouse(
  network: NonNullable<typeof slotsConfig.network>,
  token: SlotToken,
): Promise<SlotHouseState> {
  const response = await getReadClient(network).getObject({
    objectId: houseIdFor(token),
    include: { json: true },
  });
  const object = (response as unknown as {
    object?: { type?: string; json?: unknown };
  }).object;
  if (!object?.type || !object.json) throw new Error(`${token} slot house type and fields were not returned by the Sui read service.`);
  const expectedType = normalizeType(slotsConfig.unifiedPackage
    ? `${slotsConfig.typeOriginPackageId}::casino::${token === "SUI" ? "House" : "JasonHouse"}`
    : `${slotsConfig.typeOriginPackageId}::slots::SlotHouse<${coinTypeFor(token)}>`);
  if (object.type && normalizeType(object.type) !== expectedType) {
    throw new Error(`${token} House ID does not match the configured ${slotsConfig.unifiedPackage ? "unified casino" : "legacy slots"} package.`);
  }
  const fields = record(object.json);
  const vault = bigintField(fields.vault, "house reserve");
  const lockedReserve = bigintField(fields.locked_reserve, "locked reserve");
  if (vault < lockedReserve) throw new Error(`${token} house reserves do not cover outstanding commitments.`);
  return {
    paused: boolField(fields.paused),
    minBet: bigintField(fields.min_bet, "minimum wager"),
    maxBet: bigintField(fields.max_bet, "maximum wager"),
    round: bigintField(fields.round, "round"),
    vault,
    lockedReserve,
  };
}

function pause(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function waitForSlotCommitment(
  network: NonNullable<typeof slotsConfig.network>,
  round: SlotPendingRound,
  player: string,
): Promise<SlotObjectRef> {
  const client = getWalletReadClient(network);
  const expectedType = normalizeType(
    `${round.typeOriginPackageId || slotsConfig.typeOriginPackageId}::slots::SlotCommitment<${coinTypeFor(round.token)}>`,
  );
  const expectedStake = parseUnits(round.stake, TOKEN_DECIMALS[round.token]);
  let lastReadError = "";

  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      const response = await client.getObject({
        objectId: round.id,
        include: { json: true },
      });
      const object = (response as unknown as {
        object?: { objectId?: string; version?: string; digest?: string; type?: string; json?: unknown };
      }).object;

      if (object?.type && object.json) {
        if (normalizeType(object.type) !== expectedType) {
          throw new Error("The committed object is not a SlotCommitment for this slots package.");
        }
        const fields = record(object.json);
        if (
          addressField(object.objectId) !== addressField(round.id) ||
          addressField(fields.player) !== addressField(player) ||
          addressField(fields.house_id) !== addressField(round.houseId || houseIdFor(round.token)) ||
          numberField(fields.game, "game") !== GAME_IDS.indexOf(round.gameId) ||
          expectedStake === null ||
          bigintField(fields.wager, "wager") !== expectedStake
        ) {
          throw new Error("The confirmed commitment does not match this player's wager. The round was left pending for safety.");
        }
        if (!object.version || !object.digest) {
          lastReadError = "The commitment is visible, but its exact version and digest are not available yet.";
        } else {
          return { objectId: object.objectId!, version: object.version, digest: object.digest };
        }
      }
      lastReadError = "The commitment has not appeared in the Sui read service yet.";
    } catch (error) {
      const message = errorText(error);
      if (
        message.includes("not a SlotCommitment") ||
        message.includes("does not match this player's wager")
      ) {
        throw error;
      }
      lastReadError = message;
    }

    if (attempt < 7) await pause(250 * (attempt + 1));
  }

  throw new Error(
    `The stake is confirmed, but its commitment is not visible to the Sui read service yet. It remains pending; wait a few seconds, then use “Reveal committed round”. ${lastReadError}`,
  );
}

function validateSlotResult(
  events: EventRecord[] | undefined,
  expectedPlayer: string,
  expectedGame: SlotGameId,
  expectedStake: bigint,
  token: SlotToken,
  digest: string,
) {
  const roundEvent = findEvent(events, "SlotRoundEvent");
  const data = eventData(roundEvent);
  if (!data) throw new Error("Confirmed reveal is missing its SlotRoundEvent; no result was displayed.");

  const player = addressField(data.player);
  const gameId = normalizeGameCode(data.game);
  const stake = bigintField(data.stake, "stake");
  const basePayout = bigintField(data.base_payout, "base payout");
  const bonusPayout = bigintField(data.bonus_payout, "bonus payout");
  const payout = bigintField(data.payout, "total payout");
  const fee = bigintField(data.fee, "fee");
  const round = bigintField(data.round, "round");
  const won = boolField(data.won);
  const bonusKind = numberField(data.bonus_kind, "bonus type");
  const reels = asU8Vector(data.reels, "reels");
  assertGrid(reels, "base-game");
  const winningLines = asU8Vector(data.winning_lines, "winning lines");
  const bonusGrids = vectorField(data.bonus_grids, "bonus grids").map((grid, index) =>
    asU8Vector(grid, `bonus grid ${index + 1}`),
  );
  const bonusLines = vectorField(data.bonus_lines, "bonus lines").map((lines, index) =>
    asU8Vector(lines, `bonus lines ${index + 1}`),
  );
  const bonusPayouts = vectorField(data.bonus_payouts, "bonus payouts").map((amount) =>
    bigintField(amount, "bonus payout"),
  );
  const bonusMultipliers = asU8Vector(data.bonus_multipliers, "bonus multipliers");
  const expandedReels = asU8Vector(data.expanded_reels, "expanded reels");
  const prizeCodes = asU8Vector(data.bonus_prize_codes, "bonus prize codes");
  const bonusPayoutTotal = bonusPayouts.reduce((total, amount) => total + amount, 0n);
  const bonusTriggered = bonusKind !== 0;
  const gameCode = GAME_IDS.indexOf(gameId);

  if (
    player !== addressField(expectedPlayer) ||
    gameId !== expectedGame ||
    stake !== expectedStake ||
    round < 1n ||
    payout !== basePayout + bonusPayout ||
    bonusPayoutTotal !== bonusPayout ||
    basePayout > stake * 25n ||
    bonusPayout > stake * 25n - basePayout ||
    fee !== (stake * 250n) / 10_000n ||
    won !== (payout > 0n) ||
    winningLines.some((line) => line > 9) ||
    [bonusGrids.length, bonusLines.length, bonusPayouts.length, bonusMultipliers.length, expandedReels.length, prizeCodes.length]
      .some((length) => length !== bonusGrids.length)
  ) {
    throw new Error("The confirmed slot event does not match the committed player, game, wager, or payout fields.");
  }

  if (
    (bonusTriggered && bonusKind !== gameCode + 1) ||
    (!bonusTriggered && bonusGrids.length !== 0) ||
    (bonusTriggered && !expectedBonusStepCount(gameId, bonusGrids.length))
  ) {
    throw new Error("The confirmed bonus type does not match the selected game.");
  }
  for (let index = 0; index < bonusGrids.length; index += 1) {
    if (gameId === "tidal-vault") {
      if (
        bonusGrids[index].length !== 0 ||
        bonusLines[index].length !== 0 ||
        bonusMultipliers[index] !== 0 ||
        expandedReels[index] !== 255 ||
        prizeCodes[index] > 7
      ) {
        throw new Error("The confirmed Tidal Vault prize data is invalid.");
      }
    } else {
      assertGrid(bonusGrids[index], `bonus ${index + 1}`);
      const expectedMultiplier = gameId === "chronodrift" ? index + 1 : 1;
      const expandsReel = gameId !== "chronodrift";
      if (
        bonusLines[index].some((line) => line > 9) ||
        bonusMultipliers[index] !== expectedMultiplier ||
        (expandsReel
          ? expandedReels[index] > 4
          : expandedReels[index] !== 255) ||
        prizeCodes[index] !== 255
      ) {
        throw new Error("The confirmed bonus multiplier or expanded reel is invalid.");
      }
    }
  }
  const payoutEvent = findEvent(events, "SlotPayoutCreatedEvent");
  let payoutObject: { id: string; amount: string } | null = null;
  if (payout > 0n) {
    const payoutData = eventData(payoutEvent);
    if (
      !payoutData ||
      addressField(payoutData.player) !== player ||
      bigintField(payoutData.amount, "payout object amount") !== payout ||
      bigintField(payoutData.round, "payout round") !== round ||
      !/^0x[0-9a-f]{1,64}$/i.test(scalar(payoutData.payout_id))
    ) {
      throw new Error("The confirmed win is missing a matching owned payout object; no win was displayed.");
    }
    payoutObject = { id: scalar(payoutData.payout_id), amount: formatUnits(payout, TOKEN_DECIMALS[token]) };
  } else if (payoutEvent) {
    throw new Error("The confirmed no-payout round unexpectedly created a payout object.");
  }

  const bonusSteps = bonusPayouts.map((amount, index) => ({
    kind: gameId === "tidal-vault" ? "vault-pick" as const : "free-spin" as const,
    grid: bonusGrids[index],
    winningLines: bonusLines[index],
    payout: formatUnits(amount, TOKEN_DECIMALS[token]),
    multiplier: bonusMultipliers[index],
    expandedReel: expandedReels[index] === 255 ? null : expandedReels[index],
    prizeCode: prizeCodes[index] === 255 ? null : prizeCodes[index],
  }));
  const netChange = payout - stake - fee;
  const netOutcome = netChange > 0n
    ? "Net win" as const
    : netChange === 0n
      ? "Break even" as const
      : payout > 0n
        ? "Partial return" as const
        : "No payout" as const;
  const result: SlotLastResult = {
    digest,
    round: round.toString(),
    gameId,
    token,
    stake: formatUnits(stake, TOKEN_DECIMALS[token]),
    fee: formatUnits(fee, TOKEN_DECIMALS[token]),
    basePayout: formatUnits(basePayout, TOKEN_DECIMALS[token]),
    bonusPayout: formatUnits(bonusPayout, TOKEN_DECIMALS[token]),
    payout: formatUnits(payout, TOKEN_DECIMALS[token]),
    totalPayout: formatUnits(payout, TOKEN_DECIMALS[token]),
    netChange: `${netChange > 0n ? "+" : netChange < 0n ? "-" : ""}${formatUnits(netChange < 0n ? -netChange : netChange, TOKEN_DECIMALS[token])}`,
    netOutcome,
    won,
    grid: reels,
    winningLines,
    bonusTriggered,
    bonusSteps,
  };
  return { result, payoutObject };
}

function errorText(error: unknown) {
  if (error instanceof Error) return error.message;
  return String(error);
}

export default function JasonSlotsArcade() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const currentNetwork = useCurrentNetwork();
  const account = connection.account;
  const walletAddress = account?.address ?? null;
  const initialToken: SlotToken = slotsConfig.network === "testnet" && slotsConfig.wageringEnabled
    ? "SUI"
    : casinoConfig.jasonEnabled ? "JASON" : "SUI";
  const [gameId, setGameId] = useState<SlotGameId>(() => {
    const requested = new URLSearchParams(window.location.search).get("game");
    return GAME_IDS.includes(requested as SlotGameId) ? requested as SlotGameId : "afterburn";
  });
  const [token, setToken] = useState<SlotToken>(initialToken);
  const [stake, setStake] = useState(() => initialToken === "JASON" ? "1" : "0.01");
  const [balances, setBalances] = useState<Record<SlotToken, bigint | null>>({ SUI: null, JASON: null });
  const [houses, setHouses] = useState<Record<SlotToken, SlotHouseState | null>>({ SUI: null, JASON: null });
  const [houseError, setHouseError] = useState<string | null>(null);
  const [pendingRounds, setPendingRounds] = useState<SlotPendingRound[]>([]);
  const [pendingScanReady, setPendingScanReady] = useState(!walletAddress);
  const [pendingScanError, setPendingScanError] = useState<string | null>(null);
  const [claims, setClaims] = useState<SlotClaim[]>([]);
  const [lastResult, setLastResult] = useState<SlotLastResult | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isReelSpinning, setIsReelSpinning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [walletModalNonce, setWalletModalNonce] = useState(0);
  const submittingRef = useRef(false);

  const networkReady = Boolean(slotsConfig.network && currentNetwork === slotsConfig.network);
  const houseReady = Boolean(houses.SUI && houses.JASON);
  const selectedHouse = houses[token];
  const enabled = slotsConfig.enabled && houseReady;
  const housePaused = !selectedHouse || selectedHouse.paused;
  const jasonLiveCapExceeded = Boolean(
    !slotsConfig.unifiedPackage && houses.JASON && houses.JASON.maxBet > JASON_SLOTS_MAX_BET_MIST,
  );
  const maximumStake = selectedHouse
    ? formatUnits(
      selectedHouse.maxBet < (token === "SUI" ? SUI_SLOTS_MAX_BET_MIST : JASON_SLOTS_MAX_BET_MIST)
        ? selectedHouse.maxBet
        : token === "SUI" ? SUI_SLOTS_MAX_BET_MIST : JASON_SLOTS_MAX_BET_MIST,
      TOKEN_DECIMALS[token],
    )
    : null;
  const liveMaximumStake = selectedHouse
    ? formatUnits(selectedHouse.maxBet, TOKEN_DECIMALS[token])
    : null;
  const selectedBalance = balances[token];
  const claim = claims[0]
    ? {
        id: claims[0].id,
        amount: formatUnits(claims[0].amount, TOKEN_DECIMALS[claims[0].token]),
        token: claims[0].token,
      }
    : null;

  const refreshOwned = useCallback(async () => {
    if (!walletAddress || !slotsConfig.network || !slotsConfig.enabled) {
      setPendingRounds([]);
      setClaims([]);
      setPendingScanReady(true);
      setPendingScanError(null);
      return;
    }
    setPendingScanReady(false);
    setPendingScanError(null);
    try {
      const owned = await loadOwnedSlots(slotsConfig.network, walletAddress);
      setPendingRounds(owned.pending);
      setClaims(owned.claims);
      setPendingScanReady(true);
    } catch (error) {
      setPendingScanReady(false);
      const message = `Could not verify pending rounds and payout objects: ${errorText(error)}`;
      setPendingScanError(message);
      setErrorMessage(message);
    }
  }, [walletAddress]);

  const refreshBalances = useCallback(async () => {
    if (!walletAddress || !slotsConfig.network) {
      setBalances({ SUI: null, JASON: null });
      return;
    }
    try {
      const client = getWalletReadClient(slotsConfig.network);
      const [sui, jason] = await Promise.all([
        readFungibleBalance(client, walletAddress, SUI_TYPE),
        readFungibleBalance(client, walletAddress, slotsConfig.jasonCoinType),
      ]);
      setBalances({ SUI: sui, JASON: jason });
    } catch (error) {
      setErrorMessage(`Wallet balance could not be refreshed: ${errorText(error)}`);
    }
  }, [walletAddress]);

  useEffect(() => {
    let active = true;
    if (!slotsConfig.enabled || !slotsConfig.network) {
      setHouses({ SUI: null, JASON: null });
      setHouseError(slotsConfig.error);
      return;
    }
    setHouseError(null);
    Promise.all([
      readSlotHouse(slotsConfig.network, "SUI"),
      readSlotHouse(slotsConfig.network, "JASON"),
    ]).then(([sui, jason]) => {
      if (active) setHouses({ SUI: sui, JASON: jason });
    }).catch((error) => {
      if (active) {
        setHouses({ SUI: null, JASON: null });
        setHouseError(errorText(error));
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    void refreshBalances();
    void refreshOwned();
  }, [refreshBalances, refreshOwned]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setPendingRounds((current) => current.map((round) => {
        if (!round.expireAtEpochMs) return round;
        return {
          ...round,
          revealAvailable: now <= round.expireAtEpochMs,
          expireAvailable: now > round.expireAtEpochMs + 10_000,
        };
      }));
    }, 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const changeGame = (next: SlotGameId) => {
    setGameId(next);
  };

  const signAndConfirm = async (tx: Transaction, client: ReturnType<typeof getWalletReadClient>) => {
    const resolved = Transaction.from(await tx.build({ client }));
    const submitted = await dAppKit.signAndExecuteTransaction({
      transaction: await resolved.toJSON(),
    });
    if ("FailedTransaction" in submitted) {
      throw new Error(submitted.FailedTransaction?.status.error?.message || "The wallet transaction failed.");
    }
    const digest = submitted.Transaction.digest;
    const confirmation = await dAppKit.getClient(slotsConfig.network!).waitForTransaction({
      digest,
      include: { events: true, effects: true },
    });
    if (!("Transaction" in confirmation) || !confirmation.Transaction) {
      throw new Error(`Transaction ${digest} was submitted, but its confirmed result could not be read.`);
    }
    return {
      digest,
      events: confirmation.Transaction.events as EventRecord[] | undefined,
      effects: confirmation.Transaction.effects,
    };
  };

  const revealPendingRound = async (round: SlotPendingRound) => {
    setLastResult((current) => current?.gameId === round.gameId ? null : current);
    if (!slotsConfig.wageringEnabled) throw new Error(slotsConfig.wageringLockReason);
    if (!account || !slotsConfig.enabled || !slotsConfig.network) throw new Error("Connect a wallet and configure the new slots package first.");
    if (currentNetwork !== slotsConfig.network) {
      dAppKit.switchNetwork(slotsConfig.network);
      throw new Error(`Switch the wallet to ${slotsConfig.network} before revealing this round.`);
    }
    if (!round.revealAvailable) throw new Error("This commitment is past its reveal deadline and can no longer be revealed.");
    const client = getWalletReadClient(slotsConfig.network);
    const commitmentRef = round.objectRef ?? await waitForSlotCommitment(slotsConfig.network, round, account.address);
    const coinType = coinTypeFor(round.token);
    const tx = new Transaction();
    tx.setSender(account.address);
    tx.setGasBudget(GAS_BUDGET);
    tx.moveCall(round.unifiedPackage
      ? {
          target: `${round.packageId || slotsConfig.packageId}::slots::reveal_${round.token.toLowerCase()}_slot_spin`,
          arguments: [
            tx.objectRef(commitmentRef),
            tx.object(round.houseId || houseIdFor(round.token)),
            tx.object("0x8"),
            tx.object("0x6"),
          ],
        }
      : {
          target: `${round.packageId || slotsConfig.packageId}::slots::reveal_slot_spin_safe`,
          typeArguments: [coinType],
          arguments: [
            tx.objectRef(commitmentRef),
            tx.object(round.houseId || houseIdFor(round.token)),
            tx.object("0x8"),
            tx.object("0x6"),
          ],
        });
    const { digest, events, effects } = await signAndConfirm(tx, client);
    let validated: ReturnType<typeof validateSlotResult>;
    try {
      validated = validateSlotResult(
        events,
        account.address,
        round.gameId,
        parseUnits(round.stake, TOKEN_DECIMALS[round.token]) ?? 0n,
        round.token,
        digest,
      );
    } catch (error) {
      if (!commitmentWasDeleted(effects, round.id)) throw error;
      await Promise.all([refreshOwned(), refreshBalances()]);
      setPendingRounds((current) => current.filter((item) => item.id !== round.id));
      setStatusMessage(`Round reveal ${digest} is confirmed and the commitment is closed. Its result event could not be decoded safely, so no reels or win/loss are shown.`);
      setErrorMessage(errorText(error));
      return;
    }
    const { result, payoutObject } = validated;
    setLastResult(result);
    if (payoutObject) {
      setClaims((current) => [
        {
          id: payoutObject.id,
          amount: parseUnits(payoutObject.amount, TOKEN_DECIMALS[round.token]) ?? 0n,
          token: round.token,
          packageId: round.packageId || slotsConfig.packageId,
        },
        ...current.filter((item) => item.id !== payoutObject.id),
      ]);
    }
    setPendingRounds((current) => current.filter((item) => item.id !== round.id));
    setStatusMessage(result.won
      ? `Round ${result.round} confirmed. Review the gross payout and net balance change below.`
      : `Round ${result.round} confirmed. No payout was created.`);
    setErrorMessage(null);
    await refreshBalances();
  };

  const spin = async () => {
    if (submittingRef.current) return;
    if (!slotsConfig.wageringEnabled) {
      setErrorMessage(slotsConfig.wageringLockReason);
      return;
    }
    if (!slotsConfig.enabled || !slotsConfig.network || !enabled) {
      setErrorMessage(houseError || slotsConfig.error || "The casino slots package and both asset Houses must be configured.");
      return;
    }
    if (!account) {
      setWalletPickerOpen(true);
      return;
    }
    if (!networkReady) {
      dAppKit.switchNetwork(slotsConfig.network);
      setErrorMessage(`Switch the connected wallet to ${slotsConfig.network} before playing.`);
      return;
    }
    if (!pendingScanReady) {
      setErrorMessage("Wait until this wallet's pending rounds and payout objects have been checked.");
      return;
    }
    if (pendingRounds.length > 0) {
      setErrorMessage("Settle the wallet's existing committed round before starting another spin.");
      return;
    }
    const selected = houses[token];
    if (!selected || selected.paused) {
      setErrorMessage(`${token} slot house is paused or unavailable.`);
      return;
    }
    if (!slotsConfig.unifiedPackage && token === "JASON" && selected.maxBet > JASON_SLOTS_MAX_BET_MIST) {
      setErrorMessage(
        `JASON spins are locked because the live house maximum exceeds the shared ceiling of 2,500 JASON. The live configured maximum may be lower; an admin must lower the on-chain limit before play.`,
      );
      return;
    }
    const amount = parseUnits(stake, TOKEN_DECIMALS[token]);
    if (amount === null || amount <= 0n) {
      setErrorMessage(`Enter a positive ${token} amount with no more than ${TOKEN_DECIMALS[token]} decimal places.`);
      return;
    }
    const immutableMaxBet = token === "SUI" ? SUI_SLOTS_MAX_BET_MIST : JASON_SLOTS_MAX_BET_MIST;
    const effectiveMaxBet = selected.maxBet < immutableMaxBet ? selected.maxBet : immutableMaxBet;
    if (amount < selected.minBet || amount > effectiveMaxBet) {
      setErrorMessage(`The ${token} house accepts stakes from ${formatUnits(selected.minBet, TOKEN_DECIMALS[token])} to ${formatUnits(effectiveMaxBet, TOKEN_DECIMALS[token])}${token === "JASON" ? " JASON per spin" : " SUI"}.`);
      return;
    }
    const fee = amount * 250n / 10_000n;
    const reserve = amount * 2_500n / 100n + fee;
    if (selected.vault - selected.lockedReserve < reserve) {
      setErrorMessage(`The ${token} slot house does not have enough uncommitted reserve for this maximum-payout wager.`);
      return;
    }
    submittingRef.current = true;
    setIsBusy(true);
    setIsReelSpinning(true);
    setLastResult(null);
    setErrorMessage(null);
    setStatusMessage("Preparing the stake-lock transaction. A separate wallet approval is required to reveal the result.");
    let committedRound: SlotPendingRound | null = null;
    try {
      const client = getWalletReadClient(slotsConfig.network);
      const [balance, gasBalance] = await Promise.all([
        readFungibleBalance(client, account.address, coinTypeFor(token)),
        readFungibleBalance(client, account.address, SUI_TYPE),
      ]);
      if (balance < amount) throw new Error(`Wallet balance is below the requested ${token} stake.`);
      if (gasBalance < GAS_BUDGET || (token === "SUI" && gasBalance - amount < GAS_BUDGET)) {
        throw new Error("Keep at least 0.05 SUI available for transaction gas in addition to a SUI wager.");
      }

      const commitTx = new Transaction();
      commitTx.setSender(account.address);
      commitTx.setGasBudget(GAS_BUDGET);
      const wager = token === "SUI"
        ? commitTx.splitCoins(commitTx.gas, [amount])[0]
        : commitTx.coin({ balance: amount, type: coinTypeFor(token) });
      commitTx.moveCall(slotsConfig.unifiedPackage
        ? {
            target: `${slotsConfig.packageId}::slots::commit_${token.toLowerCase()}_slot_spin`,
            arguments: [
              commitTx.object(houseIdFor(token)),
              commitTx.pure.u8(GAME_IDS.indexOf(gameId)),
              wager,
              commitTx.object("0x6"),
            ],
          }
        : {
            target: `${slotsConfig.packageId}::slots::commit_slot_spin`,
            typeArguments: [coinTypeFor(token)],
            arguments: [
              commitTx.object(houseIdFor(token)),
              commitTx.pure.u8(GAME_IDS.indexOf(gameId)),
              wager,
              commitTx.object("0x6"),
            ],
          });
      const { digest: commitDigest, events, effects } = await signAndConfirm(commitTx, client);
      const committedData = eventData(findEvent(events, "SlotRoundCommittedEvent"));
      if (
        !committedData ||
        addressField(committedData.player) !== addressField(account.address) ||
        addressField(committedData.house_id) !== addressField(houseIdFor(token)) ||
        normalizeGameCode(committedData.game) !== gameId ||
        bigintField(committedData.stake, "committed stake") !== amount
      ) {
        await refreshOwned();
        throw new Error(`Commit ${commitDigest} confirmed, but its commitment event could not be validated. Do not submit another wager until the pending object is reviewed.`);
      }
      const commitmentId = scalar(committedData.commitment_id);
      if (!/^0x[0-9a-f]{1,64}$/i.test(commitmentId)) {
        await refreshOwned();
        throw new Error(`Commit ${commitDigest} confirmed without a valid commitment ID. Do not submit another wager until the wallet's objects are checked.`);
      }
      const pending: SlotPendingRound = {
        id: commitmentId,
        objectRef: createdObjectRef(effects, commitmentId),
        packageId: slotsConfig.packageId,
        typeOriginPackageId: slotsConfig.typeOriginPackageId,
        houseId: houseIdFor(token),
        unifiedPackage: slotsConfig.unifiedPackage,
        round: "Pending",
        gameId,
        stake: formatUnits(amount, TOKEN_DECIMALS[token]),
        token,
        expiresAt: new Date(Number(bigintField(committedData.reveal_deadline_ms, "reveal deadline"))).toLocaleString(),
        expireAtEpochMs: Number(bigintField(committedData.reveal_deadline_ms, "reveal deadline")),
        revealAvailable: true,
        expireAvailable: false,
      };
      committedRound = pending;
      setPendingRounds((current) => [pending, ...current.filter((item) => item.id !== commitmentId)]);
      setStatusMessage("Stake confirmed. The result is locked; approve the reveal to show the verified result.");
      await revealPendingRound(pending);
    } catch (error) {
      setErrorMessage(errorText(error));
      if (committedRound) {
        const knownRound = committedRound;
        setPendingRounds((current) => [knownRound, ...current.filter((item) => item.id !== knownRound.id)]);
        setPendingScanReady(true);
        setPendingScanError(null);
      } else if (errorText(error).includes("Commit ") || pendingRounds.length > 0) {
        await refreshOwned();
      }
    } finally {
      submittingRef.current = false;
      setIsBusy(false);
      setIsReelSpinning(false);
    }
  };

  const resolvePending = async (round: SlotPendingRound) => {
    if (submittingRef.current) return;
    if (!slotsConfig.wageringEnabled) {
      setErrorMessage(slotsConfig.wageringLockReason);
      return;
    }
    submittingRef.current = true;
    setIsBusy(true);
    setIsReelSpinning(true);
    setErrorMessage(null);
    try {
      await revealPendingRound(round);
    } catch (error) {
      setErrorMessage(errorText(error));
      await refreshOwned();
    } finally {
      submittingRef.current = false;
      setIsBusy(false);
      setIsReelSpinning(false);
    }
  };

  const expirePending = async (round: SlotPendingRound) => {
    if (submittingRef.current || !round.expireAvailable) return;
    const confirmed = window.confirm(
      "This commitment can no longer be revealed. Settling it records the stake as a loss and pays the 2.5% contract fee. Continue?",
    );
    if (!confirmed || !account || !slotsConfig.network) return;
    submittingRef.current = true;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const tx = new Transaction();
      tx.setSender(account.address);
      tx.setGasBudget(GAS_BUDGET);
      tx.moveCall(round.unifiedPackage
        ? {
            target: `${round.packageId || slotsConfig.packageId}::slots::expire_${round.token.toLowerCase()}_slot_spin`,
            arguments: [
              tx.object(round.id),
              tx.object(round.houseId || houseIdFor(round.token)),
              tx.object("0x6"),
            ],
          }
        : {
            target: `${round.packageId || slotsConfig.packageId}::slots::expire_slot_spin`,
            typeArguments: [coinTypeFor(round.token)],
            arguments: [
              tx.object(round.id),
              tx.object(round.houseId || houseIdFor(round.token)),
              tx.object("0x6"),
            ],
          });
      const { events } = await signAndConfirm(tx, getWalletReadClient(slotsConfig.network));
      const expired = eventData(findEvent(events, "SlotRoundExpiredEvent"));
      if (!expired || scalar(expired.commitment_id).toLowerCase() !== round.id.toLowerCase()) {
        throw new Error("The transaction confirmed without a matching expired-round event.");
      }
      setPendingRounds((current) => current.filter((item) => item.id !== round.id));
      setStatusMessage("The expired round was settled as a loss, as described before wallet approval.");
      await refreshBalances();
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      submittingRef.current = false;
      setIsBusy(false);
    }
  };

  const claimPayout = async () => {
    const item = claims[0];
    if (!item || !account || !slotsConfig.network || !slotsConfig.enabled || !networkReady) return;
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const tx = new Transaction();
      tx.setSender(account.address);
      tx.setGasBudget(GAS_BUDGET);
      tx.moveCall({
        target: `${item.packageId || slotsConfig.packageId}::slots::claim_slot_payout`,
        typeArguments: [coinTypeFor(item.token)],
        arguments: [tx.object(item.id)],
      });
      await signAndConfirm(tx, getWalletReadClient(slotsConfig.network));
      setClaims((current) => current.filter((claimItem) => claimItem.id !== item.id));
      setStatusMessage(`${formatUnits(item.amount, TOKEN_DECIMALS[item.token])} ${item.token} payout claimed to the connected wallet.`);
      await refreshBalances();
    } catch (error) {
      setErrorMessage(errorText(error));
      await refreshOwned();
    } finally {
      submittingRef.current = false;
      setIsBusy(false);
    }
  };

  const balanceLabel = selectedBalance === null ? null : formatUnits(selectedBalance, TOKEN_DECIMALS[token]);
  const spinLockReason = !slotsConfig.wageringEnabled
    ? slotsConfig.wageringLockReason
    : !pendingScanReady
    ? pendingScanError ? "Wallet state could not be verified" : "Checking this wallet for pending rounds"
    : pendingRounds.length > 0
      ? "Finish the already committed round"
      : houseError
        ? "House configuration could not be verified"
        : token === "JASON" && jasonLiveCapExceeded
          ? "JASON spins are locked until the live house maximum is lowered to the shared ceiling of 2,500 JASON. The live configured maximum may be lower."
        : null;
  const activePending = pendingRounds[0] ?? null;
  const pendingForGame = activePending?.gameId === gameId ? activePending : null;
  const networkLabel = currentNetwork ? String(currentNetwork).toUpperCase() : null;

  const openWalletPicker = () => {
    setWalletModalNonce((value) => value + 1);
    setWalletPickerOpen(true);
  };

  return (
    <>
      <div className="slot-return-link"><Link href="/casino">← Casino</Link></div>
      <SlotArcadeView
        gameId={gameId}
        token={token}
        stake={stake}
        balance={balanceLabel}
        walletAddress={walletAddress}
        network={networkLabel}
        enabled={enabled}
        wageringEnabled={slotsConfig.wageringEnabled}
        wageringLockReason={slotsConfig.wageringLockReason}
        housePaused={housePaused}
        maximumStake={maximumStake}
        liveMaximumStake={liveMaximumStake}
        jasonLiveCapExceeded={jasonLiveCapExceeded}
        isBusy={isBusy}
        isReelSpinning={isReelSpinning}
        busyLabel={activePending ? "Committed round awaiting action…" : "Confirming on Sui…"}
        statusMessage={statusMessage || (houseError ? `House verification unavailable: ${houseError}` : null)}
        errorMessage={errorMessage}
        lastResult={lastResult}
        claim={claim}
        claimBusy={isBusy}
        pendingRound={pendingForGame}
        networkReady={networkReady}
        requiredNetwork={slotsConfig.network}
        walletActionBusy={isBusy}
        actionLockReason={spinLockReason}
        walletStateError={Boolean(pendingScanError)}
        onSelectGame={changeGame}
        onSelectToken={(next) => {
          setToken(next);
          setStake(next === "SUI" ? "0.01" : "1");
        }}
        onStakeChange={setStake}
        onSpin={() => void spin()}
        onClaim={() => void claimPayout()}
        onClearResult={() => setLastResult(null)}
        onRevealRound={pendingForGame ? () => void resolvePending(pendingForGame) : undefined}
        onExpireRound={pendingForGame ? () => void expirePending(pendingForGame) : undefined}
        onConnectWallet={openWalletPicker}
        onSwitchNetwork={() => {
          if (slotsConfig.network) dAppKit.switchNetwork(slotsConfig.network);
        }}
        onRefreshWalletState={() => void Promise.all([refreshOwned(), refreshBalances()])}
      />
      <ConnectModal key={walletModalNonce} open={walletPickerOpen && !account} />
    </>
  );
}