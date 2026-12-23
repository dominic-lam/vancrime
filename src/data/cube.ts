import { addUp, type Counts, type CubeFile, type Dataset, type Filter } from './dataset';

/**
 * Answer a filter from the small count file, before the records have loaded.
 * The file has no street blocks, so it can't answer a filter with block text.
 */
export function countFromCube(cube: CubeFile, dataset: Dataset, filter: Filter): Counts | null {
  if (filter.block.trim()) return null;
  const none = dataset.neighbourhoods.length;
  const typeCount = dataset.types.length;
  const grid = new Uint32Array((none + 1) * typeCount);
  const byMonth = new Uint32Array(dataset.months.length);
  let total = 0;

  const add = (month: number, type: number, place: number, n: number) => {
    grid[place * typeCount + type] += n;
    if (filter.type !== null && filter.type !== type) return;
    if (filter.neighbourhood !== null && filter.neighbourhood !== place) return;
    byMonth[month] += n;
    total += n;
  };

  for (let month = filter.from; month <= filter.to; month++) {
    const key = dataset.months[month];
    for (const [type, perPlace] of Object.entries(cube.data[key] ?? {})) {
      perPlace.forEach((n, place) => add(month, Number(type), place, n));
    }
    for (const [type, n] of Object.entries(cube.no_neighbourhood[key] ?? {})) {
      add(month, Number(type), none, n);
    }
  }
  return { total, byMonth, ...addUp(grid, typeCount, filter) };
}
