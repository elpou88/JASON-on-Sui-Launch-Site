import { loadCasinoConfig, type CasinoNetwork } from "@/lib/casino-config";

export type JasonSlotsConfig = {
  network: CasinoNetwork | null;
  packageId: string;
  suiHouseId: string;
  jasonHouseId: string;
  jasonCoinType: string;
  enabled: boolean;
  error: string | null;
};

const runtimeEnv = (import.meta as ImportMeta & { env?: Record<string, unknown> }).env || {};

function readEnv(env: Record<string, unknown>, name: string) {
  return typeof env[name] === "string" ? env[name].trim() : "";
}

function isSuiId(value: string) {
  return /^0x[0-9a-f]{1,64}$/i.test(value);
}

export function loadJasonSlotsConfig(
  env: Record<string, unknown> = runtimeEnv,
): JasonSlotsConfig {
  const casino = loadCasinoConfig(env);
  const packageId = readEnv(env, "VITE_JASON_SLOTS_PACKAGE_ID");
  const suiHouseId = readEnv(env, "VITE_JASON_SLOTS_SUI_HOUSE_ID");
  const jasonHouseId = readEnv(env, "VITE_JASON_SLOTS_JASON_HOUSE_ID");
  const enabledFlag = readEnv(env, "VITE_JASON_SLOTS_ENABLED").toLowerCase() === "true";
  const idsValid =
    casino.jasonEnabled &&
    isSuiId(packageId) &&
    isSuiId(suiHouseId) &&
    isSuiId(jasonHouseId) &&
    packageId.toLowerCase() !== casino.packageId.toLowerCase() &&
    suiHouseId.toLowerCase() !== jasonHouseId.toLowerCase() &&
    ![casino.houseId, casino.jasonHouseId].some(
      (existing) => existing && (
        suiHouseId.toLowerCase() === existing.toLowerCase() ||
        jasonHouseId.toLowerCase() === existing.toLowerCase()
      ),
    );
  const enabled = Boolean(enabledFlag && casino.network && idsValid);

  let error: string | null = null;
  if (!casino.network) {
    error = "The casino network is not configured.";
  } else if (!enabledFlag) {
    error = "Standalone slots are disabled until their package and separate houses are deployed.";
  } else if (!idsValid) {
    error = "Slots require a new package ID and two distinct, separate house IDs.";
  }

  return {
    network: casino.network,
    packageId,
    suiHouseId,
    jasonHouseId,
    jasonCoinType: casino.jasonCoinType,
    enabled,
    error,
  };
}