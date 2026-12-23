import { memo, useState } from 'react';
import type { Dataset, Filter } from '../data/dataset';
import { describe } from '../data/words';
import type { View } from '../useRecords';
import { RankedList } from './RankedList';
import { shadeOfShare } from './shades';

const TOP = 3;

interface Props {
  dataset: Dataset;
  view: View;
  onChange: (part: Partial<Filter>) => void;
}

export const TypeList = memo(function TypeList({ dataset, view, onChange }: Props) {
  const [all, setAll] = useState(false);
  const { filter, counts } = view;
  const perType = dataset.types.map((_, i) => counts?.byType[i] ?? 0);
  const total = perType.reduce((a, b) => a + b, 0);
  const most = Math.max(1, ...perType);
  const ranked = dataset.types
    .map((name, index) => ({ index, name, count: perType[index], colour: shadeOfShare(perType[index] / most) }))
    .filter(({ index, count }) => count > 0 || index === filter.type)
    .sort((a, b) => b.count - a.count);
  const rows = all ? ranked : ranked.filter(({ index }, place) => place < TOP || index === filter.type);

  return (
    <section className="panel" aria-labelledby="types-title">
      <h2 id="types-title">
        Crime-type mix <span className="hint">click to filter</span>
      </h2>
      <p className="covers">{describe(filter, dataset, 'type')}</p>
      <RankedList rows={rows} chosen={filter.type} total={total} onChoose={(type) => onChange({ type })} />
      {ranked.length > TOP && (
        <button type="button" className="more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? `▴ Show top ${TOP}` : `▾ Show all ${ranked.length} types`}
        </button>
      )}
    </section>
  );
});
