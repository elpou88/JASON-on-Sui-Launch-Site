const packageId = (import.meta.env.VITE_JASON_SPORTS_PACKAGE_ID || '0xec6d86145fb802d0ef2a4baf7eb7b4a7305a73ddf5eb2596355644ea5349e690').trim();
const network = (import.meta.env.VITE_JASON_SPORTS_NETWORK || 'mainnet').trim();
const defaultJasonCoinType = '0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP';
const jasonCoinType = (
  import.meta.env.VITE_JASON_SPORTS_JASON_COIN_TYPE
  || import.meta.env.VITE_JASON_COIN_TYPE
  || defaultJasonCoinType
).trim();
const houseMarketBookId = (import.meta.env.VITE_JASON_SPORTS_HOUSE_MARKET_BOOK_ID || '').trim();
const houseSuiBankId = (import.meta.env.VITE_JASON_SPORTS_HOUSE_SUI_BANK_ID || '').trim();
const houseJasonBankId = (import.meta.env.VITE_JASON_SPORTS_HOUSE_JASON_BANK_ID || '').trim();
const houseRailExplicitlyEnabled = import.meta.env.VITE_JASON_SPORTS_HOUSE_ENABLED === 'true';
// The currently pinned mainnet v1 package has no HouseBook/AdminCap ABI.
// Replace this only after a package passes controlled testnet verification.
export const JASON_SPORTS_HOUSE_ADMIN_VERIFIED_PACKAGE_ID: string | null = null;
// The published v1 package has no AdminCap or HouseBank limit setter.
export const JASON_SPORTS_HOUSE_LIMITS_VERIFIED_PACKAGE_ID: string | null = null;

function isSuiId(value: string) {
  return /^0x[a-fA-F0-9]{1,64}$/.test(value);
}

function isMoveCoinType(value: string) {
  return /^0x[a-fA-F0-9]{1,64}::[A-Za-z_][A-Za-z0-9_]*::[A-Za-z_][A-Za-z0-9_]*$/.test(value);
}

export const jasonSportsConfig = {
  packageId,
  network,
  jasonCoinType,
  houseMarketBookId,
  houseSuiBankId,
  houseJasonBankId,
  houseAdminVerified: JASON_SPORTS_HOUSE_ADMIN_VERIFIED_PACKAGE_ID === packageId,
  houseLimitsAdminVerified:
    JASON_SPORTS_HOUSE_ADMIN_VERIFIED_PACKAGE_ID === packageId
    && JASON_SPORTS_HOUSE_LIMITS_VERIFIED_PACKAGE_ID === packageId,
  houseEnabled: houseRailExplicitlyEnabled
    && JASON_SPORTS_HOUSE_ADMIN_VERIFIED_PACKAGE_ID === packageId
    && network === 'mainnet'
    && isSuiId(packageId)
    && isSuiId(houseMarketBookId)
    && (isSuiId(houseSuiBankId) || isSuiId(houseJasonBankId)),
  enabled: network === 'mainnet' && isSuiId(packageId) && isMoveCoinType(jasonCoinType),
  error: !packageId
    ? 'The JASON sports package is not published/configured yet.'
    : network !== 'mainnet'
      ? 'The JASON sports package must be configured for Sui Mainnet.'
      : !isSuiId(packageId)
        ? 'The JASON sports package ID is invalid.'
        : !isMoveCoinType(jasonCoinType)
          ? 'The JASON coin type is invalid. Configure the full package::module::type value.'
        : '',
};