import type { Counts, Filter } from '../data/dataset';
import { isPlace, NO_TIME, type RecordStore } from './store';
import type { RecordRow, Sort } from './types';

/** Records checked between two looks at the inbox. About a millisecond of work. */
const STEP = 1 << 17;

export interface Matches {
  counts: Counts;
  /** Record numbers that pass the filter, oldest first. */
  records: Uint32Array;
}

/** First record on or after a month. The day column is sorted, so this is a binary search. */
function firstRecordOf(store: RecordStore, month: number): number {
  let low = 0;
  let high = store.size;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (store.monthOfDay[store.day[middle]] < month) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Find and count the matching records in one pass.
 *
 * A generator, so the caller can pause it: it yields every STEP records, and the worker uses
 * that pause to drop the work when a newer filter has arrived.
 */
export function* findMatches(store: RecordStore, filter: Filter): Generator<void, Matches> {
  const { day, type, neighbourhood, block, monthOfDay } = store;
  const start = firstRecordOf(store, filter.from);
  const end = firstRecordOf(store, filter.to + 1);

  // Text is matched once per distinct street block (about 23,000), not once per record.
  const text = filter.block.trim().toUpperCase();
  const blockMatches = text
    ? Uint8Array.from(store.blocksUpper, (b) => (b.includes(text) ? 1 : 0))
    : null;

  const counts: Counts = {
    total: 0,
    byMonth: new Uint32Array(store.monthCount),
    byType: new Uint32Array(store.types.length),
    byNeighbourhood: new Uint32Array(store.neighbourhoods.length + 1),
  };
  const { byMonth, byType, byNeighbourhood } = counts;
  const records = new Uint32Array(end - start);
  const wantedType = filter.type ?? -1;
  const wantedPlace = filter.neighbourhood ?? -1;
  let found = 0;

  for (let from = start; from < end; from += STEP) {
    if (from > start) yield;
    const to = Math.min(from + STEP, end);
    for (let i = from; i < to; i++) {
      if (blockMatches && blockMatches[block[i]] === 0) continue;
      const t = type[i];
      const n = neighbourhood[i];
      const typeMatches = wantedType < 0 || t === wantedType;
      const placeMatches = wantedPlace < 0 || n === wantedPlace;
      if (typeMatches) byNeighbourhood[n]++;
      if (placeMatches) byType[t]++;
      if (typeMatches && placeMatches) {
        byMonth[monthOfDay[day[i]]]++;
        records[found++] = i;
      }
    }
  }
  counts.total = found;
  return { counts, records: records.subarray(0, found) };
}

/**
 * Put matching records in table order.
 *
 * Every column holds a small whole number, so this is a counting sort: count each value, turn
 * the counts into starting positions, place each record. That is two passes whatever the size,
 * where a comparison sort of a million records needs about twenty. Ties stay newest first, and
 * records with no value go last in both directions.
 */
export function sortMatches(store: RecordStore, records: Uint32Array, sort: Sort): Uint32Array {
  if (sort.field === 'date') return sort.descending ? records.toReversed() : records;

  const [column, valueCount, isBlank] = {
    time: [store.minute, NO_TIME + 1, (v: number) => v === NO_TIME] as const,
    type: [store.type, store.types.length, () => false] as const,
    neighbourhood: [
      store.neighbourhood,
      store.neighbourhoods.length + 1,
      (v: number) => v === store.neighbourhoods.length,
    ] as const,
    block: [store.block, store.blocks.length, (v: number) => !isPlace(store.blocks[v])] as const,
  }[sort.field];

  const tally = new Uint32Array(valueCount);
  for (let i = 0; i < records.length; i++) tally[column[records[i]]]++;

  const values = Array.from({ length: valueCount }, (_, v) => v);
  const filled = values.filter((v) => !isBlank(v));
  if (sort.descending) filled.reverse();
  const next = new Uint32Array(valueCount);
  let position = 0;
  for (const v of [...filled, ...values.filter(isBlank)]) {
    next[v] = position;
    position += tally[v];
  }

  const sorted = new Uint32Array(records.length);
  for (let i = records.length - 1; i >= 0; i--) {
    const record = records[i];
    sorted[next[column[record]]++] = record;
  }
  return sorted;
}

/** Turn a slice of sorted record numbers into rows for the table. */
export function readRows(
  store: RecordStore,
  sorted: Uint32Array,
  start: number,
  end: number,
): RecordRow[] {
  return Array.from(sorted.subarray(start, end), (i) => {
    const minute = store.minute[i];
    const block = store.blocks[store.block[i]];
    return {
      id: i,
      date: store.dates[store.day[i]],
      time:
        minute === NO_TIME
          ? ''
          : `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`,
      type: store.types[store.type[i]],
      neighbourhood: store.neighbourhoods[store.neighbourhood[i]] ?? '',
      block: isPlace(block) ? block : '',
    };
  });
}
