export const SUIBETS_ROYALE_NAME = 'SuiBets Royale';
export const SBR_TOKEN_SYMBOL = 'SBR';

export function displayTokenSymbol(asset: string) {
  return asset.toUpperCase() === 'JASON' ? SBR_TOKEN_SYMBOL : asset.toUpperCase();
}
