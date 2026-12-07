export type CasinoTargetNetwork = 'testnet' | 'devnet' | 'mainnet';
export type CasinoMoveModule = 'casino' | 'poker' | 'shared_games' | 'poker_games';

// These package IDs belong to the retired casino lineage. They remain callable
// on Sui, so a mainnet browser must never target them.
export const LEGACY_MAINNET_CASINO_PACKAGE_IDS = [
  '0x3e3c6e11f502a40e696c62e9299f830c69e66e80c4d71024efba6e9bc10e499',
  '0x96c40614b4aac3f26691859dde24ccc33d309ac5130f3f66f92c8a0a85ff8b64',
  '0x2e8ab7383bf6310a49310645ab74814a313bd6fc8b266672a36eb5043b02ab03',
  '0xa4a19191fd9de314736ecba219d39b98b133e9830325077bccdf811c8f88db09',
  '0x76dc245d97ca2c7730d27362410192fe3c9b7fa97e8665dfdaf3f92a8d2bc1ca',
  '0x57a0bbe112184a395e35494871a3f65e420fde2624ca6da8de1144021475d03b',
  '0x0181780b0d56f09557679a8e46335ed941a550e51221598ad8fa9e59a62a87a0',
  '0xed40b90097e36a14dc6ca00562ec781a060a344d9e4175db18a80893687ad9c4',
  '0x99d3caafe2e4a26d6f8da03773a672190c13da099c1715aac789254046db99f4',
] as const;

// Current call target. Sui keeps previous package versions callable, so the
// frontend must address only this package ID on mainnet.
export const STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID =
  '0x008b740c1cf1ed12ac1beced0ae600a2df151696545e40af16993aaaab9fe3d0';

export const STANDALONE_MAINNET_CASINO_PACKAGE_LINEAGE = [
  STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
  '0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde',
  '0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f',
] as const;

export const STANDALONE_MAINNET_CASINO_PACKAGE_ID =
  '0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f';

export const MAINNET_CASINO_PACKAGE_ID = STANDALONE_MAINNET_CASINO_PACKAGE_ID;

function isSuiId(value: string) {
  return /^0x[0-9a-f]{1,64}$/i.test(value);
}

export function isSharedGamesPackageVerified(input: {
  enabled: boolean;
  network: CasinoTargetNetwork | null;
  packageId: string;
  verifiedPackageId: string;
}) {
  return input.enabled
    && isSuiId(input.verifiedPackageId)
    && input.packageId.toLowerCase() === input.verifiedPackageId.toLowerCase()
    && input.network !== 'mainnet';
}

export function isPokerGamesPackageVerified(input: {
  enabled: boolean;
  network: CasinoTargetNetwork | null;
  packageId: string;
  verifiedPackageId: string;
}) {
  return input.enabled
    && isSuiId(input.verifiedPackageId)
    && input.packageId.toLowerCase() === input.verifiedPackageId.toLowerCase()
    && input.network !== 'mainnet';
}

export function isStandaloneMainnetCasinoPackageId(value: string) {
  return isSuiId(value)
    && value.toLowerCase() === STANDALONE_MAINNET_CASINO_PACKAGE_ID.toLowerCase();
}

export function buildCasinoTarget(
  config: { network: CasinoTargetNetwork | null; packageId: string },
  moduleName: CasinoMoveModule,
  functionName: string,
) {
  if (!config.network) {
    throw new Error('Casino network is not configured.');
  }
  if (!isSuiId(config.packageId)) {
    throw new Error('Casino package ID is missing or invalid.');
  }
  if (config.network === 'mainnet' && !isStandaloneMainnetCasinoPackageId(config.packageId)) {
    throw new Error('Mainnet casino must use the current standalone package ID.');
  }
  if (!/^[a-z][a-z0-9_]*$/.test(functionName)) {
    throw new Error('Casino Move function name is invalid.');
  }
  return `${config.packageId}::${moduleName}::${functionName}`;
}