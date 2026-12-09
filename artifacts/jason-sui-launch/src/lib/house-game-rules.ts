import { decodeSicBoOutcome, expectedSicBoWin } from '@workspace/casino-target';
export { decodeSicBoOutcome } from '@workspace/casino-target';

export const HOUSE_GAME_IDS = [
  'crash',
  'sicbo',
  'craps',
  'casinoWar',
  'dragonTiger',
  'bingo',
  'darts',
  'threeDoors',
  'teddyPicker',
  'duckRace',
] as const;

export type HouseGameId = typeof HOUSE_GAME_IDS[number];

export const HOUSE_GAME_LABELS: Record<HouseGameId, string> = {
  crash: 'Crash',
  sicbo: 'Sic Bo',
  craps: 'Craps',
  casinoWar: 'Casino War',
  dragonTiger: 'Dragon Tiger',
  bingo: 'Bingo',
  darts: 'Darts',
  threeDoors: 'Three Doors',
  teddyPicker: 'Teddy Picker',
  duckRace: 'Duck Race',
};

export function isHouseGameId(game: string): game is HouseGameId {
  return (HOUSE_GAME_IDS as readonly string[]).includes(game);
}

export function houseGameTargetLimits(game: HouseGameId): [number, number] {
  if (game === 'crash') return [2, 5];
  if (game === 'sicbo' || game === 'casinoWar' || game === 'dragonTiger') return [0, 1];
  if (game === 'craps') return [0, 0];
  if (game === 'threeDoors') return [0, 2];
  return [0, 3];
}

export function requiredHouseGamePayoutBps(game: HouseGameId, target: number): number {
  const [minimum, maximum] = houseGameTargetLimits(game);
  if (!Number.isInteger(target) || target < minimum || target > maximum) {
    throw new Error(`${game} selection must be between ${minimum} and ${maximum}.`);
  }
  if (game === 'crash') return target * 95;
  if (game === 'sicbo') return 190;
  if (game === 'craps') return 189;
  if (game === 'casinoWar' || game === 'dragonTiger') return 189;
  if (game === 'bingo' || game === 'darts' || game === 'duckRace') return 380;
  if (game === 'threeDoors') return 285;
  return 300;
}

export function maximumHouseGamePayoutBps(game: HouseGameId): bigint {
  const [minimum, maximum] = houseGameTargetLimits(game);
  let highest = 0;
  for (let target = minimum; target <= maximum; target += 1) {
    highest = Math.max(highest, requiredHouseGamePayoutBps(game, target));
  }
  return BigInt(highest);
}

export function houseGameOutcomeBounds(game: HouseGameId): [number, number] {
  if (game === 'crash') return [1, 100];
  if (game === 'sicbo') return [111, 666];
  if (game === 'craps') return [202, 1212];
  if (game === 'casinoWar' || game === 'dragonTiger') return [101, 1313];
  if (game === 'bingo' || game === 'darts' || game === 'duckRace') return [0, 3];
  if (game === 'threeDoors') return [0, 2];
  return [0, 99];
}

export function isValidHouseGameOutcome(game: HouseGameId, outcome: number) {
  if (!Number.isInteger(outcome)) return false;
  const [minimum, maximum] = houseGameOutcomeBounds(game);
  if (outcome < minimum || outcome > maximum) return false;
  if (game === 'sicbo') return decodeSicBoOutcome(outcome) !== null;
  if (game === 'craps') {
    const comeOut = Math.floor(outcome / 100);
    const finalRoll = outcome % 100;
    if (comeOut === 7 || comeOut === 11 || comeOut === 2 || comeOut === 3 || comeOut === 12) {
      return finalRoll === comeOut;
    }
    return [4, 5, 6, 8, 9, 10].includes(comeOut)
      && (finalRoll === comeOut || finalRoll === 7);
  }
  if (game === 'casinoWar' || game === 'dragonTiger') {
    const leftRank = Math.floor(outcome / 100);
    const rightRank = outcome % 100;
    return leftRank >= 1 && leftRank <= 13 && rightRank >= 1 && rightRank <= 13;
  }
  return true;
}

export function expectedHouseGameWin(game: HouseGameId, target: number, outcome: number): boolean | null {
  const [minimum, maximum] = houseGameTargetLimits(game);
  if (!Number.isInteger(target) || target < minimum || target > maximum || !isValidHouseGameOutcome(game, outcome)) {
    return null;
  }
  if (game === 'crash') return outcome <= Math.floor(100 / target);
  if (game === 'sicbo') return expectedSicBoWin(target, outcome);
  if (game === 'craps') {
    const comeOut = Math.floor(outcome / 100);
    const finalRoll = outcome % 100;
    return comeOut === 7 || comeOut === 11
      || (![2, 3, 12].includes(comeOut) && finalRoll === comeOut);
  }
  if (game === 'casinoWar' || game === 'dragonTiger') {
    const playerRank = Math.floor(outcome / 100);
    const houseRank = outcome % 100;
    const playerValue = playerRank === 1 ? 14 : playerRank;
    const houseValue = houseRank === 1 ? 14 : houseRank;
    return playerRank === houseRank || (target === 0 ? playerValue > houseValue : houseValue > playerValue);
  }
  if (game === 'teddyPicker') return outcome >= 35;
  return outcome === target;
}

export function expectedHouseGamePayoutBps(game: HouseGameId, target: number, outcome: number): number | null {
  const won = expectedHouseGameWin(game, target, outcome);
  if (won === null) return null;
  if (!won) return 0;
  if ((game === 'casinoWar' || game === 'dragonTiger')
    && Math.floor(outcome / 100) === outcome % 100) {
    return 100;
  }
  if (game === 'teddyPicker') {
    if (outcome < 65) return 100;
    if (outcome < 85) return 150;
    if (outcome < 95) return 200;
    return 300;
  }
  return requiredHouseGamePayoutBps(game, target);
}

export function isHouseGamePayoutCapSufficient(game: HouseGameId, target: number, maxPayoutBps: bigint) {
  return maxPayoutBps >= BigInt(requiredHouseGamePayoutBps(game, target));
}

export function formatSicBoOutcome(outcome: number) {
  const decoded = decodeSicBoOutcome(outcome);
  if (!decoded) return `INVALID DICE RESULT ${outcome}`;
  const [first, second, third] = decoded.dice;
  const side = decoded.triple
    ? 'TRIPLE · BOTH SIDES LOSE'
    : decoded.total <= 10
      ? 'LOW'
      : 'HIGH';
  return `DICE ${first} · ${second} · ${third} · TOTAL ${decoded.total} · ${side}`;
}
