export function validateHouseBankLimitInputs(
  maxBetText: string,
  maxLiabilityText: string,
  decimals: number,
):
  | { valid: true; maxBet: string; maxLiability: string }
  | { valid: false; reason: string };
