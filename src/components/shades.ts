/** Pale yellow to dark red: more records, hotter. Shared by the map, its legend and the lists. */
export const RAMP = ['#fff5d6', '#fed976', '#fd9d43', '#f24f34', '#b30d28'];
export const NONE = '#3a4350';

/** Lowest count of each shade: the areas that have records, split into five even groups. */
export function shadeStarts(counts: number[]): number[] {
  const sorted = counts.filter((n) => n > 0).sort((a, b) => a - b);
  const starts = RAMP.map((_, i) =>
    i === 0 ? 1 : (sorted[Math.floor((i / RAMP.length) * sorted.length)] ?? i + 1),
  );
  for (let i = 1; i < starts.length; i++) starts[i] = Math.max(starts[i], starts[i - 1] + 1);
  return starts;
}

export const shadeOf = (n: number, starts: number[]) =>
  n > 0 ? RAMP[starts.findLastIndex((start) => n >= start)] : NONE;

/** Shade by share of the largest value, for a list that isn't on the map's scale. */
export const shadeOfShare = (share: number) =>
  RAMP[Math.min(RAMP.length - 1, Math.floor(share * RAMP.length))];
