export const SUIBETS_ROYALE_NAME = 'SuiBets Royale';
export const SBR_TOKEN_SYMBOL = 'SBR';
export const SBR_TOKEN_DISCLOSURE =
  'SBR is the app display label for the existing on-chain JASON / SUIPUMP token. Wallet transactions still use that same token.';

export function displayTokenSymbol(asset: string) {
  return asset.toUpperCase() === 'JASON' ? SBR_TOKEN_SYMBOL : asset.toUpperCase();
}
