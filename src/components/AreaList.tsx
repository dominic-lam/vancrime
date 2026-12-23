import { memo } from 'react';
import type { Dataset, Filter } from '../data/dataset';
import { describe } from '../data/words';
import type { View } from '../useRecords';
import { RankedList } from './RankedList';
import { shadeOf, shadeStarts } from './shades';

const TOP = 8;

interface Props {
  dataset: Dataset;
  view: View;
  onChange: (part: Partial<Filter>) => void;
}

export const AreaList = memo(function AreaList({ dataset, view, onChange }: Props) {
  const { filter, counts } = view;
  const perArea = dataset.neighbourhoods.map((_, i) => counts?.byNeighbourhood[i] ?? 0);
  const starts = shadeStarts(perArea);
  const ranked = dataset.neighbourhoods
    .map((name, index) => ({ index, name, count: perArea[index], colour: shadeOf(perArea[index], starts) }))
    .sort((a, b) => b.count - a.count);
  const rows = ranked.filter(
    ({ index, count }, place) => (place < TOP && count > 0) || index === filter.neighbourhood,
  );

  return (
    <section className="panel" aria-labelledby="areas-title">
      <h2 id="areas-title">
        Top neighbourhoods <span className="hint">click to filter</span>
      </h2>
      <p className="covers">{describe(filter, dataset, 'neighbourhood')}</p>
      <RankedList
        rows={rows}
        chosen={filter.neighbourhood}
        onChoose={(neighbourhood) => onChange({ neighbourhood })}
      />
    </section>
  );
});
