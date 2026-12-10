import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decodeSuiPrivateKey } from '@mysten/sui/cryptography';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { buildCasinoTarget, STANDALONE_MAINNET_CASINO_PACKAGE_ID } from '@workspace/casino-target';

type Network = 'mainnet' | 'testnet' | 'devnet';
type DynamicField = {
  name?: { type?: string; bcs?: Uint8Array };
  value?: { type?: string; bcs?: Uint8Array };
};
type SuiObject = {
  type?: string;
  owner?: unknown;
  json?: Record<string, unknown> | null;
};

const GRPC_URLS: Record<Network, string> = {
  mainnet: 'https://fullnode.mainnet.sui.io:443',
  testnet: 'https://fullnode.testnet.sui.io:443',
  devnet: 'https://fullnode.devnet.sui.io:443',
};
const POLL_INTERVAL_MS = 5_000;
const MAX_PENDING_ROUNDS_PER_TICK = 12;

function normalizeAddress(value: string) {
  const body = value.toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{1,64}$/.test(body)) return '';
  return `0x${body.padStart(64, '0')}`;
}

function normalizeMoveType(value: string) {
  return value.replace(/0x[0-9a-f]+/gi, (address) => normalizeAddress(address));
}

function getFields(object: SuiObject) {
  const json = object.json;
  if (!json || typeof json !== 'object') throw new Error('Sui object JSON is unavailable.');
  const fields = json.fields;
  return fields && typeof fields === 'object' && !Array.isArray(fields)
    ? fields as Record<string, unknown>
    : json;
}

function getMoveField(fields: Record<string, unknown>, name: string) {
  const value = fields[name];
  if (value && typeof value === 'object' && !Array.isArray(value) && 'value' in value) {
    return (value as Record<string, unknown>).value;
  }
  return value;
}

function ownerAddress(owner: unknown) {
  if (!owner || typeof owner !== 'object') return '';
  const value = owner as Record<string, unknown>;
  const candidate = value.AddressOwner ?? value.addressOwner ?? value.address;
  return typeof candidate === 'string' ? candidate : '';
}

function objectType(object: SuiObject, expected: string, label: string) {
  if (typeof object.type !== 'string' || normalizeMoveType(object.type) !== normalizeMoveType(expected)) {
    throw new Error(`${label} does not match the configured package type lineage.`);
  }
}

function objectId(value: unknown, label: string) {
  if (typeof value !== 'string' || !/^0x[0-9a-f]{1,64}$/i.test(value)) {
    throw new Error(`${label} is missing or malformed.`);
  }
  return value;
}

function executionErrorMessage(value: unknown, fallback: string) {
  if (typeof value === 'string' && value) return value;
  if (value && typeof value === 'object') {
    const message = (value as Record<string, unknown>).message;
    if (typeof message === 'string' && message) return message;
    try {
      return JSON.stringify(value);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function readUleb128(bytes: Uint8Array) {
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
  throw new Error('The Bingo pending-round list has an invalid BCS length.');
}

export function decodePendingBingoRoundIds(fields: DynamicField[], originalPackageId: string) {
  const expectedType = `${normalizeAddress(originalPackageId)}::casino::JasonBingoPendingRoundsKey`;
  const matches = fields.filter((field) => field.name?.type
    && normalizeMoveType(field.name.type) === expectedType);
  if (matches.length > 1) throw new Error('The House has duplicate Bingo pending-round fields.');
  const field = matches[0];
  if (!field) return [];
  const keyBcs = field.name?.bcs;
  if (!(keyBcs instanceof Uint8Array) || keyBcs.length !== 1 || keyBcs[0] !== 1) {
    throw new Error('The Bingo pending-round key has an unexpected BCS value.');
  }
  const value = field.value;
  if (!value?.type
    || !/^vector<0x0*2::object::ID>$/i.test(value.type.replace(/\s+/g, ''))
    || !(value.bcs instanceof Uint8Array)) {
    throw new Error('The Bingo pending-round list has an unexpected type or missing BCS value.');
  }
  const { value: count, offset } = readUleb128(value.bcs);
  if (value.bcs.length !== offset + count * 32) {
    throw new Error('The Bingo pending-round list has an invalid payload size.');
  }
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const start = offset + index * 32;
    const encoded = Array.from(value.bcs.slice(start, start + 32), (byte) => byte.toString(16).padStart(2, '0')).join('');
    ids.push(`0x${encoded}`);
  }
  return ids;
}

export function assertKeeperCapability(input: {
  capability: SuiObject;
  originalPackageId: string;
  houseId: string;
  keeperAddress: string;
  adminAddress: string;
  revenueRecipient: string;
}) {
  objectType(input.capability, `${input.originalPackageId}::casino::JasonBingoKeeperCap`, 'Bingo keeper capability');
  const fields = getFields(input.capability);
  const capHouseId = objectId(getMoveField(fields, 'house_id'), 'Keeper capability House ID');
  const capKeeper = objectId(getMoveField(fields, 'keeper'), 'Keeper capability address');
  const capOwner = ownerAddress(input.capability.owner);
  if (!capOwner || normalizeAddress(capOwner) !== normalizeAddress(input.keeperAddress)) {
    throw new Error('The keeper signing wallet does not own the restricted Bingo capability.');
  }
  if (normalizeAddress(capKeeper) !== normalizeAddress(input.keeperAddress)) {
    throw new Error('The capability is pinned to a different keeper address.');
  }
  if (normalizeAddress(capHouseId) !== normalizeAddress(input.houseId)) {
    throw new Error('The keeper capability belongs to a different House.');
  }
  if (normalizeAddress(input.keeperAddress) === normalizeAddress(input.adminAddress)) {
    throw new Error('The Bingo keeper wallet must be separate from the Casino AdminCap wallet.');
  }
  if (normalizeAddress(input.keeperAddress) === normalizeAddress(input.revenueRecipient)) {
    throw new Error('The Bingo keeper wallet cannot be the revenue recipient.');
  }
}

function enabledConfig() {
  if (process.env.JASON_BINGO_KEEPER_ENABLED !== 'true') return null;
  const rawNetwork = (process.env.JASON_BINGO_KEEPER_NETWORK || 'mainnet').trim().toLowerCase();
  if (!['mainnet', 'testnet', 'devnet'].includes(rawNetwork)) {
    throw new Error('JASON_BINGO_KEEPER_NETWORK must be mainnet, testnet, or devnet.');
  }
  const network = rawNetwork as Network;
  const packageId = (process.env.JASON_BINGO_KEEPER_PACKAGE_ID || (
    network === 'mainnet' ? STANDALONE_MAINNET_CASINO_PACKAGE_ID : ''
  )).trim();
  const originalPackageId = (process.env.JASON_BINGO_KEEPER_ORIGINAL_PACKAGE_ID || packageId).trim();
  const houseId = (process.env.JASON_BINGO_KEEPER_HOUSE_ID || '').trim();
  const revenueConfigId = (process.env.JASON_BINGO_KEEPER_REVENUE_CONFIG_ID || '').trim();
  const keeperCapId = (process.env.JASON_BINGO_KEEPER_CAP_ID || '').trim();
  const privateKey = (process.env.JASON_BINGO_KEEPER_PRIVATE_KEY || '').trim();
  const adminAddress = (process.env.JASON_BINGO_ADMIN_ADDRESS || '').trim();
  const required = [packageId, originalPackageId, houseId, revenueConfigId, keeperCapId, privateKey, adminAddress];
  if (required.some((value) => !value)) {
    throw new Error('Bingo keeper is enabled but package, original package, House, RevenueConfig, keeper cap, keeper key, or admin address is missing.');
  }
  for (const [label, id] of [
    ['package ID', packageId],
    ['original package ID', originalPackageId],
    ['House ID', houseId],
    ['RevenueConfig ID', revenueConfigId],
    ['keeper capability ID', keeperCapId],
    ['AdminCap wallet address', adminAddress],
  ]) {
    if (!/^0x[0-9a-f]{1,64}$/i.test(id)) throw new Error(`Bingo keeper ${label} is malformed.`);
  }
  const target = buildCasinoTarget({ network, packageId }, 'casino', 'settle_jason_bingo_round');
  const gasBudgetMist = Number(process.env.JASON_BINGO_KEEPER_GAS_BUDGET_MIST || '2000000000');
  if (!Number.isSafeInteger(gasBudgetMist) || gasBudgetMist < 100_000_000 || gasBudgetMist > 5_000_000_000) {
    throw new Error('JASON_BINGO_KEEPER_GAS_BUDGET_MIST must be between 0.1 and 5 SUI.');
  }
  return {
    network,
    packageId,
    originalPackageId,
    houseId,
    revenueConfigId,
    keeperCapId,
    privateKey,
    adminAddress,
    target,
    gasBudgetMist,
  };
}

async function listHouseFields(client: SuiGrpcClient, houseId: string) {
  let cursor: string | null = null;
  const fields: DynamicField[] = [];
  do {
    const page: {
      dynamicFields: DynamicField[];
      hasNextPage: boolean;
      cursor: string | null;
    } = await client.listDynamicFields({
      parentId: houseId,
      limit: 50,
      cursor,
      include: { value: true },
    });
    fields.push(...(page.dynamicFields as DynamicField[]));
    cursor = page.hasNextPage ? page.cursor : null;
    if (page.hasNextPage && !cursor) throw new Error('The House dynamic-field listing ended before its next page.');
  } while (cursor);
  return fields;
}

async function requireObject(client: SuiGrpcClient, id: string, label: string) {
  const response = await client.getObject({ objectId: id, include: { json: true } });
  if (!response.object) throw new Error(`${label} is unavailable on the configured Sui network.`);
  return response.object as SuiObject;
}

async function verifyKeeperConfiguration(
  client: SuiGrpcClient,
  config: NonNullable<ReturnType<typeof enabledConfig>>,
  keeperAddress: string,
) {
  const [house, revenue, capability] = await Promise.all([
    requireObject(client, config.houseId, 'JASON House'),
    requireObject(client, config.revenueConfigId, 'RevenueConfig'),
    requireObject(client, config.keeperCapId, 'Bingo keeper capability'),
  ]);
  objectType(house, `${config.originalPackageId}::casino::JasonHouse`, 'JASON House');
  objectType(revenue, `${config.originalPackageId}::casino::RevenueConfig`, 'RevenueConfig');
  const revenueFields = getFields(revenue);
  const feeBps = BigInt(String(getMoveField(revenueFields, 'fee_bps')));
  const recipient = objectId(getMoveField(revenueFields, 'recipient'), 'Revenue recipient');
  if (feeBps !== 250n) throw new Error('Bingo settlement requires the fixed 2.5% RevenueConfig fee.');
  assertKeeperCapability({
    capability,
    originalPackageId: config.originalPackageId,
    houseId: config.houseId,
    keeperAddress,
    adminAddress: config.adminAddress,
    revenueRecipient: recipient,
  });
  return { recipient };
}

function roundState(round: SuiObject) {
  const fields = getFields(round);
  return {
    phase: Number(getMoveField(fields, 'phase')),
    player: objectId(getMoveField(fields, 'player'), 'Bingo round player'),
    houseId: objectId(getMoveField(fields, 'house_id'), 'Bingo round House ID'),
  };
}

async function settleRound(
  client: SuiGrpcClient,
  signer: Ed25519Keypair,
  config: NonNullable<ReturnType<typeof enabledConfig>>,
  keeperAddress: string,
  roundId: string,
) {
  const round = await requireObject(client, roundId, 'Pending Bingo round');
  objectType(round, `${config.originalPackageId}::casino::JasonBingoRound`, 'Bingo round');
  const state = roundState(round);
  if (state.phase !== 0) return false;
  if (normalizeAddress(state.houseId) !== normalizeAddress(config.houseId)) {
    throw new Error('Pending Bingo round is tied to a different House.');
  }
  if (normalizeAddress(state.player) === normalizeAddress(keeperAddress)) {
    throw new Error('The keeper cannot settle a round purchased by the keeper wallet.');
  }
  const transaction = new Transaction();
  transaction.setSender(keeperAddress);
  transaction.setGasBudget(config.gasBudgetMist);
  transaction.moveCall({
    target: config.target,
    arguments: [
      transaction.object(roundId),
      transaction.object(config.houseId),
      transaction.object(config.revenueConfigId),
      transaction.object(config.keeperCapId),
      transaction.object('0x8'),
    ],
  });
  const executed = await client.signAndExecuteTransaction({
    signer,
    transaction,
    include: { effects: true, events: true },
  });
  if ('FailedTransaction' in executed) {
    throw new Error(executionErrorMessage(
      executed.FailedTransaction?.status?.error,
      'Sui rejected the Bingo settlement transaction.',
    ));
  }
  if (!executed.Transaction.status.success) {
    throw new Error(executionErrorMessage(
      executed.Transaction.status.error,
      'Bingo settlement did not succeed.',
    ));
  }
  await client.waitForTransaction({ digest: executed.Transaction.digest });
  console.log(`Bingo round settled: ${roundId} (${executed.Transaction.digest})`);
  return true;
}

export async function startJasonBingoKeeperWorker() {
  const config = enabledConfig();
  if (!config) {
    console.log('Paid JASON Bingo keeper is disabled.');
    return null;
  }
  const decoded = decodeSuiPrivateKey(config.privateKey);
  const signer = Ed25519Keypair.fromSecretKey(decoded.secretKey);
  const keeperAddress = signer.getPublicKey().toSuiAddress();
  if (normalizeAddress(keeperAddress) === normalizeAddress(config.adminAddress)) {
    throw new Error('The Bingo keeper signer must be separate from the Casino AdminCap wallet.');
  }
  const client = new SuiGrpcClient({ network: config.network, baseUrl: GRPC_URLS[config.network] });
  const { recipient } = await verifyKeeperConfiguration(client, config, keeperAddress);
  if (normalizeAddress(keeperAddress) === normalizeAddress(recipient)) {
    throw new Error('The Bingo keeper signer cannot be the revenue recipient.');
  }
  const gasBalance = await client.getBalance({ owner: keeperAddress, coinType: '0x2::sui::SUI' });
  if (BigInt(gasBalance.balance.balance) < BigInt(config.gasBudgetMist)) {
    throw new Error('The dedicated Bingo keeper wallet does not have enough SUI for its configured gas budget.');
  }
  console.log(`Paid JASON Bingo keeper active on ${config.network}; wallet ${keeperAddress}.`);

  const processing = new Set<string>();
  let scanning = false;
  const tick = async () => {
    if (scanning) return;
    scanning = true;
    try {
      const pendingIds = decodePendingBingoRoundIds(
        await listHouseFields(client, config.houseId),
        config.originalPackageId,
      );
      for (const roundId of pendingIds.slice(0, MAX_PENDING_ROUNDS_PER_TICK)) {
        if (processing.has(roundId)) continue;
        processing.add(roundId);
        try {
          await settleRound(client, signer, config, keeperAddress, roundId);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown settlement failure.';
          console.error(`Bingo settlement failed for ${roundId}: ${message}`);
        } finally {
          processing.delete(roundId);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown keeper polling failure.';
      console.error(`Bingo keeper poll failed: ${message}`);
    } finally {
      scanning = false;
    }
  };
  void tick();
  const timer = setInterval(() => void tick(), POLL_INTERVAL_MS);
  return { timer, client };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  void startJasonBingoKeeperWorker().catch((error) => {
    const message = error instanceof Error ? error.message : 'The Bingo keeper failed to start.';
    console.error(message);
    process.exitCode = 1;
  });
}
