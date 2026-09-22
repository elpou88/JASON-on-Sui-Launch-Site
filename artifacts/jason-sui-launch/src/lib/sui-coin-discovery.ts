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
  const coins: ListedFungibleCoin[] = [];
  let listCoinsError: unknown = null;
  let cursor: string | null = null;

  do {
    try {
      const page = await client.listCoins({
        owner: normalizedOwner,
        coinType: resolvedCoinType,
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
    } catch (error) {
      listCoinsError = error;
      break;
    }
  } while (cursor);

  if (coins.length) return coins;

  // Some wallet/browser combinations expose the aggregate balance before their
  // filtered coin index is ready. Scan the owner's objects and match the full
  // Coin<T> type instead of trusting that filter.
  const ownedCoins: ListedFungibleCoin[] = [];
  let ownedObjectsError: unknown = null;
  cursor = null;
  try {
    do {
      const page: SuiClientTypes.ListOwnedObjectsResponse<{
        content: true;
        json: true;
      }> = await client.listOwnedObjects<{
        content: true;
        json: true;
      }>({
        owner: normalizedOwner,
        limit: 50,
        cursor,
        include: { content: true, json: true },
      });
      for (const object of page.objects) {
        const objectCoinType = coinTypeFromObjectType(object.type);
        if (!objectCoinType || canonicalMoveType(objectCoinType) !== expectedType) continue;
        const balance = balanceFromOwnedObject(object);
        if (balance !== null) ownedCoins.push({ objectId: object.objectId, balance });
      }
      cursor = page.hasNextPage ? page.cursor : null;
      if (page.hasNextPage && !cursor) {
        throw new Error('The wallet returned an incomplete owned-object page.');
      }
    } while (cursor);
  } catch (error) {
    ownedObjectsError = error;
  }

  if (ownedCoins.length) return ownedCoins;
  const aggregateBalance = await readFungibleBalance(client, normalizedOwner, resolvedCoinType);
  if (aggregateBalance > 0n) {
    throw new Error(
      `This wallet has a non-zero ${assetLabel} balance, but no spendable ${assetLabel} coin object is available yet. Refresh the page or reconnect the wallet, then try again.`,
    );
  }
  if (ownedObjectsError && listCoinsError) throw ownedObjectsError;
  if (ownedObjectsError) throw ownedObjectsError;
  return [];
}