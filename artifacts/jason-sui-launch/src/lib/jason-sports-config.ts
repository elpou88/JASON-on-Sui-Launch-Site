const packageId = (import.meta.env.VITE_JASON_SPORTS_PACKAGE_ID || '0xd51fe151bec66a15b086a67c1cfce9b05759ddac1d73fcd3e14324ad202b2e59').trim();
const network = (import.meta.env.VITE_JASON_SPORTS_NETWORK || 'mainnet').trim();

function isSuiId(value: string) {
  return /^0x[a-fA-F0-9]{1,64}$/.test(value);
}

export const jasonSportsConfig = {
  packageId,
  network,
  configId: (import.meta.env.VITE_JASON_SPORTS_CONFIG_ID || '0xcf87ec33ef5babaa031ac19fe9618b7aec268d931ef2c0d21ac0ffe8ebb4c7cf').trim(),
  registryId: (import.meta.env.VITE_JASON_SPORTS_REGISTRY_ID || '0x3660345fc5fd4b6e9f638a1bf99977167aae55aa6cd773f0982e19b0a964116d').trim(),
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