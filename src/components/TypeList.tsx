import { memo, useMemo } from 'react';
import type { CubeFile, Dataset, Filter } from '../data/dataset';
import { everything } from '../data/dataset';
import { countFromCube } from '../data/cube';
import { describe, formatCount } from '../data/words';
import type { View } from '../useRecords';

interface Props {
  cube: CubeFile;
  dataset: Dataset;
  view: View;
  onChange: (part: Partial<Filter>) => void;
}

export const TypeList = memo(function TypeList({ cube, dataset, view, onChange }: Props) {
  const { filter, counts } = view;
  // One fixed order, by all-time count, so rows never jump about under the pointer.
  const order = useMemo(() => {
    const all = countFromCube(cube, dataset, everything(dataset));
    return dataset.types.map((_, i) => i).sort((a, b) => all!.byType[b] - all!.byType[a]);
  }, [cube, dataset]);
  const most = Math.max(1, ...(counts?.byType ?? []));

  return (
    <section className="panel" aria-labelledby="types-title">
      <h2 id="types-title">Records by crime type</h2>
      <p className="covers">{describe(filter, dataset, 'type')}.</p>
      <ul className="types">
        {order.map((i) => {
          const n = counts?.byType[i] ?? 0;
          const on = filter.type === i;
          return (
            <li key={i}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ type: on ? null : i })}
              >
                <span className="bar" style={{ transform: `scaleX(${n / most})` }} />
                <span className="type-name">{dataset.types[i]}</span>
                <span className="type-count">{counts ? formatCount(n) : '–'}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
});
