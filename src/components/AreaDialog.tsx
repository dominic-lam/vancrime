import { useEffect, useRef } from 'react';
import type { Dataset, Filter } from '../data/dataset';
import { formatCount } from '../data/words';
import type { View } from '../useRecords';
import { RankedList } from './RankedList';
import { shadeOfShare } from './shades';

interface Props {
  /** Index of the neighbourhood that was clicked on the map. */
  area: number;
  dataset: Dataset;
  view: View;
  onChange: (part: Partial<Filter>) => void;
  onClose: () => void;
}

/** One area's full mix of crime types, for the months and street text in use. */
export function AreaDialog({ area, dataset, view, onChange, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const close = () => dialog.current?.close();

  const { filter, counts } = view;
  const width = dataset.types.length;
  const perType = counts?.byNeighbourhoodAndType.subarray(area * width, (area + 1) * width);
  const total = perType?.reduce((a, b) => a + b, 0) ?? 0;
  const most = Math.max(1, ...(perType ?? []));
  const rows = dataset.types
    .map((name, index) => ({ index, name, count: perType?.[index] ?? 0 }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count)
    .map((row) => ({ ...row, colour: shadeOfShare(row.count / most) }));

  const months = filter.to - filter.from + 1;
  const street = filter.block.trim();
  const isFilter = filter.neighbourhood === area;

  return (
    <dialog
      ref={dialog}
      className="modal area-modal"
      aria-labelledby="area-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()} // a click outside the card
    >
      <div className="card">
        <button type="button" className="close" aria-label="Close" onClick={close}>
          ×
        </button>
        <h2 id="area-title">{dataset.neighbourhoods[area]}</h2>
        <p className="covers">
          {dataset.months[filter.from]} → {dataset.months[filter.to]} · {months} month{months > 1 ? 's' : ''} · all
          crime types{street && ` · street has “${street}”`}
        </p>
        <p className="big">
          {perType ? formatCount(total) : '…'} <span>{total === 1 ? 'incident' : 'incidents'}</span>
        </p>
        <h3>Breakdown by crime type</h3>
        <RankedList rows={rows} chosen={null} total={total} />
        <div className="foot">
          <button
            type="button"
            className="accent"
            onClick={() => {
              onChange({ neighbourhood: isFilter ? null : area });
              close();
            }}
          >
            {isFilter ? 'Show all areas again' : 'Filter dashboard to this area'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
