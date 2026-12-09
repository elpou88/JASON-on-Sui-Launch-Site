export type HouseLineSelection = {
  lineIndex: number;
  eventId: string;
};

export function houseLinesForAccumulatorMode<T>(
  lines: T[],
  accumulatorMode: boolean,
): T[];

export function toggleHouseLineSelection<T extends HouseLineSelection>(
  current: T[],
  line: T,
  accumulatorMode: boolean,
  maxLines?: number,
): T[];
