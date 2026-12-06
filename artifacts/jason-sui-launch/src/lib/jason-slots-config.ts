import { loadCasinoConfig, type CasinoNetwork } from "@/lib/casino-config";
import { BROWSER_WAGERING_ENABLED, BROWSER_WAGERING_LOCK_REASON } from "@/lib/browser-wagering";

export type JasonSlotsConfig = {
  network: CasinoNetwork | null;
  packageId: string;
  suiHouseId: string;
  jasonHouseId: string;
  unifiedPackage: boolean;
  legacyPackageId: string;
  legacySuiHouseId: string;
  legacyJasonHouseId: string;
  jasonCoinType: string;
  enabled: boolean;
  wageringEnabled: boolean;
  wageringLockReason: string;
  error: string | null;
};

export const JASON_SLOTS_MAX_BET_MIST = 2_500_000_000n;
// Fail closed until the fresh type lineage is published and verified.
export const STANDALONE_MAINNET_SLOTS_ORIGINAL_PACKAGE_ID = "";
export const STANDALONE_MAINNET_SLOTS_PACKAGE_ID = "";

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
  const legacyPackageId = readEnv(env, "VITE_JASON_SLOTS_PACKAGE_ID");
  const legacySuiHouseId = readEnv(env, "VITE_JASON_SLOTS_SUI_HOUSE_ID");
  const legacyJasonHouseId = readEnv(env, "VITE_JASON_SLOTS_JASON_HOUSE_ID");
  const unifiedEnabled = readEnv(env, "VITE_JASON_CASINO_UNIFIED_SLOTS_ENABLED").toLowerCase() === "true";
  const unifiedPackagePin = readEnv(env, "VITE_JASON_CASINO_UNIFIED_PACKAGE_ID");
  const enabledFlag = readEnv(env, "VITE_JASON_SLOTS_ENABLED").toLowerCase() === "true";
  const unifiedPackagePinValid = isSuiId(unifiedPackagePin)
    && unifiedPackagePin.toLowerCase() === casino.packageId.toLowerCase();
  const unifiedHouseIdsValid = isSuiId(casino.houseId)
    && isSuiId(casino.jasonHouseId)
    && casino.houseId.toLowerCase() !== casino.jasonHouseId.toLowerCase();
  const legacyPackageIdValid = isSuiId(legacyPackageId);
  const legacyHousesValid = isSuiId(legacySuiHouseId)
    && isSuiId(legacyJasonHouseId)
    && legacySuiHouseId.toLowerCase() !== legacyJasonHouseId.toLowerCase()
    && ![casino.houseId, casino.jasonHouseId].some((existing) =>
      existing && (
        legacySuiHouseId.toLowerCase() === existing.toLowerCase()
        || legacyJasonHouseId.toLowerCase() === existing.toLowerCase()
      ),
    );
  const legacyPackageIsCurrent = casino.network !== "mainnet"
    || (
      isSuiId(STANDALONE_MAINNET_SLOTS_PACKAGE_ID)
      && legacyPackageId.toLowerCase() === STANDALONE_MAINNET_SLOTS_PACKAGE_ID
    );
  const legacyPackageIsSeparate = legacyPackageIdValid
    && legacyPackageIsCurrent
    && legacyPackageId.toLowerCase() !== casino.packageId.toLowerCase();
  const unifiedPackage = unifiedEnabled && unifiedPackagePinValid && unifiedHouseIdsValid;
  const packageId = unifiedPackage ? casino.packageId : legacyPackageId;
  const suiHouseId = unifiedPackage ? casino.houseId : legacySuiHouseId;
  const jasonHouseId = unifiedPackage ? casino.jasonHouseId : legacyJasonHouseId;
  const idsValid = casino.jasonEnabled && (unifiedEnabled
    ? unifiedPackage
    : legacyPackageIsSeparate && legacyHousesValid);
  const configIssues: string[] = [];
  if (!casino.jasonEnabled) {
    configIssues.push("The main JASON casino deployment is not configured.");
  }
  if (unifiedEnabled) {
    if (!isSuiId(unifiedPackagePin)) {
      configIssues.push("VITE_JASON_CASINO_UNIFIED_PACKAGE_ID is missing or invalid.");
    } else if (!unifiedPackagePinValid) {
      configIssues.push("The unified slots package ID must exactly match VITE_JASON_CASINO_PACKAGE_ID.");
    }
    if (!isSuiId(casino.houseId) || !isSuiId(casino.jasonHouseId)) {
      configIssues.push("The unified casino SUI and JASON House IDs must both be configured.");
    }
  } else {
    if (!legacyPackageIdValid) {
      configIssues.push("VITE_JASON_SLOTS_PACKAGE_ID is missing or invalid.");
    } else if (!legacyPackageIsCurrent) {
      configIssues.push("Mainnet slots must use the current package ID; older package versions remain callable.");
    } else if (!legacyPackageIsSeparate) {
      configIssues.push("The legacy slots package must be distinct from the casino package.");
    }
    if (!legacyHousesValid) {
      configIssues.push("Legacy slots require two distinct House IDs separate from the casino Houses.");
    }
  }
  if (!enabledFlag) {
    configIssues.push("Slots are locked until the isolated package and fresh House IDs are verified.");
  }
  const enabled = Boolean(enabledFlag && casino.network && idsValid);

  if (!casino.network) configIssues.unshift("The casino network is not configured.");
  const error = configIssues.length ? configIssues.join(" ") : null;

  return {
    network: casino.network,
    packageId,
    suiHouseId,
    jasonHouseId,
    unifiedPackage,
    legacyPackageId: unifiedPackage && legacyPackageIsSeparate ? legacyPackageId : "",
    legacySuiHouseId: unifiedPackage && legacyPackageIsSeparate ? legacySuiHouseId : "",
    legacyJasonHouseId: unifiedPackage && legacyPackageIsSeparate ? legacyJasonHouseId : "",
    jasonCoinType: casino.jasonCoinType,
    enabled,
    wageringEnabled: BROWSER_WAGERING_ENABLED,
    wageringLockReason: BROWSER_WAGERING_LOCK_REASON,
    error,
  };
}