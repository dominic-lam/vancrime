/**
 * Every record, one typed array per field, all in the same order: oldest first.
 * Record n is the n-th value of each array, so nothing here allocates per record.
 */

export interface Manifest {
  generated_utc: string;
  rows: number;
  /** Day 0 of the `day` column, always the first of a month. */
  first_day: string;
  no_time: number;
  no_neighbourhood: number;
  bytes: Record<ColumnFile, number>;
  counts: {
    year: Record<string, number>;
    type: Record<string, number>;
    neighbourhood: Record<string, number>;
  };
}

export type ColumnFile = 'day' | 'minute' | 'type' | 'neighbourhood' | 'block' | 'blocks';

export interface RecordStore {
  size: number;
  types: string[];
  neighbourhoods: string[];
  blocks: string[];
  /** The same blocks in upper case, for matching. */
  blocksUpper: string[];
  day: Uint16Array;
  /** Minutes after midnight, or NO_TIME. */
  minute: Uint16Array;
  type: Uint8Array;
  /** Index into `neighbourhoods`, or its length when none is given. */
  neighbourhood: Uint8Array;
  block: Uint16Array;
  /** "YYYY-MM-DD" and month index of each day number. */
  dates: string[];
  monthOfDay: Uint16Array;
  monthCount: number;
}

export const NO_TIME = 24 * 60;

/** What the police write in the street field when they withhold or don't know the place. */
const NOT_A_PLACE = new Set(['', 'OFFSET TO PROTECT PRIVACY', 'X NK_LOC ST']);
export const isPlace = (block: string) => !NOT_A_PLACE.has(block);

export function buildStore(
  manifest: Manifest,
  types: string[],
  neighbourhoods: string[],
  files: Record<ColumnFile, ArrayBuffer>,
): RecordStore {
  const size = manifest.rows;
  const day = new Uint16Array(files.day);
  const minute = new Uint16Array(files.minute);
  const type = new Uint8Array(files.type);
  const neighbourhood = new Uint8Array(files.neighbourhood);
  const block = new Uint16Array(files.block);
  for (const [name, column] of Object.entries({ day, minute, type, neighbourhood, block })) {
    if (column.length !== size) {
      throw new Error(`The ${name} file has ${column.length} records, expected ${size}.`);
    }
  }

  // The files mark "none" with the largest number the type holds. Move it to one past the
  // last real value, so counts and sorts can use it as an ordinary slot.
  for (let i = 0; i < size; i++) {
    if (minute[i] === manifest.no_time) minute[i] = NO_TIME;
    if (neighbourhood[i] === manifest.no_neighbourhood) neighbourhood[i] = neighbourhoods.length;
  }

  const start = Date.parse(`${manifest.first_day}T00:00:00Z`);
  const firstYear = Number(manifest.first_day.slice(0, 4));
  const firstMonth = Number(manifest.first_day.slice(5, 7));
  const dayCount = size ? day[size - 1] + 1 : 0;
  const dates: string[] = [];
  const monthOfDay = new Uint16Array(dayCount);
  for (let d = 0; d < dayCount; d++) {
    const date = new Date(start + d * 86_400_000).toISOString().slice(0, 10);
    dates.push(date);
    monthOfDay[d] =
      (Number(date.slice(0, 4)) - firstYear) * 12 + Number(date.slice(5, 7)) - firstMonth;
  }

  const blocks = new TextDecoder().decode(files.blocks).split('\n');
  return {
    size, types, neighbourhoods, blocks,
    blocksUpper: blocks.map((b) => b.toUpperCase()),
    day, minute, type, neighbourhood, block,
    dates, monthOfDay,
    monthCount: dayCount ? monthOfDay[dayCount - 1] + 1 : 0,
  };
}
