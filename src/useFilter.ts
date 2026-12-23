import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dataset, Filter } from './data/dataset';
import { readFilter, writeFilter } from './data/url';

/**
 * The filter, kept in the address bar. A choice adds a history entry, so Back undoes it.
 * Typing only replaces the current entry, a moment after the last key: browsers limit how
 * often a page may do that.
 */
export function useFilter(dataset: Dataset) {
  const [filter, setFilter] = useState(() => readFilter(location.search, dataset));
  const latest = useRef(filter);
  const timer = useRef(0);

  useEffect(() => {
    const onBack = () => {
      latest.current = readFilter(location.search, dataset);
      setFilter(latest.current);
    };
    addEventListener('popstate', onBack);
    return () => removeEventListener('popstate', onBack);
  }, [dataset]);

  const change = useCallback(
    (part: Partial<Filter>) => {
      const next = { ...latest.current, ...part };
      latest.current = next;
      setFilter(next);
      const write = (how: 'pushState' | 'replaceState') => {
        const url = location.pathname + writeFilter(next, dataset);
        if (url !== location.pathname + location.search) history[how](null, '', url);
      };
      clearTimeout(timer.current);
      const typing = Object.keys(part).length === 1 && part.block !== undefined;
      if (typing) timer.current = window.setTimeout(write, 300, 'replaceState');
      else write('pushState');
    },
    [dataset],
  );

  return [filter, change] as const;
}
