import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import cubeUrl from '../data/crime_cube.json?url';
import { AboutData } from './components/AboutData';
import { AreaDialog } from './components/AreaDialog';
import { AreaList } from './components/AreaList';
import { FilterFields } from './components/FilterFields';
import { NeighbourhoodMap } from './components/NeighbourhoodMap';
import { Readout } from './components/Readout';
import { TrendChart } from './components/TrendChart';
import { TypeList } from './components/TypeList';
import { datasetFrom, everything, type CubeFile } from './data/dataset';
import { describe, formatCount, isFiltered, plural } from './data/words';
import { useFilter } from './useFilter';
import { useRecords } from './useRecords';

// The table library is the largest script, so the map and trend don't wait for it.
const RecordsTable = lazy(() => import('./components/RecordsTable'));

/** On a phone these three share one place and a row of tabs. On a desktop all of them show. */
const TABS = ['Areas', 'Filters', 'Types'] as const;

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
    <div className="app">
      <Header />
      <p className="start">
        {failed ? 'The data did not load. Check your connection and reload the page.' : 'Loading the counts…'}
      </p>
    </div>
  );
}

function Header({ children }: { children?: ReactNode }) {
  return (
    <header>
      <span className="live" aria-hidden="true" />
      <h1>Vancouver Crime Analysis</h1>
      {children}
    </header>
  );
}

function Explorer({ cube }: { cube: CubeFile }) {
  const dataset = useMemo(() => datasetFrom(cube), [cube]);
  const [filter, onChange] = useFilter(dataset);
  const { view, loading, retry, engine, sort } = useRecords(cube, dataset, filter);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Areas');
  const [opened, setOpened] = useState<number | null>(null);
  const about = useRef<HTMLDialogElement>(null);
  const { table } = view;
  const megabytes = (bytes: number) => (bytes / 1e6).toFixed(1);
  const section = (name: (typeof TABS)[number]) => (tab === name ? 'sect is-active' : 'sect');

  return (
    <div className="app">
      <Header>
        <button type="button" className="info" aria-label="About the data" onClick={() => about.current?.showModal()}>
          i
        </button>
        <p className="stamp">
          generated {cube.meta.generated_utc}
          <br />
          {formatCount(dataset.totalRecords)} incidents · {dataset.months[0]} – {dataset.lastDate}
        </p>
      </Header>

      <div className="wrap">
        <aside>
          <Readout dataset={dataset} view={view} onChange={onChange} />
          <TrendChart dataset={dataset} view={view} />

          <nav className="tabs" aria-label="Sections">
            {TABS.map((name) => (
              <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}>
                {name}
              </button>
            ))}
          </nav>
          <div className={section('Areas')}>
            <AreaList dataset={dataset} view={view} onChange={onChange} />
          </div>
          <div className={section('Filters')}>
            <FilterFields dataset={dataset} filter={filter} onChange={onChange} />
          </div>
          <div className={section('Types')}>
            <TypeList dataset={dataset} view={view} onChange={onChange} />
          </div>

          <button
            type="button"
            className="quiet reset"
            disabled={!isFiltered(filter, dataset)}
            onClick={() => onChange(everything(dataset))}
          >
            ↺ Reset filters
          </button>
          <a className="quiet" href="https://github.com/dominic-lam/vancrime">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z" />
            </svg>
            View on GitHub
          </a>
          <p className="covers credit">
            Source: Vancouver Police open data. Free and non-commercial. Places are approximate, and a
            count doesn’t show how safe an area is.{' '}
            <button type="button" className="more" onClick={() => about.current?.showModal()}>
              About the data
            </button>
          </p>
        </aside>

        <main>
          <NeighbourhoodMap dataset={dataset} view={view} onOpen={setOpened} />
          <section className="table-panel" aria-labelledby="table-title">
            <h2 id="table-title">
              Every record <span className="hint">click a heading to sort</span>
            </h2>
            {table ? (
              <Suspense fallback={<p className="covers">Opening the table…</p>}>
                <RecordsTable engine={engine} table={table} sort={sort} covers={describe(view.filter, dataset)} />
              </Suspense>
            ) : loading.state === 'failed' ? (
              <div className="wait">
                <p>The records did not load ({loading.message}). The map and trend still work.</p>
                <button type="button" className="accent" onClick={retry}>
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
        </main>
      </div>
      {opened !== null && (
        <AreaDialog area={opened} dataset={dataset} view={view} onChange={onChange} onClose={() => setOpened(null)} />
      )}
      <AboutData dataset={dataset} dialog={about} />
    </div>
  );
}
