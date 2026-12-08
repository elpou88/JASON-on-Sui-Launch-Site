export type SicBoOutcome = {
  dice: readonly [number, number, number];
  total: number;
  triple: boolean;
};

export function decodeSicBoOutcome(outcome: number): SicBoOutcome | null {
  if (!Number.isInteger(outcome) || outcome < 111 || outcome > 666) return null;

  const dice = [
    Math.floor(outcome / 100),
    Math.floor(outcome / 10) % 10,
    outcome % 10,
  ] as const;
  if (dice.some((die) => die < 1 || die > 6)) return null;

  return {
    dice,
    total: dice[0] + dice[1] + dice[2],
    triple: dice[0] === dice[1] && dice[1] === dice[2],
  };
}

export function expectedSicBoWin(target: number, outcome: number): boolean | null {
  if (target !== 0 && target !== 1) return null;
  const decoded = decodeSicBoOutcome(outcome);
  if (!decoded) return null;
  if (decoded.triple) return false;

  return target === 0
    ? decoded.total >= 4 && decoded.total <= 10
    : decoded.total >= 11 && decoded.total <= 17;
}
