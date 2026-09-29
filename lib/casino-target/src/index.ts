export type CasinoTargetNetwork = 'testnet' | 'devnet' | 'mainnet';
export type CasinoMoveModule = 'casino' | 'poker';

export const MAINNET_CASINO_PACKAGE_ID = '0x3e3c6e11f502a40e696c62e9299f830c69e66e80c4d71024efba6e9bc10e4994';

function isSuiId(value: string) {
  return /^0x[0-9a-f]{1,64}$/i.test(value);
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
  if (config.network === 'mainnet' && config.packageId.toLowerCase() !== MAINNET_CASINO_PACKAGE_ID) {
    throw new Error('Mainnet casino is locked to the verified v12 package.');
  }
  if (!/^[a-z][a-z0-9_]*$/.test(functionName)) {
    throw new Error('Casino Move function name is invalid.');
  }
  return `${config.packageId}::${moduleName}::${functionName}`;
}