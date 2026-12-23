import { expect, test } from 'vitest';
import { everything } from '../src/data/dataset';
import { readFilter, writeFilter } from '../src/data/url';
import { dataset, randomFilter, randomFrom } from './records';

test('a filter survives the trip through the address bar', () => {
  const random = randomFrom(7);
  for (let i = 0; i < 200; i++) {
    const filter = randomFilter(random);
    const expected = { ...filter, block: filter.block.trim() };
    expect(readFilter(writeFilter(filter, dataset), dataset)).toEqual(expected);
  }
});

test('no filter means a clean address', () => {
  expect(writeFilter(everything(dataset), dataset)).toBe('');
});

test('unknown values are ignored and a backwards range is turned round', () => {
  expect(readFilter('?type=Jaywalking&neighbourhood=Gotham&from=1999-01', dataset)).toEqual(
    everything(dataset),
  );
  const { from, to } = readFilter('?from=2020-05&to=2010-01', dataset);
  expect([dataset.months[from], dataset.months[to]]).toEqual(['2010-01', '2020-05']);
});
