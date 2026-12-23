/** What the page knows before any record arrives: names, dates and sources. */

export interface Source {
  file: string;
  last_modified: string;
  years: number[];
  rows: number;
}

/** data/crime_cube.json, written by scripts/build_data.py. */
export interface CubeFile {
  meta: {
    neighbourhoods: string[];
    types: string[];
    months: string[];
    generated_utc: string;
    last_date: string;
    total_records: number;
    no_neighbourhood: number;
    sources: Source[];
  };
  /** month -> type index -> count per neighbourhood index */
  data: Record<string, Record<string, number[]>>;
  /** month -> type index -> count of records with no neighbourhood */
  no_neighbourhood: Record<string, Record<string, number>>;
}

/** Everything a filter can say. Type and neighbourhood are indexes into the dataset's lists. */
export interface Filter {
  /** First and last month, as indexes into `months`. Both inclusive. */
  from: number;
  to: number;
  type: number | null;
  neighbourhood: number | null;
  /** Matched anywhere in the street block, ignoring case. */
  block: string;
}

/**
 * The numbers the map, the trend and the type list draw.
 *
 * `byMonth` and `total` apply the whole filter. `byType` leaves out the type choice and
 * `byNeighbourhood` leaves out the neighbourhood choice, so the options you did not pick
 * keep their counts and stay comparable.
 */
export interface Counts {
  total: number;
  byMonth: Uint32Array;
  byType: Uint32Array;
  /** One slot per neighbourhood, then one last slot for "none given". */
  byNeighbourhood: Uint32Array;
  /**
   * A row per neighbourhood slot and a column per type. It leaves out both choices, so the
   * pop-up for one area can always show that area's full mix.
   */
  byNeighbourhoodAndType: Uint32Array;
}

/** `byType` and `byNeighbourhood` are the grid added up one way and the other. */
export function addUp(
  grid: Uint32Array,
  typeCount: number,
  filter: Filter,
): Pick<Counts, 'byType' | 'byNeighbourhood' | 'byNeighbourhoodAndType'> {
  const byType = new Uint32Array(typeCount);
  const byNeighbourhood = new Uint32Array(grid.length / typeCount);
  grid.forEach((n, i) => {
    const type = i % typeCount;
    const place = (i - type) / typeCount;
    if (filter.type === null || filter.type === type) byNeighbourhood[place] += n;
    if (filter.neighbourhood === null || filter.neighbourhood === place) byType[type] += n;
  });
  return { byType, byNeighbourhood, byNeighbourhoodAndType: grid };
}

export interface Dataset {
  types: string[];
  neighbourhoods: string[];
  /** Every month from the first record to the last, as "YYYY-MM". */
  months: string[];
  /** Date of the newest record, as "YYYY-MM-DD". */
  lastDate: string;
  totalRecords: number;
  sources: Source[];
}

export function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  let [year, month] = first.split('-').map(Number) as [number, number];
  for (;;) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    months.push(key);
    if (key >= last) return months;
    if (++month > 12) {
      month = 1;
      year++;
    }
  }
}

export function datasetFrom({ meta }: CubeFile): Dataset {
  return {
    types: meta.types,
    neighbourhoods: meta.neighbourhoods,
    months: monthsBetween(meta.months[0], meta.months.at(-1)!),
    lastDate: meta.last_date,
    totalRecords: meta.total_records,
    sources: meta.sources,
  };
}

export function everything(dataset: Dataset): Filter {
  return { from: 0, to: dataset.months.length - 1, type: null, neighbourhood: null, block: '' };
}
