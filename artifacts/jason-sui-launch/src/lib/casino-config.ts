import { buildCasinoTarget, MAINNET_CASINO_PACKAGE_ID } from '@workspace/casino-target';

export { buildCasinoTarget, MAINNET_CASINO_PACKAGE_ID } from '@workspace/casino-target';

export type CasinoNetwork = 'testnet' | 'devnet' | 'mainnet';

export type CasinoConfig = {
  network: CasinoNetwork | null;
  jasonCoinType: string;
  packageId: string;
  originalPackageId: string;
  packageLineage: string[];
  houseId: string;
  jasonHouseId: string;
  jasonTableId: string;
  jasonTableV2Id: string;
  jasonTableV2Enabled: boolean;
  newGamesEnabled: boolean;
  commitRevealEnabled: boolean;
  payoutClaimEnabled: boolean;
  claimablePlayEnabled: boolean;
  fairOddsEnabled: boolean;
  revenueConfigId: string;
  enabled: boolean;
  jasonEnabled: boolean;
  error: string | null;
};

export type ValidatedHouse = {
  minBet: bigint;
  maxBet: bigint;
  maxPayoutBps: bigint;
  paused: boolean;
  round: bigint;
  vaultMist: bigint;
};

const networks = new Set<CasinoNetwork>(['testnet', 'devnet', 'mainnet']);
const knownMainnetOriginalPackage = '0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4';
const knownMainnetPreviousPackage = '0x2e8ab7383bf6310a49310645ab74814a313bd6fc8b266672a36eb5043b02ab03';
const knownMainnetIntermediatePackage = '0x1ccf57aaa87ebd0cf425cd0c43e36d9ad5544625a4e6e95db244c78177b06b28';
const knownMainnetOlderPackage = '0x76dc245d97ca2c7730d27362410192fe3c9b7fa97e8665dfdaf3f92a8d2bc1ca';
const knownMainnetOldestPackage = '0xa4a19191fd9de314736ecba219d39b98b133e9830325077bccdf811c8f88db09';
const knownMainnetHistoricalPackage = '0xed40b90097e36a14dc6ca00562ec781a060a344d9e4175db18a80893687ad9c4';
// These defining IDs are retained by the current v12 package for the
// additive JasonHouse and RevenueConfig types. They are verified through the
// live package type-origin metadata, so the browser can accept the existing
// shared objects without accepting arbitrary same-named objects.
const knownMainnetJasonHouseDefiningPackage = '0x57a0bbe112184a395e35494871a3f65e420fde2624ca6da8de1144021475d03b';
const knownMainnetRevenueDefiningPackage = '0xa5a35b0f551aa96cf504d77e5991120735258eddf98e4913a02015c4c8f5b54e';
const knownMainnetHouse = '0xe3d7a8dd7bbf3c838e974a9726f6a3e2efff602a5465249d5fd8a664429c3e2b';
const knownMainnetRevenueConfig = '0x1e521a7c78f8f2150c0e8d912b9641ebf49d4a6765093ed10a748f891ccc6e89';
const knownMainnetJasonHouse = '0x077fb88be727cca2ea33b881278e062ed2de665a56fc9acf064bb440603d4bd8';
const knownMainnetJasonTable = '0xe3412f5f7f017df06ffbcf8415c7b3f86cdb2adbe97f91afa883b086abd67261';
const defaultJasonCoinType = '0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP';
function isSuiId(value: string) {
  return /^0x[0-9a-f]{1,64}$/i.test(value);
}

function readId(env: Record<string, unknown>, key: string) {
  return typeof env[key] === 'string' ? env[key].trim() : '';
}

function readLineage(env: Record<string, unknown>, key: string) {
  const raw = readId(env, key);
  return raw ? raw.split(',').map((value) => value.trim()).filter(Boolean) : [];
}

function uniqueIds(values: string[]) {
  return [...new Map(values.map((value) => [value.toLowerCase(), value])).values()];
}

const runtimeEnv = (import.meta as ImportMeta & { env?: Record<string, unknown> }).env || {};

export function loadCasinoConfig(env: Record<string, unknown> = runtimeEnv) {
  const rawNetwork = typeof env.VITE_JASON_CASINO_NETWORK === 'string'
    ? env.VITE_JASON_CASINO_NETWORK.trim().toLowerCase()
    : 'mainnet';
  const network = networks.has(rawNetwork as CasinoNetwork) ? rawNetwork as CasinoNetwork : null;
  const jasonCoinType = readId(env, 'VITE_JASON_COIN_TYPE') || defaultJasonCoinType;
  const configuredPackageId = readId(env, 'VITE_JASON_CASINO_PACKAGE_ID');
  const packageId = network === 'mainnet' ? MAINNET_CASINO_PACKAGE_ID : configuredPackageId;
  const mainnetPackageMismatch = network === 'mainnet'
    && Boolean(configuredPackageId)
    && configuredPackageId.toLowerCase() !== MAINNET_CASINO_PACKAGE_ID;
  const houseId = readId(env, 'VITE_JASON_CASINO_HOUSE_ID')
    || (network === 'mainnet' && packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID ? knownMainnetHouse : '');
  const jasonHouseId = readId(env, 'VITE_JASON_CASINO_JASON_HOUSE_ID')
    || (network === 'mainnet' && packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID ? knownMainnetJasonHouse : '');
  const jasonTableId = readId(env, 'VITE_JASON_CASINO_JASON_TABLE_ID')
    || (packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID ? knownMainnetJasonTable : '');
  const jasonTableV2Id = readId(env, 'VITE_JASON_CASINO_JASON_TABLE_V2_ID');
  const configuredV2Enabled = readId(env, 'VITE_JASON_CASINO_JASON_TABLE_V2_ENABLED').toLowerCase();
  const jasonTableV2Enabled = configuredV2Enabled
    ? configuredV2Enabled === 'true'
    : packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID;
  const revenueConfigId = readId(env, 'VITE_JASON_CASINO_REVENUE_CONFIG_ID')
    || (network === 'mainnet' && packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID ? knownMainnetRevenueConfig : '');
  const configuredNewGamesEnabled = readId(env, 'VITE_JASON_CASINO_NEW_GAMES_ENABLED').toLowerCase();
  const newGamesEnabled = configuredNewGamesEnabled
    ? configuredNewGamesEnabled === 'true'
    : network === 'mainnet' && packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID;
  const configuredCommitRevealEnabled = readId(env, 'VITE_JASON_CASINO_COMMIT_REVEAL_ENABLED').toLowerCase();
  // The flags are enabled by default only for the verified v12 mainnet package.
  // Deployments on other networks must opt in after their ABI is checked.
  const commitRevealEnabled = configuredCommitRevealEnabled
    ? configuredCommitRevealEnabled === 'true'
    : network === 'mainnet' && packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID;
  const configuredPayoutClaimEnabled = readId(env, 'VITE_JASON_CASINO_PAYOUT_CLAIM_ENABLED').toLowerCase();
  const payoutClaimEnabled = configuredPayoutClaimEnabled
    ? configuredPayoutClaimEnabled === 'true'
    : network === 'mainnet' && packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID;
  // This stays opt-in on other networks. The v12 mainnet package has both
  // claimable entrypoints and a successful wallet-facing dev-inspect.
  const configuredClaimablePlayEnabled = readId(env, 'VITE_JASON_CASINO_CLAIMABLE_PLAY_ENABLED').toLowerCase();
  const claimablePlayEnabled = configuredClaimablePlayEnabled
    ? configuredClaimablePlayEnabled === 'true'
    : network === 'mainnet' && packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID;
  // Keep an explicit false override available for emergency shutdowns. The
  // verified v12 mainnet package enables the live fair-odds rail by default.
  const configuredFairOddsEnabled = readId(env, 'VITE_JASON_CASINO_FAIR_ODDS_ENABLED').toLowerCase();
  const fairOddsEnabled = configuredFairOddsEnabled
    ? configuredFairOddsEnabled === 'true'
    : network === 'mainnet'
      && packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID
      && isSuiId(packageId);
  const configuredOriginalPackage = readId(env, 'VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID');
  const originalPackageId = configuredOriginalPackage
    || (packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID ? knownMainnetOriginalPackage : packageId);
  const configuredLineage = readLineage(env, 'VITE_JASON_CASINO_PACKAGE_LINEAGE');
  const packageLineage = uniqueIds([
    packageId,
    configuredPackageId,
    originalPackageId,
    ...(packageId.toLowerCase() === MAINNET_CASINO_PACKAGE_ID
      ? [
        knownMainnetPreviousPackage,
        knownMainnetIntermediatePackage,
        knownMainnetOlderPackage,
        knownMainnetOldestPackage,
        knownMainnetHistoricalPackage,
        knownMainnetJasonHouseDefiningPackage,
        knownMainnetRevenueDefiningPackage,
      ]
      : []),
    ...configuredLineage,
  ]);
  const missing: string[] = [];

  if (!network) missing.push('VITE_JASON_CASINO_NETWORK must be testnet, devnet, or mainnet');
  if (mainnetPackageMismatch) missing.push(`Mainnet casino requires package ${MAINNET_CASINO_PACKAGE_ID}`);
  if (!isSuiId(packageId)) missing.push('VITE_JASON_CASINO_PACKAGE_ID is missing or invalid');
  if (!isSuiId(originalPackageId)) missing.push('VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID is missing or invalid');
  if (configuredLineage.some((value) => !isSuiId(value))) missing.push('VITE_JASON_CASINO_PACKAGE_LINEAGE contains an invalid package ID');
  if (!isSuiId(houseId)) missing.push('VITE_JASON_CASINO_HOUSE_ID is missing or invalid');
  if (!isSuiId(revenueConfigId)) missing.push('VITE_JASON_CASINO_REVENUE_CONFIG_ID is missing or invalid');

  return {
    network,
    jasonCoinType,
    packageId,
    originalPackageId,
    packageLineage,
    houseId,
    jasonHouseId,
    jasonTableId,
    jasonTableV2Id,
    jasonTableV2Enabled,
    newGamesEnabled,
    commitRevealEnabled,
    payoutClaimEnabled,
    claimablePlayEnabled,
    fairOddsEnabled,
    revenueConfigId,
    enabled: missing.length === 0,
    jasonEnabled: missing.length === 0 && isSuiId(jasonHouseId),
    error: missing.length ? missing.join('. ') : null,
  } satisfies CasinoConfig;
}

export function expectedStructType(
  config: Pick<CasinoConfig, 'packageId' | 'originalPackageId' | 'packageLineage'>,
  structName: 'House' | 'JasonHouse' | 'RevenueConfig' | 'JasonBlackjackTable' | 'JasonBlackjackTableV2',
) {
  return (type: string) => {
    const [typePackageId, moduleName, name] = type.split('::');
    const acceptedPackageIds = config.packageLineage.length
      ? config.packageLineage
      : [config.packageId, config.originalPackageId];
    return (
      acceptedPackageIds.some((acceptedPackageId) => typePackageId?.toLowerCase() === acceptedPackageId.toLowerCase())
      && moduleName === 'casino'
      && name === structName
    );
  };
}

function parseUint(value: unknown, field: string) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new Error(`House field ${field} is missing or malformed.`);
  }
  try {
    const parsed = BigInt(value);
    if (parsed < 0n) throw new Error();
    return parsed;
  } catch {
    throw new Error(`House field ${field} is missing or malformed.`);
  }
}

export function parseHouseObject(json: Record<string, unknown> | null | undefined): ValidatedHouse {
  if (!json || typeof json !== 'object') {
    throw new Error('House content is unavailable.');
  }
  if (typeof json.paused !== 'boolean') {
    throw new Error('House field paused is missing or malformed.');
  }
  const house = {
    minBet: parseUint(json.min_bet, 'min_bet'),
    maxBet: parseUint(json.max_bet, 'max_bet'),
    maxPayoutBps: parseUint(json.max_payout_bps, 'max_payout_bps'),
    paused: json.paused,
    round: parseUint(json.round, 'round'),
    vaultMist: parseUint(json.vault, 'vault'),
  };
  if (house.minBet < 1_000_000n || house.maxBet < house.minBet || house.maxPayoutBps < 1n) {
    throw new Error('House limits are invalid.');
  }
  return house;
}

export function parseRevenueConfig(json: Record<string, unknown> | null | undefined) {
  if (!json || typeof json !== 'object') throw new Error('RevenueConfig content is unavailable.');
  if (typeof json.recipient !== 'string' || !isSuiId(json.recipient)) {
    throw new Error('RevenueConfig recipient is missing or malformed.');
  }
  const feeBps = parseUint(json.fee_bps, 'fee_bps');
  if (feeBps !== 250n) throw new Error('RevenueConfig fee must be the fixed 2.5% protocol fee.');
  return { recipient: json.recipient, feeBps };
}

export function worstCasePayoutPercent(game: string, target: number, above: boolean, maxPayoutBps: bigint) {
  let gamePayout: bigint;
  if (game === 'jackpot') {
    gamePayout = 1_960n;
  } else if (game === 'wheel') {
    gamePayout = 390n;
  } else if (game === 'dice') {
    if (target < 5 || target > 95) throw new Error('Dice targets must be between 5 and 95.');
    const chance = above ? 100 - target : target;
    gamePayout = 9_500n / BigInt(chance);
  } else if (game === 'blackjack') {
    gamePayout = 230n;
  } else if (game === 'plinko') {
    if (target < 0 || target > 2) throw new Error('Plinko risk must be low, medium, or high.');
    gamePayout = target === 0 ? 270n : 500n;
  } else if (game === 'coinflip' || game === 'hilo') {
    gamePayout = game === 'coinflip' ? 190n : 196n;
  } else if (game === 'rps') {
    if (target < 0 || target > 2) throw new Error('RPS choice is invalid.');
    gamePayout = 185n;
  } else if (game === 'limbo' || game === 'range') {
    if (target < 2 || target > 50) throw new Error(`${game} target must be between 2 and 50.`);
    // The Move reserve guard uses the maximum allowed payout for either
    // variable-width game, which occurs at the minimum width of 2.
    gamePayout = 4_750n;
  } else if (game === 'mines') {
    if (target < 0 || target > 99) throw new Error('Mines box must be between 0 and 99.');
    gamePayout = 126n;
  } else if (game === 'keno') {
    if (target < 0 || target > 9) throw new Error('Keno choice must be between 0 and 9.');
    gamePayout = 950n;
  } else if (game === 'tower') {
    if (target < 0 || target > 2) throw new Error('Tower floor must be between 0 and 2.');
    gamePayout = 285n;
  } else if (game === 'baccarat') {
    if (target < 0 || target > 1) throw new Error('Baccarat choice must be Player or Banker.');
    gamePayout = 190n;
  } else {
    throw new Error(`Unsupported casino game: ${game}.`);
  }
  return gamePayout > maxPayoutBps ? maxPayoutBps : gamePayout;
}

export function requiredLiquidityMist(stakeMist: bigint, payoutPercent: bigint) {
  return stakeMist * payoutPercent / 100n + stakeMist * 250n / 10_000n;
}
