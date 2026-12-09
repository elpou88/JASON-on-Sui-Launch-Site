export function houseLinesForAccumulatorMode(lines, accumulatorMode) {
  return accumulatorMode ? lines : lines.slice(0, 1);
}

export function toggleHouseLineSelection(current, line, accumulatorMode, maxLines = 10) {
  if (current.some((item) => item.lineIndex === line.lineIndex)) {
    return current.filter((item) => item.lineIndex !== line.lineIndex);
  }
  const withoutSameEvent = current.filter((item) => item.eventId !== line.eventId);
  if (!accumulatorMode) return [line];
  if (withoutSameEvent.length >= maxLines) return withoutSameEvent;
  return [...withoutSameEvent, line];
}
