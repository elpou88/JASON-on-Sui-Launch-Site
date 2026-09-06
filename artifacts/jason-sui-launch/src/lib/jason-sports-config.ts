const packageId = (import.meta.env.VITE_JASON_SPORTS_PACKAGE_ID || '').trim();
const network = (import.meta.env.VITE_JASON_SPORTS_NETWORK || 'mainnet').trim();

function isSuiId(value: string) {
  return /^0x[a-fA-F0-9]{1,64}$/.test(value);
}

export const jasonSportsConfig = {
  packageId,
  network,
  jasonCoinType: (import.meta.env.VITE_JASON_SPORTS_JASON_COIN_TYPE || '0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP').trim(),
  enabled: network === 'mainnet' && isSuiId(packageId),
  error: !packageId
    ? 'The JASON sports package is not published/configured yet.'
    : network !== 'mainnet'
      ? 'The JASON sports package must be configured for Sui Mainnet.'
      : !isSuiId(packageId)
        ? 'The JASON sports package ID is invalid.'
        : '',
};