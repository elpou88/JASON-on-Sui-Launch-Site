import { getReadClient } from '@/lib/dapp-kit';
import {
  STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
} from '@/lib/casino-config';
import type { CasinoNetwork } from '@/lib/casino-config';
import {
  decodeJasonBingoHouseEnabled,
  decodeJasonBingoKeeperAddress,
  decodeJasonBingoPendingRoundIds,
  type JasonBingoDynamicField,
} from '@/lib/jason-bingo';
import { normalizeSuiAddress } from '@/lib/sui-coin-discovery';

type DynamicFieldValue = {
  type?: string;
  bcs?: Uint8Array;
};

type DynamicFieldEntry = JasonBingoDynamicField & {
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

function isLockedReserveKey(field: DynamicFieldEntry, originalPackageId: string) {
  const [packageId, moduleName, structName] = field.name.type.split('::');
  const matchingType = moduleName === 'casino'
    && structName === 'LockedReserveKey'
    && normalizeSuiAddress(packageId || '')
      === normalizeSuiAddress(originalPackageId);
  if (!matchingType) return false;
  if (field.name.bcs.length !== 1) {
    throw new Error('The Casino House locked-reserve key is not the expected BCS struct.');
  }
  return field.name.bcs[0] === 1;
}

export function decodeCasinoHouseLockedReserve(
  fields: DynamicFieldEntry[],
  originalPackageId = STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
) {
  const matching = fields.filter((field) => isLockedReserveKey(field, originalPackageId));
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

async function listHouseDynamicFields(houseId: string, network: CasinoNetwork) {
  const client = getReadClient(network);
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

  return fields;
}

export async function readCasinoHouseReservationState(
  houseId: string,
  network: CasinoNetwork = 'mainnet',
  originalPackageId = STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
) {
  const fields = await listHouseDynamicFields(houseId, network);
  return {
    lockedReserveMist: decodeCasinoHouseLockedReserve(fields, originalPackageId),
    pendingBingoRoundIds: decodeJasonBingoPendingRoundIds(fields, originalPackageId),
    paidBingoEnabled: decodeJasonBingoHouseEnabled(fields, originalPackageId),
    bingoKeeperAddress: decodeJasonBingoKeeperAddress(fields, originalPackageId),
  };
}

export async function readCasinoHouseLockedReserve(
  houseId: string,
  network: CasinoNetwork = 'mainnet',
  originalPackageId = STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
) {
  const state = await readCasinoHouseReservationState(houseId, network, originalPackageId);
  return state.lockedReserveMist;
}
