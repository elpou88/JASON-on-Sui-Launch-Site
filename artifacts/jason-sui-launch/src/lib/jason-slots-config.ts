import { loadCasinoConfig, type CasinoNetwork } from "@/lib/casino-config";
import { BROWSER_WAGERING_ENABLED, BROWSER_WAGERING_LOCK_REASON } from "@/lib/browser-wagering";

export type JasonSlotsConfig = {
  network: CasinoNetwork | null;
  packageId: string;
  suiHouseId: string;
  jasonHouseId: string;
  jasonCoinType: string;
  enabled: boolean;
  wageringEnabled: boolean;
  wageringLockReason: string;
  error: string | null;
};

export const JASON_SLOTS_MAX_BET_MIST = 2_500_000_000n;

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
  const packageIdValid = isSuiId(packageId);
  const suiHouseIdValid = isSuiId(suiHouseId);
  const jasonHouseIdValid = isSuiId(jasonHouseId);
  const packageIsSeparate = packageIdValid && packageId.toLowerCase() !== casino.packageId.toLowerCase();
  const housesAreDistinct =
    suiHouseIdValid &&
    jasonHouseIdValid &&
    suiHouseId.toLowerCase() !== jasonHouseId.toLowerCase();
  const housesAreSeparate =
    suiHouseIdValid &&
    jasonHouseIdValid &&
    ![casino.houseId, casino.jasonHouseId].some(
      (existing) => existing && (
        suiHouseId.toLowerCase() === existing.toLowerCase() ||
        jasonHouseId.toLowerCase() === existing.toLowerCase()
      ),
    );
  const idsValid =
    casino.jasonEnabled &&
    packageIsSeparate &&
    housesAreDistinct &&
    housesAreSeparate;
  const configIssues: string[] = [];
  if (!casino.jasonEnabled) {
    configIssues.push("The main JASON casino deployment is not configured.");
  }
  if (!packageIdValid) {
    configIssues.push("VITE_JASON_SLOTS_PACKAGE_ID is missing or invalid.");
  } else if (!packageIsSeparate) {
    configIssues.push("VITE_JASON_SLOTS_PACKAGE_ID must be the standalone slots package, not the casino package.");
  }
  if (!suiHouseIdValid) {
    configIssues.push("VITE_JASON_SLOTS_SUI_HOUSE_ID is missing or invalid.");
  }
  if (!jasonHouseIdValid) {
    configIssues.push("VITE_JASON_SLOTS_JASON_HOUSE_ID is missing or invalid.");
  }
  if (suiHouseIdValid && jasonHouseIdValid && !housesAreDistinct) {
    configIssues.push("The SUI and JASON slots house IDs must be different objects.");
  }
  if (suiHouseIdValid && jasonHouseIdValid && !housesAreSeparate) {
    configIssues.push("Slots must use their own houses, separate from the casino houses.");
  }
  if (!enabledFlag) {
    configIssues.push("Set VITE_JASON_SLOTS_ENABLED=true in the Railway website service, then redeploy.");
  }
  const enabled = Boolean(enabledFlag && casino.network && idsValid);

  if (!casino.network) configIssues.unshift("The casino network is not configured.");
  const error = configIssues.length ? configIssues.join(" ") : null;

  return {
    network: casino.network,
    packageId,
    suiHouseId,
    jasonHouseId,
    jasonCoinType: casino.jasonCoinType,
    enabled,
    wageringEnabled: BROWSER_WAGERING_ENABLED,
    wageringLockReason: BROWSER_WAGERING_LOCK_REASON,
    error,
  };
}