export type CasinoTargetNetwork = 'testnet' | 'devnet' | 'mainnet';
export type CasinoMoveModule = 'casino' | 'poker';

export const MAINNET_CASINO_PACKAGE_ID = '0x96c40614b4aac3f26691859dde24ccc33d309ac5130f3f66f92c8a0a85ff8b64';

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
    throw new Error('Mainnet casino is locked to the verified v11 package.');
  }
  if (!/^[a-z][a-z0-9_]*$/.test(functionName)) {
    throw new Error('Casino Move function name is invalid.');
  }
  return `${config.packageId}::${moduleName}::${functionName}`;
}