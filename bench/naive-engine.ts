/**
 * The simple way, kept only to measure against (see docs/performance.md). Every record is a
 * plain object, and filtering and sorting run on the main thread. The screen is the same one.
 *
 *   npx vite build --mode naive
 */
import type { Counts, Dataset } from '../src/data/dataset';
import { loadStore } from '../src/engine/load';
import { readRows } from '../src/engine/query';
import type { RecordRow, RecordsEngine, Sort } from '../src/engine/types';
import { BLOCK_OF_ROWS, NEWEST_FIRST } from '../src/engine/types';

export function createEngine(dataset: Dataset): RecordsEngine {
  let all: RecordRow[] = []; // newest first
  let found: RecordRow[] = [];
  let sorted: RecordRow[] = [];
  let used: Sort = NEWEST_FIRST;
  let id = 0;

  function order(rows: RecordRow[], { field, descending }: Sort): RecordRow[] {
    if (field === 'date' && descending) return rows;
    const sign = descending ? -1 : 1;
    return [...rows].sort((a, b) => {
      if (field === 'date') return a.id - b.id;
      if (a[field] === b[field]) return b.id - a.id;
      if (a[field] === '') return 1;
      if (b[field] === '') return -1;
      return a[field] < b[field] ? -sign : sign;
    });
  }

  return {
    async load(onProgress) {
      const store = await loadStore(dataset.types, dataset.neighbourhoods, onProgress);
      const newestFirst = Uint32Array.from({ length: store.size }, (_, i) => store.size - 1 - i);
      all = readRows(store, newestFirst, 0, store.size);
    },
    async filter(filter, sort) {
      const from = dataset.months[filter.from];
      const to = dataset.months[filter.to];
      const type = filter.type === null ? null : dataset.types[filter.type];
      const place =
        filter.neighbourhood === null ? null : dataset.neighbourhoods[filter.neighbourhood];
      const text = filter.block.trim().toUpperCase();

      const inRange = all.filter((row) => {
        const month = row.date.slice(0, 7);
        return month >= from && month <= to && (!text || row.block.toUpperCase().includes(text));
      });
      const ofType = inRange.filter((row) => type === null || row.type === type);
      const inPlace = inRange.filter((row) => place === null || row.neighbourhood === place);
      found = ofType.filter((row) => place === null || row.neighbourhood === place);

      const tally = (rows: RecordRow[], key: (row: RecordRow) => string) =>
        rows.reduce((map, row) => map.set(key(row), (map.get(key(row)) ?? 0) + 1), new Map<string, number>());
      const inOrder = (names: string[], map: Map<string, number>) =>
        Uint32Array.from(names, (name) => map.get(name) ?? 0);
      const counts: Counts = {
        total: found.length,
        byMonth: inOrder(dataset.months, tally(found, (row) => row.date.slice(0, 7))),
        byType: inOrder(dataset.types, tally(inPlace, (row) => row.type)),
        byNeighbourhood: inOrder([...dataset.neighbourhoods, ''], tally(ofType, (row) => row.neighbourhood)),
        // Only the pop-up reads this, so it is counted when asked for and adds nothing to a filter.
        get byNeighbourhoodAndType() {
          const pairs = tally(inRange, (row) => `${row.neighbourhood}|${row.type}`);
          return inOrder([...dataset.neighbourhoods, ''].flatMap((n) => dataset.types.map((t) => `${n}|${t}`)), pairs);
        },
      };
      used = sort;
      sorted = order(found, sort);
      return { id: ++id, counts, sort, firstRows: sorted.slice(0, BLOCK_OF_ROWS) };
    },
    async rows(_id, sort, start, end) {
      if (sort.field !== used.field || sort.descending !== used.descending) {
        used = sort;
        sorted = order(found, sort);
      }
      return sorted.slice(start, end);
    },
  };
}
