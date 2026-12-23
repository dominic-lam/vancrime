import { memo } from 'react';
import { everything, type Dataset, type Filter } from '../data/dataset';
import { formatCount } from '../data/words';
import type { View } from '../useRecords';

/** Types whose street and time the police withhold. */
const WITHHELD = new Set(['Offence Against a Person', 'Homicide']);

interface Props {
  dataset: Dataset;
  view: View;
  onChange: (part: Partial<Filter>) => void;
}

/** The total, and under it one chip per filter saying what that total covers. */
export const Readout = memo(function Readout({ dataset, view, onChange }: Props) {
  const { filter, counts } = view;
  const all = everything(dataset);
  const block = filter.block.trim();
  const chips: { label: string; value: string; clear: Partial<Filter> | null }[] = [
    {
      label: 'Range',
      value: `${dataset.months[filter.from]} → ${dataset.months[filter.to]}`,
      clear: filter.from !== all.from || filter.to !== all.to ? { from: all.from, to: all.to } : null,
    },
    {
      label: 'Type',
      value: filter.type === null ? 'all' : dataset.types[filter.type],
      clear: filter.type === null ? null : { type: null },
    },
    {
      label: 'Area',
      value: filter.neighbourhood === null ? 'all' : dataset.neighbourhoods[filter.neighbourhood],
      clear: filter.neighbourhood === null ? null : { neighbourhood: null },
    },
  ];
  if (block) chips.push({ label: 'Street', value: block, clear: { block: '' } });
  const streetHidesTypes = block && (filter.type === null || WITHHELD.has(dataset.types[filter.type]));

  return (
    <section className="readout">
      <p className="result" role="status">
        <strong>{counts ? formatCount(counts.total) : '…'}</strong>
        <span>{counts?.total === 1 ? 'incident' : 'incidents'} in selection</span>
      </p>
      <ul className="chips" aria-label="Filters in use">
        {chips.map(({ label, value, clear }) => (
          <li key={label} className={clear ? 'chip chip-active' : 'chip'}>
            <span className="ck">{label}</span>
            <span className="cv">{value}</span>
            {clear && (
              <button type="button" aria-label={`Clear ${label}`} onClick={() => onChange(clear)}>
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
      {streetHidesTypes && (
        <p className="covers">
          Offences against a person and homicides have no street, so a street search leaves them out.
        </p>
      )}
    </section>
  );
});
