import { formatCount } from '../data/words';

export interface Ranked {
  index: number;
  name: string;
  count: number;
  colour: string;
}

interface Props {
  rows: Ranked[];
  /** The row that is the current filter, if any. */
  chosen: number | null;
  /** Show each count's share of this total. */
  total?: number;
  onChoose: (index: number | null) => void;
}

/** Bars that are also filters: click one to choose it, click it again to clear it. */
export function RankedList({ rows, chosen, total, onChoose }: Props) {
  const most = Math.max(1, ...rows.map((row) => row.count));
  const share = (n: number) => {
    const percent = (n / total!) * 100;
    return `${percent.toFixed(percent < 10 ? 1 : 0)}%`;
  };
  if (!rows.length) return <p className="covers">No incidents in this selection.</p>;
  return (
    <ul className="ranklist">
      {rows.map(({ index, name, count, colour }) => (
        <li key={index}>
          <button
            type="button"
            aria-pressed={index === chosen}
            onClick={() => onChoose(index === chosen ? null : index)}
          >
            <span className="rname">{name}</span>
            <span className="rval">
              {formatCount(count)}
              {total ? <span className="rpct"> · {share(count)}</span> : null}
            </span>
            <span className="rbar">
              <i style={{ width: `${count ? Math.max(2, (count / most) * 100) : 0}%`, background: colour }} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
