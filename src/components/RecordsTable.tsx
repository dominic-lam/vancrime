import {
  CellStyleModule,
  enableDevValidations,
  InfiniteRowModelModule,
  ScrollApiModule,
  themeQuartz,
  type ColDef,
  type GridApi,
  type IDatasource,
  type SortModelItem,
} from 'ag-grid-community';
import { AgGridProvider, AgGridReact } from 'ag-grid-react';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { formatCount } from '../data/words';
import {
  BLOCK_OF_ROWS,
  NEWEST_FIRST,
  type Filtered,
  type RecordRow,
  type RecordsEngine,
  type Sort,
  type SortField,
} from '../engine/types';
import { rowsOnScreen } from './rowsOnScreen';

const MODULES = [InfiniteRowModelModule, ScrollApiModule, CellStyleModule];
if (import.meta.env.DEV) enableDevValidations(); // says so when a feature needs another module
const ROW_HEIGHT = 32;

const theme = themeQuartz.withParams({
  fontFamily: 'inherit',
  fontSize: 13,
  rowHeight: ROW_HEIGHT,
  headerHeight: 36,
  browserColorScheme: 'dark',
  foregroundColor: '#e7edf3',
  backgroundColor: '#10151c',
  headerBackgroundColor: '#0a0e13',
  headerTextColor: '#8d9bab',
  headerFontWeight: 700,
  borderColor: '#1d2530',
  rowHoverColor: '#1a232e',
  wrapperBorder: false,
  wrapperBorderRadius: 0,
  cellHorizontalPadding: 12,
  accentColor: '#46e0c0',
});

const narrow = matchMedia('(max-width: 1270px)').matches;

const COLUMNS: ColDef<RecordRow>[] = [
  { field: 'date', headerName: 'Date', width: narrow ? 104 : 116, cellClass: 'mono', initialSort: 'desc', sortingOrder: ['desc', 'asc'] },
  {
    field: 'time',
    headerName: 'Time',
    width: narrow ? 84 : 96,
    valueFormatter: ({ data }) => (data ? data.time || 'Withheld' : ''),
    cellClass: ({ data }) => (data && !data.time ? 'absent' : 'mono'),
  },
  { field: 'type', headerName: 'Crime type', minWidth: narrow ? 205 : 345, flex: 3 },
  {
    field: 'neighbourhood',
    headerName: 'Neighbourhood',
    width: 184,
    valueFormatter: ({ data }) => (data ? data.neighbourhood || 'Not given' : ''),
    cellClass: ({ data }) => (data && !data.neighbourhood ? 'absent' : ''),
  },
  {
    field: 'block',
    headerName: 'Street block',
    minWidth: 190,
    flex: 4,
    // No time and no street means the police withheld both. A time alone means the place is unknown.
    valueFormatter: ({ data }) =>
      data ? data.block || (data.time ? 'Not known' : 'Withheld for privacy') : '',
    cellClass: ({ data }) => (data && !data.block ? 'absent' : ''),
  },
];

const DEFAULT_COLUMN: ColDef<RecordRow> = {
  sortable: true,
  resizable: true,
  suppressMovable: true,
  sortingOrder: ['asc', 'desc'],
};

const toSort = (model: SortModelItem[]): Sort =>
  model.length
    ? { field: model[0].colId as SortField, descending: model[0].sort === 'desc' }
    : NEWEST_FIRST;

interface Props {
  engine: RecordsEngine;
  table: Filtered;
  /** The order in use, so the next filter can sort its first rows the same way. */
  sort: RefObject<Sort>;
  /** What the rows cover, in words. */
  covers: string;
}

export default function RecordsTable({ engine, table, sort, covers }: Props) {
  const api = useRef<GridApi<RecordRow> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState('');
  const { total } = table.counts;

  // The grid asks for 100 rows at a time and keeps only the blocks near the screen.
  const datasource = useMemo<IDatasource>(
    () => ({
      rowCount: total,
      getRows({ startRow, endRow, sortModel, successCallback, failCallback }) {
        const wanted = toSort(sortModel);
        sort.current = wanted;
        const sameSort =
          wanted.field === table.sort.field && wanted.descending === table.sort.descending;
        if (startRow === 0 && sameSort) {
          successCallback(table.firstRows, total);
          return;
        }
        void engine.rows(table.id, wanted, startRow, endRow).then((rows) => {
          if (rows) successCallback(rows, total);
          else failCallback(); // this result set has been replaced, and so has this datasource
        });
      },
    }),
    [engine, table, total, sort],
  );

  const showPosition = () => {
    const visible = api.current?.getVerticalPixelRange();
    const rows = box.current?.querySelector<HTMLElement>('.ag-grid-scrolling-container');
    if (!visible || !rows) return;
    const { first, last } = rowsOnScreen(total, ROW_HEIGHT, visible, rows.offsetHeight);
    setShown(`Rows ${formatCount(first)} to ${formatCount(last)} of ${formatCount(total)}`);
  };
  useEffect(() => {
    if (api.current && total > 0) api.current.ensureIndexVisible(0, 'top');
    showPosition();
  }, [table]);

  return (
    <>
      <p className="covers">
        <span className="position">{total > 0 ? shown : 'No rows'}</span> · {covers}
      </p>
      <div className="grid" ref={box} data-answer={table.id}>
        <AgGridProvider modules={MODULES}>
          <AgGridReact<RecordRow>
            theme={theme}
            columnDefs={COLUMNS}
            defaultColDef={DEFAULT_COLUMN}
            rowModelType="infinite"
            datasource={datasource}
            cacheBlockSize={BLOCK_OF_ROWS}
            maxBlocksInCache={20}
            maxConcurrentDatasourceRequests={4}
            getRowId={({ data }) => String(data.id)}
            suppressMultiSort
            suppressNoRowsOverlay
            suppressCellFocus={false}
            onGridReady={(event) => {
              api.current = event.api;
              showPosition();
            }}
            onFirstDataRendered={showPosition}
            onBodyScroll={showPosition}
            onGridSizeChanged={showPosition}
            onSortChanged={(event) => {
              if (total > 0) event.api.ensureIndexVisible(0, 'top');
            }}
          />
        </AgGridProvider>
        {total === 0 && (
          <p className="nothing">No records match these filters. Reset one to see more.</p>
        )}
      </div>
    </>
  );
}
