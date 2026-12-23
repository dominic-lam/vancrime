import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { countFromCube } from './data/cube';
import type { Counts, CubeFile, Dataset, Filter } from './data/dataset';
import { createEngine } from './engine';
import { NEWEST_FIRST, type Filtered, type Sort } from './engine/types';

export type Loading =
  | { state: 'loading'; loaded: number; total: number }
  | { state: 'ready' }
  | { state: 'failed'; message: string };

/** One answer: the numbers, and the filter they belong to. Labels use this filter, so they
 *  can never describe a newer choice than the numbers beside them. */
export interface View {
  filter: Filter;
  /** Null while a street search waits for the records to load. */
  counts: Counts | null;
  /** Null until the records have loaded. */
  table: Filtered | null;
}

/**
 * Answer the filter: from the count file at first, from every record once they have loaded.
 * The map, the trend and the table are all drawn from one View, so they change together.
 */
export function useRecords(cube: CubeFile, dataset: Dataset, filter: Filter) {
  const engine = useMemo(() => createEngine(dataset), [dataset]);
  const [loading, setLoading] = useState<Loading>({ state: 'loading', loaded: 0, total: 0 });
  const [answer, setAnswer] = useState<View | null>(null);
  const sort = useRef<Sort>(NEWEST_FIRST);

  const load = useCallback(() => {
    let live = true;
    // After a failure the other files keep arriving. Their progress must not hide the failure.
    const finish = (end: Loading) => {
      if (live) setLoading(end);
      live = false;
    };
    setLoading({ state: 'loading', loaded: 0, total: 0 });
    engine
      .load((loaded, total) => live && setLoading({ state: 'loading', loaded, total }))
      .then(
        () => finish({ state: 'ready' }),
        (error: Error) => finish({ state: 'failed', message: error.message }),
      );
    return () => {
      live = false;
    };
  }, [engine]);
  useEffect(load, [load]);

  const ready = loading.state === 'ready';
  useEffect(() => {
    if (!ready) return;
    void engine.filter(filter, sort.current).then((table) => {
      if (table) setAnswer({ filter, counts: table.counts, table });
    });
  }, [engine, filter, ready]);

  const early = useMemo<View>(
    () => ({ filter, counts: countFromCube(cube, dataset, filter), table: null }),
    [cube, dataset, filter],
  );
  return { view: answer ?? early, loading, retry: load, engine, sort };
}
