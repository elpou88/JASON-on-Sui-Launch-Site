import type { SuiClientTypes } from '@mysten/sui/client';

export type ListedFungibleCoin = {
  objectId: string;
  balance: string;
};

type CoinDiscoveryClient = Pick<
  SuiClientTypes.TransportMethods,
  'getBalance' | 'listCoins' | 'listOwnedObjects'
>;

export function normalizeSuiAddress(value: string) {
  const trimmed = value.trim();
  if (!/^0x[0-9a-f]+$/i.test(trimmed)) return trimmed;
  return `0x${trimmed.slice(2).toLowerCase().padStart(64, '0')}`;
}

export function canonicalMoveType(value: string) {
  const parts = value.trim().split('::');
  if (parts.length !== 3) return value.trim();
  return `${normalizeSuiAddress(parts[0])}::${parts[1]}::${parts[2]}`;
}

function coinTypeFromObjectType(value: string | undefined) {
  const match = value?.match(/^0x0*2::coin::Coin<(.+)>$/i);
  return match?.[1];
}

function balanceFromOwnedObject(object: {
  json?: unknown;
  content?: Uint8Array | null;
}) {
  const json = object.json;
  const jsonBalance = json && typeof json === 'object'
    ? (
      'balance' in json
        ? (json as { balance?: unknown }).balance
        : 'fields' in json && json.fields && typeof json.fields === 'object'
          ? (json.fields as { balance?: unknown }).balance
          : undefined
    )
    : undefined;
  if (typeof jsonBalance === 'string' && /^\d+$/.test(jsonBalance)) return jsonBalance;
  if (typeof jsonBalance === 'number' && Number.isSafeInteger(jsonBalance) && jsonBalance >= 0) {
    return String(jsonBalance);
  }

  const content = object.content;
  if (!content || content.byteLength < 40) return null;
  try {
    return new DataView(content.buffer, content.byteOffset, content.byteLength)
      .getBigUint64(32, true)
      .toString();
  } catch {
    return null;
  }
}

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => globalThis.setTimeout(resolve, milliseconds));
}

async function listFilteredCoins(
  client: CoinDiscoveryClient,
  owner: string,
  coinType: string,
) {
  const coins: ListedFungibleCoin[] = [];
  let error: unknown = null;
  let cursor: string | null = null;

  do {
    try {
      const page = await client.listCoins({
        owner,
        coinType,
        limit: 50,
        cursor,
      });
      coins.push(...page.objects.map((coin) => ({
        objectId: coin.objectId,
        balance: coin.balance,
      })));
      cursor = page.hasNextPage ? page.cursor : null;
      if (page.hasNextPage && !cursor) {
        throw new Error('The wallet returned an incomplete coin page.');
      }
    } catch (caught) {
      error = caught;
      break;
    }
  } while (cursor);

  return { coins, error };
}

async function scanOwnedCoins(
  client: CoinDiscoveryClient,
  owner: string,
  expectedType: string,
) {
  const coins: ListedFungibleCoin[] = [];
  let error: unknown = null;
  let cursor: string | null = null;

  try {
    do {
      // JSON is enough to read Coin<T>.balance and is supported consistently
      // by both gRPC and GraphQL. Requesting BCS content as well makes some
      // browser/API combinations reject the entire owned-object page.
      const page: SuiClientTypes.ListOwnedObjectsResponse<{
        json: true;
      }> = await client.listOwnedObjects<{
        json: true;
      }>({
        owner,
        limit: 50,
        cursor,
        include: { json: true },
      });
      for (const object of page.objects) {
        const objectCoinType = coinTypeFromObjectType(object.type);
        if (!objectCoinType || canonicalMoveType(objectCoinType) !== expectedType) continue;
        const balance = balanceFromOwnedObject(object);
        if (balance !== null) coins.push({ objectId: object.objectId, balance });
      }
      cursor = page.hasNextPage ? page.cursor : null;
      if (page.hasNextPage && !cursor) {
        throw new Error('The wallet returned an incomplete owned-object page.');
      }
    } while (cursor);
  } catch (caught) {
    error = caught;
  }

  return { coins, error };
}

export async function readFungibleBalance(
  client: Pick<SuiClientTypes.TransportMethods, 'getBalance'>,
  owner: string,
  coinType: string,
) {
  const response = await client.getBalance({
    owner: normalizeSuiAddress(owner),
    coinType: canonicalMoveType(coinType),
  });
  return BigInt(response.balance.balance);
}

export async function listAllFungibleCoins(
  client: CoinDiscoveryClient,
  owner: string,
  coinType: string,
  assetLabel = 'token',
): Promise<ListedFungibleCoin[]> {
  const normalizedOwner = normalizeSuiAddress(owner);
  const resolvedCoinType = canonicalMoveType(coinType);
  const expectedType = resolvedCoinType;
  let listCoinsError: unknown = null;
  let ownedObjectsError: unknown = null;

  const firstFiltered = await listFilteredCoins(client, normalizedOwner, resolvedCoinType);
  if (firstFiltered.coins.length) return firstFiltered.coins;
  listCoinsError = firstFiltered.error;

  // Some wallet/browser combinations expose the aggregate balance before their
  // filtered coin index is ready. Scan the owner's objects and match the full
  // Coin<T> type instead of trusting that filter.
  const firstOwned = await scanOwnedCoins(client, normalizedOwner, expectedType);
  if (firstOwned.coins.length) return firstOwned.coins;
  ownedObjectsError = firstOwned.error;

  const aggregateBalance = await readFungibleBalance(client, normalizedOwner, resolvedCoinType);
  if (aggregateBalance > 0n) {
    // The state/index services can become consistent a short time after the
    // aggregate balance query. Retry both discovery paths before blocking the
    // user; this removes the wallet-specific reconnect workaround.
    for (const delay of [250, 750]) {
      await wait(delay);
      const filtered = await listFilteredCoins(client, normalizedOwner, resolvedCoinType);
      if (filtered.coins.length) return filtered.coins;
      listCoinsError = filtered.error || listCoinsError;

      const owned = await scanOwnedCoins(client, normalizedOwner, expectedType);
      if (owned.coins.length) return owned.coins;
      ownedObjectsError = owned.error || ownedObjectsError;
    }

    throw new Error(
      `This wallet has a non-zero ${assetLabel} balance, but the Sui state service has not exposed a spendable ${assetLabel} coin yet. Wait a few seconds and press refresh; no transaction was created.`,
    );
  }
  if (ownedObjectsError && listCoinsError) throw ownedObjectsError;
  if (ownedObjectsError) throw ownedObjectsError;
  return [];
}