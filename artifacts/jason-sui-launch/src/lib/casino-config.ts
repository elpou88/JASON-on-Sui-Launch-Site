import {
  buildCasinoTarget,
  isStandaloneMainnetCasinoPackageId,
  isSharedGamesPackageVerified,
  LEGACY_MAINNET_CASINO_PACKAGE_IDS,
  STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
  STANDALONE_MAINNET_CASINO_PACKAGE_LINEAGE,
  STANDALONE_MAINNET_CASINO_PACKAGE_ID,
} from '@workspace/casino-target';
import { isHouseGameId, requiredHouseGamePayoutBps } from './house-game-rules';

export {
  buildCasinoTarget,
  isStandaloneMainnetCasinoPackageId,
  isSharedGamesPackageVerified,
  LEGACY_MAINNET_CASINO_PACKAGE_IDS,
  STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
  STANDALONE_MAINNET_CASINO_PACKAGE_LINEAGE,
  STANDALONE_MAINNET_CASINO_PACKAGE_ID,
} from '@workspace/casino-target';

export type CasinoNetwork = 'testnet' | 'devnet' | 'mainnet';

export type CasinoConfig = {
  network: CasinoNetwork | null;
  jasonCoinType: string;
  packageId: string;
  originalPackageId: string;
  packageLineage: string[];
  standaloneMainnet: boolean;
  houseId: string;
  jasonHouseId: string;
  jasonTableId: string;
  jasonTableV2Id: string;
  jasonTableV2Enabled: boolean;
  newGamesEnabled: boolean;
  houseGamesEnabled: boolean;
  houseGamesVerifiedPackageId: string;
  houseGamesPackageVerified: boolean;
  houseGamesAbiVerified: boolean;
  houseGamesWalletPreviewVerified: boolean;
  houseGamesHousesVerified: boolean;
  paidBingoEnabled: boolean;
  paidBingoPackageVerified: boolean;
  paidBingoAbiVerified: boolean;
  paidBingoHousesVerified: boolean;
  paidBingoKeeperVerified: boolean;
  paidBingoWalletPreviewVerified: boolean;
  sharedGamesEnabled: boolean;
  sharedGamesVerifiedPackageId: string;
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
const defaultJasonCoinType = '0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP';
const verifiedMainnetDeployment = {
  packageId: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  houseId: '0x335d3b6fd98005bd82f621f1a988c54bd7e83ed68295866cad9beb7b12454be0',
  jasonHouseId: '0x5a83c77db891d65f6457a3a27fe828d86531b4d8463bc8008873da5d5006548a',
  revenueConfigId: '0x45a238693e0a4a7438185754ab3d8e8c0eb38a3bc8efa41c84042f653a6cb943',
  originalPackageId: STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
};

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
  const useVerifiedMainnetDefaults = rawNetwork === 'mainnet';
  const jasonCoinType = readId(env, 'VITE_JASON_COIN_TYPE') || defaultJasonCoinType;
  const configuredPackageId = readId(env, 'VITE_JASON_CASINO_PACKAGE_ID')
    || (useVerifiedMainnetDefaults ? verifiedMainnetDeployment.packageId : '');
  const configuredStandaloneMainnet = readId(env, 'VITE_JASON_CASINO_STANDALONE_MAINNET');
  const standaloneMainnet = configuredStandaloneMainnet
    ? configuredStandaloneMainnet.toLowerCase() === 'true'
    : useVerifiedMainnetDefaults;
  // Railway compiles VITE_* values into the bundle and may omit unset build
  // args. The current standalone deployment is the safe public fallback;
  // explicit values still override it and are validated below.
  const packageId = configuredPackageId || (
    rawNetwork === 'mainnet' ? STANDALONE_MAINNET_CASINO_PACKAGE_ID : ''
  );
  const mainnetPackageMismatch = network === 'mainnet'
    && (!standaloneMainnet || !isStandaloneMainnetCasinoPackageId(packageId));
  const houseId = readId(env, 'VITE_JASON_CASINO_HOUSE_ID')
    || (useVerifiedMainnetDefaults ? verifiedMainnetDeployment.houseId : '');
  const jasonHouseId = readId(env, 'VITE_JASON_CASINO_JASON_HOUSE_ID')
    || (useVerifiedMainnetDefaults ? verifiedMainnetDeployment.jasonHouseId : '');
  const jasonTableId = readId(env, 'VITE_JASON_CASINO_JASON_TABLE_ID');
  const jasonTableV2Id = readId(env, 'VITE_JASON_CASINO_JASON_TABLE_V2_ID');
  const configuredV2Enabled = readId(env, 'VITE_JASON_CASINO_JASON_TABLE_V2_ENABLED').toLowerCase();
  const jasonTableV2Enabled = configuredV2Enabled
    ? configuredV2Enabled === 'true'
    : false;
  const revenueConfigId = readId(env, 'VITE_JASON_CASINO_REVENUE_CONFIG_ID')
    || (useVerifiedMainnetDefaults ? verifiedMainnetDeployment.revenueConfigId : '');
  const configuredNewGamesEnabled = readId(env, 'VITE_JASON_CASINO_NEW_GAMES_ENABLED').toLowerCase();
  const newGamesEnabled = configuredNewGamesEnabled
    ? configuredNewGamesEnabled === 'true'
    : useVerifiedMainnetDefaults;
  // Keep the ten additional House games locked until each release check is
  // independently attested for the exact target package.
  const configuredHouseGamesEnabled = readId(env, 'VITE_JASON_HOUSE_GAMES_ENABLED').toLowerCase() === 'true';
  const houseGamesVerifiedPackageId = readId(env, 'VITE_JASON_HOUSE_GAMES_VERIFIED_PACKAGE_ID');
  const houseGamesAbiVerifiedPackageId = readId(env, 'VITE_JASON_HOUSE_GAMES_ABI_VERIFIED_PACKAGE_ID');
  const houseGamesWalletPreviewVerifiedPackageId = readId(env, 'VITE_JASON_HOUSE_GAMES_WALLET_PREVIEW_VERIFIED_PACKAGE_ID');
  const houseGamesHousesVerifiedPackageId = readId(env, 'VITE_JASON_HOUSE_GAMES_HOUSES_VERIFIED_PACKAGE_ID');
  const houseGamesPackageVerified = isSuiId(houseGamesVerifiedPackageId)
    && packageId.toLowerCase() === houseGamesVerifiedPackageId.toLowerCase();
  const houseGamesAbiVerified = isSuiId(houseGamesAbiVerifiedPackageId)
    && packageId.toLowerCase() === houseGamesAbiVerifiedPackageId.toLowerCase();
  const houseGamesWalletPreviewVerified = isSuiId(houseGamesWalletPreviewVerifiedPackageId)
    && packageId.toLowerCase() === houseGamesWalletPreviewVerifiedPackageId.toLowerCase();
  const houseGamesHousesVerified = isSuiId(houseGamesHousesVerifiedPackageId)
    && packageId.toLowerCase() === houseGamesHousesVerifiedPackageId.toLowerCase();
  const houseGamesEnabled = configuredHouseGamesEnabled
    && houseGamesPackageVerified
    && houseGamesAbiVerified
    && houseGamesWalletPreviewVerified
    && houseGamesHousesVerified
    && (network !== 'mainnet' || isStandaloneMainnetCasinoPackageId(packageId));
  const configuredPaidBingoEnabled = readId(env, 'VITE_JASON_CASINO_PAID_BINGO_ENABLED').toLowerCase() === 'true';
  const paidBingoPackagePin = readId(env, 'VITE_JASON_CASINO_PAID_BINGO_PACKAGE_VERIFIED_ID');
  const paidBingoAbiPin = readId(env, 'VITE_JASON_CASINO_PAID_BINGO_ABI_VERIFIED_ID');
  const paidBingoHousesPin = readId(env, 'VITE_JASON_CASINO_PAID_BINGO_HOUSES_VERIFIED_ID');
  const paidBingoKeeperPin = readId(env, 'VITE_JASON_CASINO_PAID_BINGO_KEEPER_VERIFIED_ID');
  const paidBingoWalletPreviewPin = readId(env, 'VITE_JASON_CASINO_PAID_BINGO_WALLET_PREVIEW_VERIFIED_ID');
  const paidBingoPackageVerified = isSuiId(paidBingoPackagePin)
    && packageId.toLowerCase() === paidBingoPackagePin.toLowerCase();
  const paidBingoAbiVerified = isSuiId(paidBingoAbiPin)
    && packageId.toLowerCase() === paidBingoAbiPin.toLowerCase();
  const paidBingoHousesVerified = isSuiId(paidBingoHousesPin)
    && packageId.toLowerCase() === paidBingoHousesPin.toLowerCase();
  const paidBingoKeeperVerified = isSuiId(paidBingoKeeperPin)
    && packageId.toLowerCase() === paidBingoKeeperPin.toLowerCase();
  const paidBingoWalletPreviewVerified = isSuiId(paidBingoWalletPreviewPin)
    && packageId.toLowerCase() === paidBingoWalletPreviewPin.toLowerCase();
  const paidBingoEnabled = configuredPaidBingoEnabled
    && paidBingoPackageVerified
    && paidBingoAbiVerified
    && paidBingoHousesVerified
    && paidBingoKeeperVerified
    && paidBingoWalletPreviewVerified
    && (network !== 'mainnet' || isStandaloneMainnetCasinoPackageId(packageId));
  const configuredSharedGamesEnabled = readId(env, 'VITE_JASON_CASINO_SHARED_GAMES_ENABLED').toLowerCase() === 'true';
  const sharedGamesVerifiedPackageId = readId(env, 'VITE_JASON_CASINO_SHARED_GAMES_VERIFIED_PACKAGE_ID');
  // Horse-Race Pools and Tic-Tac-Toe are source-only until the exact package
  // containing shared_games has passed ABI and wallet-preview checks. Never
  // let this source pin turn on mainnet transactions.
  const sharedGamesEnabled = isSharedGamesPackageVerified({
    enabled: configuredSharedGamesEnabled,
    network,
    packageId,
    verifiedPackageId: sharedGamesVerifiedPackageId,
  });
  const configuredCommitRevealEnabled = readId(env, 'VITE_JASON_CASINO_COMMIT_REVEAL_ENABLED').toLowerCase();
  const commitRevealEnabled = configuredCommitRevealEnabled
    ? configuredCommitRevealEnabled === 'true'
    : useVerifiedMainnetDefaults;
  const configuredPayoutClaimEnabled = readId(env, 'VITE_JASON_CASINO_PAYOUT_CLAIM_ENABLED').toLowerCase();
  const payoutClaimEnabled = configuredPayoutClaimEnabled
    ? configuredPayoutClaimEnabled === 'true'
    : useVerifiedMainnetDefaults;
  // Keep the one-transaction claimable rail disabled on mainnet. Mainnet uses
  // commit/reveal plus a separate claim so the wallet never previews a
  // direct random payout.
  const configuredClaimablePlayEnabled = readId(env, 'VITE_JASON_CASINO_CLAIMABLE_PLAY_ENABLED').toLowerCase();
  const claimablePlayEnabled = network === 'mainnet'
    ? false
    : configuredClaimablePlayEnabled === 'true';
  // Keep an explicit false override available for emergency shutdowns.
  const configuredFairOddsEnabled = readId(env, 'VITE_JASON_CASINO_FAIR_ODDS_ENABLED').toLowerCase();
  const fairOddsEnabled = configuredFairOddsEnabled
    ? configuredFairOddsEnabled === 'true'
    : useVerifiedMainnetDefaults;
  const configuredOriginalPackage = readId(env, 'VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID');
  const originalPackageId = configuredOriginalPackage
    || (useVerifiedMainnetDefaults ? verifiedMainnetDeployment.originalPackageId : packageId);
  const configuredLineage = readLineage(env, 'VITE_JASON_CASINO_PACKAGE_LINEAGE');
  const packageLineage = uniqueIds([
    packageId,
    configuredPackageId,
    originalPackageId,
    ...(useVerifiedMainnetDefaults ? STANDALONE_MAINNET_CASINO_PACKAGE_LINEAGE : []),
    ...configuredLineage,
  ]);
  const missing: string[] = [];

  if (!network) missing.push('VITE_JASON_CASINO_NETWORK must be testnet, devnet, or mainnet');
  if (network === 'mainnet' && !standaloneMainnet) missing.push('VITE_JASON_CASINO_STANDALONE_MAINNET must be true for mainnet');
  if (mainnetPackageMismatch) missing.push('Mainnet casino must use the current standalone package ID');
  if (!isSuiId(packageId)) missing.push('VITE_JASON_CASINO_PACKAGE_ID is missing or invalid');
  if (!isSuiId(originalPackageId)) missing.push('VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID is missing or invalid');
  if (configuredLineage.some((value) => !isSuiId(value))) missing.push('VITE_JASON_CASINO_PACKAGE_LINEAGE contains an invalid package ID');
  if (network === 'mainnet' && [packageId, originalPackageId, ...configuredLineage].some((value) => LEGACY_MAINNET_CASINO_PACKAGE_IDS.some((legacyId) => value.toLowerCase() === legacyId))) {
    missing.push('Mainnet package lineage contains a retired package ID');
  }
  if (!isSuiId(houseId)) missing.push('VITE_JASON_CASINO_HOUSE_ID is missing or invalid');
  if (!isSuiId(revenueConfigId)) missing.push('VITE_JASON_CASINO_REVENUE_CONFIG_ID is missing or invalid');

  return {
    network,
    jasonCoinType,
    packageId,
    originalPackageId,
    packageLineage,
    standaloneMainnet,
    houseId,
    jasonHouseId,
    jasonTableId,
    jasonTableV2Id,
    jasonTableV2Enabled,
    newGamesEnabled,
    houseGamesEnabled,
    houseGamesVerifiedPackageId,
    houseGamesPackageVerified,
    houseGamesAbiVerified,
    houseGamesWalletPreviewVerified,
    houseGamesHousesVerified,
    paidBingoEnabled,
    paidBingoPackageVerified,
    paidBingoAbiVerified,
    paidBingoHousesVerified,
    paidBingoKeeperVerified,
    paidBingoWalletPreviewVerified,
    sharedGamesEnabled,
    sharedGamesVerifiedPackageId,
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

export function houseGamesPendingReleaseChecks(
  config: Pick<
    CasinoConfig,
    | 'network'
    | 'packageId'
    | 'houseGamesEnabled'
    | 'houseGamesPackageVerified'
    | 'houseGamesAbiVerified'
    | 'houseGamesWalletPreviewVerified'
    | 'houseGamesHousesVerified'
  >,
) {
  const pending: string[] = [];
  const unsupportedMainnetPackage = config.network === 'mainnet'
    && !isStandaloneMainnetCasinoPackageId(config.packageId);

  if (!config.houseGamesPackageVerified) pending.push('package pin');
  if (unsupportedMainnetPackage) pending.push('supported mainnet package');
  if (!config.houseGamesAbiVerified) pending.push('live ABI/result review');
  if (!config.houseGamesWalletPreviewVerified) pending.push('wallet preview');
  if (!config.houseGamesHousesVerified) pending.push('House lineage/reserve');
  if (!pending.length && !config.houseGamesEnabled) pending.push('release approval');

  return pending;
}

export function paidBingoPendingReleaseChecks(
  config: Pick<
    CasinoConfig,
    | 'network'
    | 'packageId'
    | 'paidBingoEnabled'
    | 'paidBingoPackageVerified'
    | 'paidBingoAbiVerified'
    | 'paidBingoHousesVerified'
    | 'paidBingoKeeperVerified'
    | 'paidBingoWalletPreviewVerified'
  >,
) {
  const pending: string[] = [];
  if (!config.paidBingoPackageVerified) pending.push('package pin');
  if (config.network === 'mainnet' && !isStandaloneMainnetCasinoPackageId(config.packageId)) {
    pending.push('supported mainnet package');
  }
  if (!config.paidBingoAbiVerified) pending.push('published ABI and result review');
  if (!config.paidBingoHousesVerified) pending.push('House lineage and reserve check');
  if (!config.paidBingoKeeperVerified) pending.push('independent keeper verification');
  if (!config.paidBingoWalletPreviewVerified) pending.push('wallet-preview review');
  if (!pending.length && !config.paidBingoEnabled) pending.push('explicit release approval');
  return pending;
}

export function expectedStructType(
  config: Pick<CasinoConfig, 'packageId' | 'originalPackageId' | 'packageLineage'>,
  structName:
    | 'House'
    | 'JasonHouse'
    | 'RevenueConfig'
    | 'JasonBlackjackTable'
    | 'JasonBlackjackTableV2'
    | 'JasonBingoRound'
    | 'JasonBingoKeeperCap',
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
  if (isHouseGameId(game)) {
    // The House-games contract rejects a cap below its advertised schedule.
    // Reserve the full rule payout here; a lower cap is a separate UI blocker.
    return BigInt(requiredHouseGamePayoutBps(game, target));
  }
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
