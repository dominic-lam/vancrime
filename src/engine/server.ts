import type { Filter } from '../data/dataset';
import { findMatches, readRows, sortMatches, type Matches } from './query';
import type { RecordStore } from './store';
import { BLOCK_OF_ROWS, type Filtered, type RecordRow, type Sort } from './types';

export type Request =
  | { kind: 'load'; types: string[]; neighbourhoods: string[] }
  | { kind: 'filter'; id: number; filter: Filter; sort: Sort }
  | { kind: 'rows'; request: number; id: number; sort: Sort; start: number; end: number };

export type Response =
  | { kind: 'progress'; loaded: number; total: number }
  | { kind: 'ready' }
  | { kind: 'failed'; message: string }
  | { kind: 'filtered'; result: Filtered }
  | { kind: 'rows'; request: number; rows: RecordRow[] | null };

/** Let messages that are already waiting run before we continue. */
const inbox = new MessageChannel();
const waiting: (() => void)[] = [];
inbox.port1.onmessage = () => waiting.shift()?.();
const checkInbox = () =>
  new Promise<void>((resolve) => {
    waiting.push(resolve);
    inbox.port2.postMessage(null);
  });

/** The worker's side of the conversation, apart from the worker itself so tests can run it. */
export function createServer(store: RecordStore, post: (response: Response) => void) {
  let newest = 0;
  let current: { id: number; matches: Matches; sort: Sort; sorted: Uint32Array } | null = null;

  async function filter(id: number, wanted: Filter, sort: Sort) {
    newest = id;
    const search = findMatches(store, wanted);
    let step = search.next();
    while (!step.done) {
      await checkInbox();
      if (newest !== id) return; // a newer filter arrived: stop here and say nothing
      step = search.next();
    }
    const matches = step.value;
    const sorted = sortMatches(store, matches.records, sort);
    current = { id, matches, sort, sorted };
    const firstRows = readRows(store, sorted, 0, BLOCK_OF_ROWS);
    post({ kind: 'filtered', result: { id, counts: matches.counts, sort, firstRows } });
  }

  function rows(request: number, id: number, sort: Sort, start: number, end: number) {
    if (current?.id !== id) {
      post({ kind: 'rows', request, rows: null });
      return;
    }
    if (current.sort.field !== sort.field || current.sort.descending !== sort.descending) {
      current.sort = sort;
      current.sorted = sortMatches(store, current.matches.records, sort);
    }
    post({ kind: 'rows', request, rows: readRows(store, current.sorted, start, end) });
  }

  return { filter, rows, close: () => inbox.port1.close() };
}
