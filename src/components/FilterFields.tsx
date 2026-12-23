import { memo } from 'react';
import type { Dataset, Filter } from '../data/dataset';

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
              {month}
            </option>
          ),
      )}
    </optgroup>
  ));
}

export const FilterFields = memo(function FilterFields({ dataset, filter, onChange }: Props) {
  const choice = (value: string) => (value === '' ? null : Number(value));
  return (
    <form className="fields" onSubmit={(e) => e.preventDefault()} aria-label="Filters">
      <label>
        <span>Start year-month</span>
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
        <span>End year-month</span>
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
      <label>
        <span>Neighbourhood</span>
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
      <label>
        <span>Crime type</span>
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
      <label>
        <span>Street block</span>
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
    </form>
  );
});
