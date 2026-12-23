import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { datasetFrom, type CubeFile, type Dataset, type Filter } from '../src/data/dataset';
import { buildStore, type ColumnFile, type Manifest, type RecordStore } from '../src/engine/store';

const read = (path: string) => {
  try {
    return readFileSync(new URL(`../data/${path}`, import.meta.url));
  } catch {
    throw new Error(`data/${path} is missing. Run "npm run data" first: it builds the files.`);
  }
};

/** The real record files, unzipped here because Node has no page to load them. */
export const cube = JSON.parse(read('crime_cube.json').toString()) as CubeFile;
export const manifest = JSON.parse(read('records/manifest.json').toString()) as Manifest;
export const dataset: Dataset = datasetFrom(cube);

const names: ColumnFile[] = ['day', 'minute', 'type', 'neighbourhood', 'block', 'blocks'];
const files = Object.fromEntries(
  names.map((name) => {
    const raw = gunzipSync(read(`records/${name}.bin`));
    return [name, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)];
  }),
) as Record<ColumnFile, ArrayBuffer>;

export const store: RecordStore = buildStore(
  manifest,
  dataset.types,
  dataset.neighbourhoods,
  files,
);

/** Repeatable random numbers, so a failure can be run again (mulberry32). */
export function randomFrom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function randomFilter(random: () => number): Filter {
  const below = (n: number) => Math.floor(random() * n);
  const months = [below(dataset.months.length), below(dataset.months.length)];
  const whole = random() < 0.3;
  const texts = ['granville', ' W ', '10xx', 'KINGSWAY', 'hastings st', 'zzz', 'offset', '/'];
  return {
    from: whole ? 0 : Math.min(...months),
    to: whole ? dataset.months.length - 1 : Math.max(...months),
    type: random() < 0.5 ? below(dataset.types.length) : null,
    neighbourhood: random() < 0.5 ? below(dataset.neighbourhoods.length) : null,
    block: random() < 0.4 ? texts[below(texts.length)] : '',
  };
}
