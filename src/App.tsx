import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import cubeUrl from '../data/crime_cube.json?url';
import { AboutData } from './components/AboutData';
import { FilterBar } from './components/FilterBar';
import { NeighbourhoodMap } from './components/NeighbourhoodMap';
import { TrendChart } from './components/TrendChart';
import { TypeList } from './components/TypeList';
import { datasetFrom, type CubeFile } from './data/dataset';
import { describe, formatDate, formatMonth, plural } from './data/words';
import { useFilter } from './useFilter';
import { useRecords } from './useRecords';

// The table library is the largest script, so the map and trend don't wait for it.
const RecordsTable = lazy(() => import('./components/RecordsTable'));

/** Types whose street and time the police withhold. */
const WITHHELD = new Set(['Offence Against a Person', 'Homicide']);

export function App() {
  const [cube, setCube] = useState<CubeFile | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch(cubeUrl)
      .then((r) => (r.ok ? (r.json() as Promise<CubeFile>) : Promise.reject(new Error(r.statusText))))
      .then(setCube, () => setFailed(true));
  }, []);

  if (cube) return <Explorer cube={cube} />;
  return (
    <main className="start">
      <h1>Vancouver crime records</h1>
      <p>{failed ? 'The data did not load. Check your connection and reload the page.' : 'Loading the counts…'}</p>
    </main>
  );
}

function Explorer({ cube }: { cube: CubeFile }) {
  const dataset = useMemo(() => datasetFrom(cube), [cube]);
  const [filter, onChange] = useFilter(dataset);
  const { view, loading, retry, engine, sort } = useRecords(cube, dataset, filter);
  const { counts, table } = view;
  const megabytes = (bytes: number) => (bytes / 1e6).toFixed(1);

  return (
    <>
      <main className="page">
        <header>
          <h1>Vancouver crime records</h1>
          <p>
            Every record in the Vancouver Police open data, {formatMonth(dataset.months[0])} to{' '}
            {formatDate(dataset.lastDate)}.{' '}
            <a href="#about">About the data</a>{' '}
            <a href="https://github.com/dominic-lam/vancrime">Code</a>
          </p>
        </header>

        <FilterBar dataset={dataset} filter={filter} onChange={onChange} />

        <p className="result" role="status">
          <strong>{counts ? plural(counts.total, 'record') : 'Counting…'}</strong>{' '}
          <span>
            {describe(view.filter, dataset)}.
            {view.filter.block.trim() &&
              (view.filter.type === null || WITHHELD.has(dataset.types[view.filter.type])) &&
              ' Offences against a person and homicides have no street, so a street search leaves them out.'}
          </span>
        </p>

        <div className="left">
          <NeighbourhoodMap dataset={dataset} view={view} onChange={onChange} />
          <TypeList cube={cube} dataset={dataset} view={view} onChange={onChange} />
        </div>
        <div className="right">
          <TrendChart dataset={dataset} view={view} />
          <section className="panel table-panel" aria-labelledby="table-title">
            <h2 id="table-title">Every record</h2>
            {table ? (
              <Suspense fallback={<p className="covers">Opening the table…</p>}>
                <RecordsTable engine={engine} table={table} sort={sort} />
              </Suspense>
            ) : loading.state === 'failed' ? (
              <div className="wait">
                <p>The records did not load ({loading.message}). The map and trend still work.</p>
                <button type="button" onClick={retry}>
                  Load the records again
                </button>
              </div>
            ) : (
              <div className="wait">
                <p>
                  Loading {plural(dataset.totalRecords, 'record')}
                  {loading.state === 'loading' && loading.total > 0 &&
                    `: ${megabytes(loading.loaded)} of ${megabytes(loading.total)} MB`}
                  . The map and trend already work.
                </p>
                <progress
                  value={loading.state === 'loading' && loading.total ? loading.loaded / loading.total : 0}
                />
              </div>
            )}
          </section>
        </div>
      </main>
      <AboutData dataset={dataset} />
    </>
  );
}
