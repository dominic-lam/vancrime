import type { Feature, FeatureCollection, Geometry } from 'geojson';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import areasUrl from '../../data/local-areas.geojson?url';
import type { Dataset, Filter } from '../data/dataset';
import { describe, formatCount } from '../data/words';
import type { View } from '../useRecords';

/** City boundary name -> police name, where the two files disagree. */
const NAME_FIX: Record<string, string> = {
  'Arbutus-Ridge': 'Arbutus Ridge',
  Downtown: 'Central Business District',
  'Dunbar Southlands': 'Dunbar-Southlands',
  'Grandview Woodland': 'Grandview-Woodland',
  'Hastings Sunrise': 'Hastings-Sunrise',
};

const SHADES = ['#cce3fd', '#84b9f3', '#338ced', '#1b64be', '#0e3d7e'];
const EMPTY = '#e9edf1';

interface Area {
  index: number;
  name: string;
  layer: L.Path;
}

interface Props {
  dataset: Dataset;
  view: View;
  onChange: (part: Partial<Filter>) => void;
}

/** Lowest count of each shade, splitting the areas that have records into five even groups. */
function shadeStarts(counts: number[]): number[] {
  const sorted = counts.filter((n) => n > 0).sort((a, b) => a - b);
  const starts = SHADES.map((_, i) => sorted[Math.floor((i / SHADES.length) * sorted.length)]);
  return sorted.length ? [...new Set(starts)] : [];
}

const shadeOf = (n: number, starts: number[]) => {
  const step = starts.findLastIndex((start) => n >= start);
  // With fewer than five groups, spread them over the whole ramp.
  const spread = starts.length > 1 ? (SHADES.length - 1) / (starts.length - 1) : 0;
  return n > 0 && step >= 0 ? SHADES[Math.round(step * spread)] : EMPTY;
};

export const NeighbourhoodMap = memo(function NeighbourhoodMap({ dataset, view, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [areas, setAreas] = useState<Area[]>([]);
  const [problem, setProblem] = useState('');
  const { filter, counts } = view;
  const chosen = useRef(filter.neighbourhood);
  chosen.current = filter.neighbourhood;

  useEffect(() => {
    if (!box.current) return;
    const touch = matchMedia('(pointer: coarse)').matches;
    const map = L.map(box.current, {
      zoomSnap: 0.1,
      zoomDelta: 0.5,
      scrollWheelZoom: false, // the wheel and one finger belong to the page
      dragging: !touch,
      attributionControl: true,
    });
    map.attributionControl.setPrefix(false);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    let live = true;

    fetch(areasUrl)
      .then((r) => (r.ok ? (r.json() as Promise<FeatureCollection<Geometry, { name: string }>>) : Promise.reject(new Error(`${r.status}`))))
      .then((shapes) => {
        if (!live) return;
        const found: Area[] = [];
        const group = L.geoJSON(shapes, {
          onEachFeature(feature: Feature<Geometry, { name: string }>, layer) {
            const label = feature.properties.name.trim();
            const name = NAME_FIX[label] ?? label;
            const index = dataset.neighbourhoods.indexOf(name);
            if (index < 0) {
              setProblem(`“${label}” is on the map but not in the police records.`);
              return;
            }
            found.push({ index, name, layer: layer as L.Path });
            layer.on('click', () =>
              onChange({ neighbourhood: chosen.current === index ? null : index }),
            );
          },
        }).addTo(map);
        const fit = () => {
          map.invalidateSize({ animate: false });
          map.fitBounds(group.getBounds(), { padding: [6, 6], animate: false });
        };
        fit();
        resize = new ResizeObserver(fit);
        resize.observe(map.getContainer());
        setAreas(found);
      })
      .catch(() => live && setProblem('The neighbourhood shapes did not load. The Neighbourhood filter still works.'));

    let resize: ResizeObserver | undefined;
    return () => {
      live = false;
      resize?.disconnect();
      map.remove();
      setAreas([]);
    };
  }, [dataset, onChange]);

  const perArea = useMemo(() => areas.map((a) => counts?.byNeighbourhood[a.index] ?? 0), [areas, counts]);
  const starts = useMemo(() => shadeStarts(perArea), [perArea]);

  useEffect(() => {
    areas.forEach(({ index, name, layer }, i) => {
      const on = filter.neighbourhood === index;
      layer.setStyle({
        fillColor: shadeOf(perArea[i], starts),
        fillOpacity: 0.88,
        color: on ? '#16202b' : '#ffffff',
        weight: on ? 3 : 1.25,
      });
      if (on) layer.bringToFront();
      layer.unbindTooltip();
      const text = document.createElement('span');
      text.append(
        Object.assign(document.createElement('strong'), { textContent: formatCount(perArea[i]) }),
        ` ${name}`,
      );
      layer.bindTooltip(text, { sticky: true, direction: 'top' });
    });
  }, [areas, perArea, starts, filter.neighbourhood]);

  // Counted, but nowhere to draw them: the city's boundary file has no shape for these.
  const drawn = new Set(areas.map((a) => a.index));
  const unmapped = [...dataset.neighbourhoods, 'no neighbourhood given']
    .map((name, i) => ({ name, index: i, n: counts?.byNeighbourhood[i] ?? 0 }))
    .filter(({ index, n }) => areas.length > 0 && !drawn.has(index) && n > 0);

  return (
    <section className="panel map-panel" aria-labelledby="map-title" data-answer={view.table?.id ?? 0}>
      <h2 id="map-title">Records by neighbourhood</h2>
      <p className="covers">{describe(filter, dataset, 'neighbourhood')}.</p>
      <div ref={box} className="map" role="img" aria-label="Map of Vancouver neighbourhoods shaded by number of records. Use the Neighbourhood filter to choose one by keyboard." />
      <ul className="legend" aria-label="Lowest count of each shade">
        <li>Shades start at</li>
        {perArea.includes(0) && (
          <li>
            <i style={{ background: EMPTY }} />0
          </li>
        )}
        {starts.map((start) => (
          <li key={start}>
            <i style={{ background: shadeOf(start, starts) }} />
            {formatCount(start)}
          </li>
        ))}
      </ul>
      {unmapped.length > 0 && (
        <p className="covers">
          Not on the map: {unmapped.map(({ name, n }) => `${name} ${formatCount(n)}`).join(', ')}.
        </p>
      )}
      {problem && <p className="problem">{problem}</p>}
      <table className="visually-hidden">
        <caption>Records by neighbourhood</caption>
        <tbody>
          {dataset.neighbourhoods.map((name, i) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{formatCount(counts?.byNeighbourhood[i] ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
});
