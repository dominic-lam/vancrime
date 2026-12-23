import { memo, useEffect, useRef, useState } from 'react';
import type { Dataset } from '../data/dataset';
import { describe, formatCount, formatDate, formatMonth, plural } from '../data/words';
import type { View } from '../useRecords';

const HEIGHT = 190;
const EDGE = { top: 12, right: 12, bottom: 24, left: 46 };

/** A round step that gives three to five gridlines. */
function tickStep(max: number): number {
  const rough = max / 4;
  const size = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  return [1, 2, 5, 10].map((m) => m * size).find((step) => step >= rough) ?? size;
}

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
  const values = counts ? [...counts.byMonth.subarray(filter.from, filter.to + 1)] : [];
  const max = Math.max(1, ...values);
  const step = tickStep(max);
  const top = Math.ceil(max / step) * step;
  const slot = (width - EDGE.left - EDGE.right) / months.length;
  const floor = HEIGHT - EDGE.bottom;
  const x = (i: number) => EDGE.left + slot * (i + 0.5);
  const y = (n: number) => floor - (n / top) * (floor - EDGE.top);

  // The newest month is not over, so it is drawn as a loose dot and not as a fall in the line.
  const partial = filter.to === dataset.months.length - 1 && !isMonthEnd(dataset.lastDate);
  const whole = partial ? values.slice(0, -1) : values;
  const line = whole.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(n).toFixed(1)}`).join('');
  const area = whole.length > 1 ? `${line}L${x(whole.length - 1)},${floor}L${x(0)},${floor}Z` : '';

  // Years that came from their own police file, not from the all-years file.
  const separate = dataset.sources.slice(1).flatMap((source) =>
    source.years.flatMap((year) => {
      const inYear = months.flatMap((m, i) => (m.startsWith(`${year}`) ? [i] : []));
      return inYear.length ? [{ year, source, from: inYear[0], to: inYear.at(-1)! }] : [];
    }),
  );

  const labelEvery = Math.max(1, Math.ceil(44 / slot));
  const yearly = months.length > 18;
  const ticks = months.flatMap((m, i) => {
    if (!yearly) return i % labelEvery === 0 ? [{ i, text: formatMonth(m) }] : [];
    const every = Math.ceil(44 / (slot * 12));
    return m.endsWith('-01') && Number(m.slice(0, 4)) % every === 0 ? [{ i, text: m.slice(0, 4) }] : [];
  });

  const read = hovered !== null && hovered < months.length ? hovered : null;
  const isPartial = (i: number) => partial && i === months.length - 1;
  const move = (i: number) => setHovered(Math.min(months.length - 1, Math.max(0, i)));

  return (
    <section className="panel trend-panel" aria-labelledby="trend-title" data-answer={view.table?.id ?? 0}>
      <h2 id="trend-title">Records per month</h2>
      <p className="covers">
        {describe(filter, dataset)}.
        {separate.map(({ year, source }) => (
          <span key={year}>
            {' '}
            *{year} comes from a separate police file, last updated {formatDate(source.last_modified)}.
          </span>
        ))}
      </p>
      <div
        ref={box}
        className="trend"
        tabIndex={0}
        role="slider"
        aria-label="Records per month. Use the arrow keys to read each month."
        aria-valuemin={0}
        aria-valuemax={months.length - 1}
        aria-valuenow={read ?? months.length - 1}
        aria-valuetext={
          counts ? `${formatMonth(months[read ?? months.length - 1])}: ${plural(values[read ?? months.length - 1], 'record')}` : 'Loading'
        }
        onPointerMove={(e) => {
          const left = e.currentTarget.getBoundingClientRect().left;
          move(Math.floor((e.clientX - left - EDGE.left) / slot));
        }}
        onPointerLeave={() => setHovered(null)}
        onBlur={() => setHovered(null)}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1, PageUp: -12, PageDown: 12 }[e.key];
          if (!by) return;
          e.preventDefault();
          move((read ?? months.length - 1) + by);
        }}
      >
        {width > 0 && counts && (
          <svg width={width} height={HEIGHT} aria-hidden="true">
            {separate.map(({ year, from, to }) => (
              <g key={year}>
                <rect className="separate" x={x(from) - slot / 2} width={slot * (to - from + 1)} y={EDGE.top} height={floor - EDGE.top} />
                {slot * (to - from + 1) > 26 && (
                  <text className="tick" x={(x(from) + x(to)) / 2} y={EDGE.top + 12} textAnchor="middle">
                    {year}*
                  </text>
                )}
              </g>
            ))}
            {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((n) => (
              <g key={n}>
                <line className={n ? 'gridline' : 'base'} x1={EDGE.left} x2={width - EDGE.right} y1={y(n)} y2={y(n)} />
                <text className="tick" x={EDGE.left - 8} y={y(n) + 4} textAnchor="end">
                  {formatCount(n)}
                </text>
              </g>
            ))}
            {ticks.map(({ i, text }) => (
              <text key={i} className="tick" x={yearly ? x(i) - slot / 2 : x(i)} y={HEIGHT - 6} textAnchor={yearly ? 'start' : 'middle'}>
                {text}
              </text>
            ))}
            <path className="area" d={area} />
            <path className="line" d={line} />
            {whole.length <= 36 && whole.map((n, i) => <circle key={i} className="dot" cx={x(i)} cy={y(n)} r={4} />)}
            {partial && <circle className="dot unfinished" cx={x(values.length - 1)} cy={y(values.at(-1)!)} r={4} />}
            {read !== null && (
              <>
                <line className="cross" x1={x(read)} x2={x(read)} y1={EDGE.top} y2={floor} />
                <circle className="dot" cx={x(read)} cy={y(values[read])} r={4.5} />
              </>
            )}
          </svg>
        )}
        {counts?.total === 0 && <p className="nothing">No records match these filters.</p>}
        {!counts && <p className="nothing">A street search needs the records, which are still loading.</p>}
        {read !== null && counts && (
          <p className="tip" style={{ left: Math.min(Math.max(x(read), 80), width - 80) }}>
            <strong>{formatCount(values[read])}</strong> {formatMonth(months[read])}
            {isPartial(read) && `, up to ${formatDate(dataset.lastDate)}`}
          </p>
        )}
      </div>
    </section>
  );
});

function isMonthEnd(date: string): boolean {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.getUTCDate() === 1;
}
