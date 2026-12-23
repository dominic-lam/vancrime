import type { Counts, Filter } from '../data/dataset';

export type SortField = 'date' | 'time' | 'type' | 'neighbourhood' | 'block';

export interface Sort {
  field: SortField;
  descending: boolean;
}

export const NEWEST_FIRST: Sort = { field: 'date', descending: true };

/** One line of the table. An empty string means the police gave no value. */
export interface RecordRow {
  /** Position in the date-ordered files. */
  id: number;
  date: string;
  time: string;
  type: string;
  neighbourhood: string;
  block: string;
}

export interface Filtered {
  /** Names this result set when asking for more of its rows. */
  id: number;
  counts: Counts;
  sort: Sort;
  /** The first rows in that order, so the table can draw without asking again. */
  firstRows: RecordRow[];
}

export interface RecordsEngine {
  load(onProgress: (loadedBytes: number, totalBytes: number) => void): Promise<void>;
  /** Resolves to null when a newer filter replaced this one. */
  filter(filter: Filter, sort: Sort): Promise<Filtered | null>;
  /** Rows [start, end) of a result set, or null when that result set has been replaced. */
  rows(id: number, sort: Sort, start: number, end: number): Promise<RecordRow[] | null>;
}

export const BLOCK_OF_ROWS = 100;
