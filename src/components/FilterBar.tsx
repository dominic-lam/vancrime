import { memo, useState } from 'react';
import { everything, type Dataset, type Filter } from '../data/dataset';
import { formatMonth, isFiltered } from '../data/words';

interface Props {
  dataset: Dataset;
  filter: Filter;
  onChange: (part: Partial<Filter>) => void;
}

function MonthOptions({ months }: { months: string[] }) {
  const years = [...new Set(months.map((month) => month.slice(0, 4)))];
  return years.map((year) => (
    <optgroup key={year} label={year}>
      {months.map(
        (month, i) =>
          month.startsWith(year) && (
            <option key={month} value={i}>
              {formatMonth(month)}
            </option>
          ),
      )}
    </optgroup>
  ));
}

export const FilterBar = memo(function FilterBar({ dataset, filter, onChange }: Props) {
  const [open, setOpen] = useState(false); // only matters on a phone, where the bar folds away
  const active = isFiltered(filter, dataset);
  const choice = (value: string) => (value === '' ? null : Number(value));

  return (
    <form className="filters" onSubmit={(e) => e.preventDefault()} aria-label="Filters">
      <button
        type="button"
        className="filters-toggle"
        aria-expanded={open}
        aria-controls="filter-fields"
        onClick={() => setOpen(!open)}
      >
        {open ? 'Hide filters' : active ? 'Change filters' : 'Filter records'}
      </button>
      <div id="filter-fields" className="filter-fields" data-open={open}>
        <label>
          From
          <select
            name="from"
            value={filter.from}
            onChange={(e) => {
              const from = Number(e.target.value);
              onChange({ from, to: Math.max(from, filter.to) });
            }}
          >
            <MonthOptions months={dataset.months} />
          </select>
        </label>
        <label>
          To
          <select
            name="to"
            value={filter.to}
            onChange={(e) => {
              const to = Number(e.target.value);
              onChange({ to, from: Math.min(to, filter.from) });
            }}
          >
            <MonthOptions months={dataset.months} />
          </select>
        </label>
        <label className="wide">
          Crime type
          <select
            name="type"
            value={filter.type ?? ''}
            onChange={(e) => onChange({ type: choice(e.target.value) })}
          >
            <option value="">All crime types</option>
            {dataset.types.map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="wide">
          Neighbourhood
          <select
            name="neighbourhood"
            value={filter.neighbourhood ?? ''}
            onChange={(e) => onChange({ neighbourhood: choice(e.target.value) })}
          >
            <option value="">All neighbourhoods</option>
            {dataset.neighbourhoods.map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="wide">
          Street block
          <input
            type="search"
            name="block"
            value={filter.block}
            placeholder="Granville, or 10XX Main"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => onChange({ block: e.target.value })}
          />
        </label>
        <button
          type="button"
          className="clear"
          disabled={!active}
          onClick={() => onChange(everything(dataset))}
        >
          Clear filters
        </button>
      </div>
    </form>
  );
});
