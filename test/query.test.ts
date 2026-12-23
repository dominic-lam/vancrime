import { describe, expect, test } from 'vitest';
import { countFromCube } from '../src/data/cube';
import { everything, type Counts, type Filter } from '../src/data/dataset';
import { findMatches, readRows, sortMatches } from '../src/engine/query';
import { NO_TIME } from '../src/engine/store';
import type { SortField } from '../src/engine/types';
import { cube, dataset, manifest, randomFilter, randomFrom, store } from './records';

function run(filter: Filter) {
  const search = findMatches(store, filter);
  let step = search.next();
  while (!step.done) step = search.next();
  return step.value;
}

/** Every record as a plain object with real names and dates: what the fast path must agree with. */
const plain = Array.from({ length: store.size }, (_, i) => ({
  month: store.dates[store.day[i]].slice(0, 7),
  type: store.types[store.type[i]],
  neighbourhood: store.neighbourhoods[store.neighbourhood[i]] ?? '',
  block: store.blocks[store.block[i]],
}));

/** The same filter written the slow, obvious way: names and dates, one record at a time. */
function plainLoop(filter: Filter) {
  const from = dataset.months[filter.from];
  const to = dataset.months[filter.to];
  const type = filter.type === null ? null : dataset.types[filter.type];
  const place = filter.neighbourhood === null ? null : dataset.neighbourhoods[filter.neighbourhood];
  const text = filter.block.trim().toLowerCase();
  const records: number[] = [];
  const byMonth: Record<string, number> = {};
  const byType: Record<string, number> = {};
  const byNeighbourhood: Record<string, number> = {};
  const byNeighbourhoodAndType: Record<string, number> = {};
  plain.forEach((row, i) => {
    if (row.month < from || row.month > to) return;
    if (text && !row.block.toLowerCase().includes(text)) return;
    const pair = `${row.neighbourhood}|${row.type}`;
    byNeighbourhoodAndType[pair] = (byNeighbourhoodAndType[pair] ?? 0) + 1;
    const typeMatches = type === null || row.type === type;
    const placeMatches = place === null || row.neighbourhood === place;
    if (typeMatches) byNeighbourhood[row.neighbourhood] = (byNeighbourhood[row.neighbourhood] ?? 0) + 1;
    if (placeMatches) byType[row.type] = (byType[row.type] ?? 0) + 1;
    if (typeMatches && placeMatches) {
      byMonth[row.month] = (byMonth[row.month] ?? 0) + 1;
      records.push(i);
    }
  });
  return { records, byMonth, byType, byNeighbourhood, byNeighbourhoodAndType };
}

/** Counts keyed by name, leaving out zeros, to compare with the plain loop. */
function named(counts: Counts) {
  const by = (names: string[], values: Uint32Array) =>
    Object.fromEntries(names.map((name, i) => [name, values[i]]).filter(([, n]) => n !== 0));
  return {
    byMonth: by(dataset.months, counts.byMonth),
    byType: by(dataset.types, counts.byType),
    byNeighbourhood: by([...dataset.neighbourhoods, ''], counts.byNeighbourhood),
    byNeighbourhoodAndType: by(
      [...dataset.neighbourhoods, ''].flatMap((n) => dataset.types.map((t) => `${n}|${t}`)),
      counts.byNeighbourhoodAndType,
    ),
  };
}

describe('filtering', () => {
  const random = randomFrom(20261223);
  const filters = Array.from({ length: 60 }, () => randomFilter(random));

  test('60 random filters match a plain loop over the same records', () => {
    let nonEmpty = 0;
    for (const filter of filters) {
      const fast = run(filter);
      const { records, ...slow } = plainLoop(filter);
      expect(fast.counts.total, JSON.stringify(filter)).toBe(records.length);
      expect(Buffer.compare(Buffer.from(fast.records.slice().buffer), Buffer.from(Uint32Array.from(records).buffer))).toBe(0);
      expect(named(fast.counts)).toEqual(slow);
      if (records.length) nonEmpty++;
    }
    expect(nonEmpty).toBeGreaterThan(30); // or the filters would prove very little
  });

  test('the count file gives the same counts wherever it can answer', () => {
    const answerable = filters.filter((f) => !f.block);
    expect(answerable.length).toBeGreaterThan(20);
    for (const filter of answerable) {
      expect(countFromCube(cube, dataset, filter), JSON.stringify(filter)).toEqual(run(filter).counts);
    }
    expect(countFromCube(cube, dataset, { ...everything(dataset), block: 'main' })).toBeNull();
  });
});

describe('totals the Python step counted from the CSV', () => {
  const all = run(everything(dataset));

  test('every record is here', () => {
    expect(all.counts.total).toBe(manifest.rows);
    expect(dataset.totalRecords).toBe(manifest.rows);
  });
  test('per year', () => {
    const perYear: Record<string, number> = {};
    dataset.months.forEach((month, i) => {
      const year = month.slice(0, 4);
      perYear[year] = (perYear[year] ?? 0) + all.counts.byMonth[i];
    });
    expect(perYear).toEqual(manifest.counts.year);
  });
  test('per type', () => expect(named(all.counts).byType).toEqual(manifest.counts.type));
  test('per neighbourhood', () =>
    expect(named(all.counts).byNeighbourhood).toEqual(manifest.counts.neighbourhood));
});

describe('sorting', () => {
  const fields: SortField[] = ['date', 'time', 'type', 'neighbourhood', 'block'];
  const { records } = run({ ...everything(dataset), from: 200, to: 212 });

  test.each(fields.flatMap((field) => [[field, false], [field, true]] as const))(
    '%s, descending %s: in order, blanks last, ties newest first, nothing lost',
    (field, descending) => {
      const sorted = sortMatches(store, records, { field, descending });
      expect(Uint32Array.from(sorted).sort()).toEqual(records);
      const rows = readRows(store, sorted, 0, sorted.length);
      for (let i = 1; i < rows.length; i++) {
        const [a, b] = [rows[i - 1], rows[i]];
        if (field === 'date') {
          expect(descending ? a.id > b.id : a.id < b.id).toBe(true);
        } else if (a[field] === b[field]) {
          // Records with no street hold several different raw values, grouped by value.
          if (a[field] !== '') expect(a.id).toBeGreaterThan(b.id);
        } else if (b[field] !== '') {
          expect(a[field]).not.toBe('');
          expect(descending ? a[field] > b[field] : a[field] < b[field]).toBe(true);
        }
      }
    },
  );
});

test('offences against a person show no time and no street', () => {
  const type = dataset.types.indexOf('Offence Against a Person');
  const { records } = run({ ...everything(dataset), type });
  expect(records.length).toBe(manifest.counts.type['Offence Against a Person']);
  const withheld = records.every((i) => store.minute[i] === NO_TIME);
  expect(withheld).toBe(true);
  const [row] = readRows(store, records, 0, 1);
  expect([row.time, row.block]).toEqual(['', '']);
});
