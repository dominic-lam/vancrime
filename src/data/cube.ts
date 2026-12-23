import type { Counts, CubeFile, Dataset, Filter } from './dataset';

/**
 * Answer a filter from the small count file, before the records have loaded.
 * The file has no street blocks, so it can't answer a filter with block text.
 */
export function countFromCube(cube: CubeFile, dataset: Dataset, filter: Filter): Counts | null {
  if (filter.block.trim()) return null;
  const none = dataset.neighbourhoods.length;
  const counts: Counts = {
    total: 0,
    byMonth: new Uint32Array(dataset.months.length),
    byType: new Uint32Array(dataset.types.length),
    byNeighbourhood: new Uint32Array(none + 1),
  };

  const add = (month: number, type: number, neighbourhood: number, n: number) => {
    const typeMatches = filter.type === null || filter.type === type;
    const placeMatches = filter.neighbourhood === null || filter.neighbourhood === neighbourhood;
    if (typeMatches) counts.byNeighbourhood[neighbourhood] += n;
    if (placeMatches) counts.byType[type] += n;
    if (typeMatches && placeMatches) {
      counts.byMonth[month] += n;
      counts.total += n;
    }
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
  return counts;
}
