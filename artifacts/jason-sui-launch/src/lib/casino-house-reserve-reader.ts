import { getReadClient } from '@/lib/dapp-kit';
import {
  STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
} from '@/lib/casino-config';
import { normalizeSuiAddress } from '@/lib/sui-coin-discovery';

type DynamicFieldValue = {
  type?: string;
  bcs?: Uint8Array;
};

type DynamicFieldEntry = {
  name: {
    type: string;
    bcs: Uint8Array;
  };
  value?: DynamicFieldValue;
};

function decodeU64Bcs(bytes: Uint8Array) {
  if (bytes.length !== 8) {
    throw new Error('The Casino House locked-reserve value is not a BCS u64.');
  }
  let value = 0n;
  for (let index = bytes.length - 1; index >= 0; index -= 1) {
    value = (value << 8n) | BigInt(bytes[index]);
  }
  return value;
}

function isLockedReserveKey(field: DynamicFieldEntry) {
  const [packageId, moduleName, structName] = field.name.type.split('::');
  const matchingType = moduleName === 'casino'
    && structName === 'LockedReserveKey'
    && normalizeSuiAddress(packageId || '')
      === normalizeSuiAddress(STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID);
  if (!matchingType) return false;
  if (field.name.bcs.length !== 1) {
    throw new Error('The Casino House locked-reserve key is not the expected BCS struct.');
  }
  return field.name.bcs[0] === 1;
}

export function decodeCasinoHouseLockedReserve(fields: DynamicFieldEntry[]) {
  const matching = fields.filter(isLockedReserveKey);
  if (matching.length > 1) {
    throw new Error('The Casino House has duplicate locked-reserve fields.');
  }
  const field = matching[0];
  if (!field) return 0n;
  if (field.value?.type !== 'u64' || !(field.value.bcs instanceof Uint8Array)) {
    throw new Error('The Casino House locked-reserve field is missing a valid u64 value.');
  }
  return decodeU64Bcs(field.value.bcs);
}

export async function readCasinoHouseLockedReserve(houseId: string) {
  const client = getReadClient('mainnet');
  let cursor: string | null = null;
  let hasNextPage = false;
  const fields: DynamicFieldEntry[] = [];

  do {
    const page: {
      dynamicFields: DynamicFieldEntry[];
      hasNextPage: boolean;
      cursor: string | null;
    } = await client.listDynamicFields({
      parentId: houseId,
      limit: 50,
      cursor,
      include: { value: true },
    });
    fields.push(...page.dynamicFields);
    hasNextPage = page.hasNextPage;
    cursor = page.cursor;
    if (hasNextPage && !cursor) {
      throw new Error('The Casino House dynamic-field listing returned an incomplete page.');
    }
  } while (hasNextPage);

  return decodeCasinoHouseLockedReserve(fields);
}
