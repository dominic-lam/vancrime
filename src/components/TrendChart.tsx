import { memo, useEffect, useRef, useState } from 'react';
import type { Dataset } from '../data/dataset';
import { formatCount, plural } from '../data/words';
import type { View } from '../useRecords';

const HEIGHT = 88;
const EDGE = { top: 16, side: 4, bottom: 3 };

export const TrendChart = memo(function TrendChart({ dataset, view }: { dataset: Dataset; view: View }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const { filter, counts } = view;

  useEffect(() => {
    if (!box.current) return;
    const resize = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    resize.observe(box.current);
    return () => resize.disconnect();
  }, []);

  const months = dataset.months.slice(filter.from, filter.to + 1);
  const last = months.length - 1;
  const values = counts ? [...counts.byMonth.subarray(filter.from, filter.to + 1)] : [];
  const max = Math.max(1, ...values);
  const slot = (width - 2 * EDGE.side) / months.length;
  const floor = HEIGHT - EDGE.bottom;
  const x = (i: number) => EDGE.side + slot * (i + 0.5);
  const y = (n: number) => floor - (n / max) * (floor - EDGE.top);

  // The newest month is not over, so it is drawn as a loose dot and not as a fall in the line.
  const partial = filter.to === dataset.months.length - 1 && !isMonthEnd(dataset.lastDate);
  const whole = partial ? values.slice(0, -1) : values;
  const line = whole.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(n).toFixed(1)}`).join('');
  const area = whole.length > 1 ? `${line}L${x(whole.length - 1)},${HEIGHT}L${x(0)},${HEIGHT}Z` : '';

  // Years that came from their own police file, not from the all-years file.
  const separate = dataset.sources.slice(1).flatMap((source) =>
    source.years.flatMap((year) => {
      const inYear = months.flatMap((m, i) => (m.startsWith(`${year}`) ? [i] : []));
      return inYear.length ? [{ year, source, from: inYear[0], to: inYear.at(-1)! }] : [];
    }),
  );

  const read = hovered !== null && hovered <= last ? hovered : null;
  const move = (i: number) => setHovered(Math.min(last, Math.max(0, i)));
  const name = (i: number) => (partial && i === last ? dataset.lastDate : months[i]);
  const peak = values.indexOf(max);

  return (
    <section className="panel trend-panel" aria-labelledby="trend-title" data-answer={view.table?.id ?? 0}>
      <h2 id="trend-title">Monthly trend</h2>
      <div
        ref={box}
        className="trend"
        tabIndex={0}
        role="slider"
        aria-label="Incidents per month. Use the arrow keys to read each month."
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={read ?? last}
        aria-valuetext={counts ? `${name(read ?? last)}: ${plural(values[read ?? last], 'incident')}` : 'Loading'}
        onPointerMove={(e) => {
          const left = e.currentTarget.getBoundingClientRect().left;
          move(Math.floor((e.clientX - left - EDGE.side) / slot));
        }}
        onPointerLeave={() => setHovered(null)}
        onBlur={() => setHovered(null)}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1, PageUp: -12, PageDown: 12 }[e.key];
          if (!by) return;
          e.preventDefault();
          move((read ?? last) + by);
        }}
      >
        {width > 0 && counts && counts.total > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden="true">
            {separate.map(({ year, from, to }) => (
              <g key={year}>
                <rect className="separate" x={x(from) - slot / 2} width={slot * (to - from + 1)} y={EDGE.top - 2} height={HEIGHT} />
                <text className="tick" x={Math.min(width - 18, Math.max(18, (x(from) + x(to)) / 2))} y={10} textAnchor="middle">
                  {year}*
                </text>
              </g>
            ))}
            <path className="area" d={area} />
            <path className="line" d={line} />
            {whole.length === 1 && <circle className="dot" cx={x(0)} cy={y(whole[0])} r={3} />}
            {partial && <circle className="dot unfinished" cx={x(last)} cy={y(values[last])} r={2.6} />}
            {read === null ? (
              !(partial && peak === last) && <circle className="dot" cx={x(peak)} cy={y(max)} r={2.6} />
            ) : (
              <>
                <line className="cross" x1={x(read)} x2={x(read)} y1={EDGE.top - 2} y2={HEIGHT} />
                <circle className="dot" cx={x(read)} cy={y(values[read])} r={3.4} />
              </>
            )}
          </svg>
        )}
        {counts?.total === 0 && <p className="nothing">No incidents in range.</p>}
        {!counts && <p className="nothing">A street search needs the records, which are still loading.</p>}
      </div>
      {counts && counts.total > 0 && (
        <p className="trend-read">
          <span>{months[0]}</span>
          <strong>
            {read === null ? `▲ ${name(peak)} · ${formatCount(max)}` : `${name(read)} · ${formatCount(values[read])}`}
          </strong>
          <span>{name(last)}</span>
        </p>
      )}
      {separate.map(({ year, source }) => (
        <p key={year} className="covers">
          *{year} comes from a separate police file, last updated {source.last_modified}.
        </p>
      ))}
    </section>
  );
});

function isMonthEnd(date: string): boolean {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.getUTCDate() === 1;
}
