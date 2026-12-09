const MAX_U64 = 0xffffffffffffffffn;

function parseLimitAmount(value, decimals) {
  const normalized = String(value ?? "").trim();
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null;
  if (!new RegExp(`^\\d+(?:\\.\\d{1,${decimals}})?$`).test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  try {
    const amount = BigInt(whole) * 10n ** BigInt(decimals)
      + BigInt(fraction.padEnd(decimals, "0") || 0);
    return amount <= MAX_U64 ? amount : null;
  } catch {
    return null;
  }
}

export function validateHouseBankLimitInputs(maxBetText, maxLiabilityText, decimals) {
  const maxBet = parseLimitAmount(maxBetText, decimals);
  const maxLiability = parseLimitAmount(maxLiabilityText, decimals);
  if (maxBet === null || maxLiability === null) {
    return { valid: false, reason: `Enter valid amounts with no more than ${decimals} decimal places.` };
  }
  if (maxBet <= 0n) {
    return { valid: false, reason: "Max bet must be greater than zero." };
  }
  if (maxLiability < maxBet) {
    return { valid: false, reason: "Max liability must be at least the max bet." };
  }
  return {
    valid: true,
    maxBet: maxBet.toString(),
    maxLiability: maxLiability.toString(),
  };
}
