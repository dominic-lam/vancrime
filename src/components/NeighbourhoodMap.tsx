import type { Feature, FeatureCollection, Geometry } from 'geojson';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import areasUrl from '../../data/local-areas.geojson?url';
import type { Dataset, Filter } from '../data/dataset';
import { describe, formatCount } from '../data/words';
import type { View } from '../useRecords';
import { NONE, RAMP, shadeOf, shadeStarts } from './shades';

/** City boundary name -> police name, where the two files disagree. */
const NAME_FIX: Record<string, string> = {
  'Arbutus-Ridge': 'Arbutus Ridge',
  Downtown: 'Central Business District',
  'Dunbar Southlands': 'Dunbar-Southlands',
  'Grandview Woodland': 'Grandview-Woodland',
  'Hastings Sunrise': 'Hastings-Sunrise',
};

const EDGE = '#10151c';
const ACCENT = '#46e0c0';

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

/** 56,148 as "56.1k", short enough for the legend. */
const short = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : `${n}`);
const range = (from: number, to: number) => (from === to ? short(from) : `${short(from)} – ${short(to)}`);

export const NeighbourhoodMap = memo(function NeighbourhoodMap({ dataset, view, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const legend = useRef<HTMLDivElement>(null);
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
      dragging: !touch, // on a phone, one finger scrolls the page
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
          // On a phone the legend is a strip along the bottom, so the city sits above it.
          const strip = matchMedia('(max-width: 760px)').matches ? (legend.current?.offsetHeight ?? 0) + 18 : 0;
          map.fitBounds(group.getBounds(), {
            paddingTopLeft: [10, 10],
            paddingBottomRight: [10, 10 + strip],
            animate: false,
          });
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
      const outline = on ? { color: ACCENT, weight: 3 } : { color: EDGE, weight: 1 };
      layer.setStyle({
        ...outline,
        fillColor: shadeOf(perArea[i], starts),
        fillOpacity: filter.neighbourhood === null || on ? 0.82 : 0.18,
      });
      if (on) layer.bringToFront();
      layer.off('mouseover mouseout');
      layer.on('mouseover', () => layer.setStyle({ color: ACCENT, weight: 3 }).bringToFront());
      layer.on('mouseout', () => layer.setStyle(outline));
      layer.unbindTooltip();
      const label = document.createElement('div');
      label.append(
        Object.assign(document.createElement('div'), { className: 'hn', textContent: name }),
        Object.assign(document.createElement('div'), { className: 'hc', textContent: formatCount(perArea[i]) }),
      );
      layer.bindTooltip(label, { className: 'hood', sticky: true });
    });
  }, [areas, perArea, starts, filter.neighbourhood]);

  // Counted, but nowhere to draw them: the city's boundary file has no shape for these.
  const drawn = new Set(areas.map((a) => a.index));
  const unmapped = [...dataset.neighbourhoods, 'no neighbourhood given']
    .map((name, i) => ({ name, index: i, n: counts?.byNeighbourhood[i] ?? 0 }))
    .filter(({ index, n }) => areas.length > 0 && !drawn.has(index) && n > 0);

  return (
    <section className="map-panel" aria-label="Map" data-answer={view.table?.id ?? 0}>
      <div className="map-box">
        <div ref={box} className="map" role="img" aria-label="Map of Vancouver neighbourhoods shaded by number of incidents. Use the Neighbourhood filter to choose one by keyboard." />
        <div ref={legend} className="legend">
          <h2>Crime count</h2>
          <ul>
            <li>
              <i style={{ background: NONE }} />0
            </li>
            {RAMP.map((colour, i) => (
              <li key={colour}>
                <i style={{ background: colour }} />
                {i < RAMP.length - 1 ? range(starts[i], starts[i + 1] - 1) : `${short(starts[i])}+`}
              </li>
            ))}
          </ul>
        </div>
        {problem && <p className="problem">{problem}</p>}
      </div>
      <p className="covers">
        Map: {describe(filter, dataset, 'neighbourhood')}.
        {unmapped.length > 0 &&
          ` Not drawn: ${unmapped.map(({ name, n }) => `${name} ${formatCount(n)}`).join(', ')}.`}
      </p>
      <table className="visually-hidden">
        <caption>Incidents by neighbourhood</caption>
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
