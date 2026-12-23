import { expect, test } from 'vitest';
import { rowsOnScreen } from '../src/components/rowsOnScreen';

const at = (total: number, top: number, drawnHeight: number) =>
  rowsOnScreen(total, 32, { top, bottom: top + 548 }, drawnHeight);

test('a short table is numbered straight from its pixels', () => {
  expect(at(1000, 0, 32_000)).toEqual({ first: 1, last: 18 });
  expect(at(1000, 32_000 - 548, 32_000)).toEqual({ first: 983, last: 1000 });
  expect(at(5, 0, 160)).toEqual({ first: 1, last: 5 });
});

test('a table squeezed into 16 million pixels still names the right rows', () => {
  expect(at(969_563, 0, 16_000_000)).toEqual({ first: 1, last: 18 });
  // Read from the page in Chrome: here the whole rows on screen are 387,820 to 387,835,
  // with part of one more above and below.
  expect(at(969_563, 6_399_781, 16_000_000)).toEqual({ first: 387_819, last: 387_836 });
  expect(at(969_563, 16_000_000 - 548, 16_000_000).last).toBe(969_563);
});
