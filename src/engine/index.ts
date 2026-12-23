import type { Dataset, Filter } from '../data/dataset';
import type { Request, Response } from './server';
import type { Filtered, RecordRow, RecordsEngine, Sort } from './types';

/** The page's side of the conversation with the worker. */
export function createEngine(dataset: Dataset): RecordsEngine {
  let worker: Worker | null = null;
  let newest = 0;
  let requests = 0;
  let pending: { id: number; resolve: (result: Filtered | null) => void } | null = null;
  const rowRequests = new Map<number, (rows: RecordRow[] | null) => void>();
  const send = (request: Request) => worker?.postMessage(request);

  function receive(response: Response) {
    if (response.kind === 'filtered' && pending?.id === response.result.id) {
      pending.resolve(response.result);
      pending = null;
    } else if (response.kind === 'rows') {
      rowRequests.get(response.request)?.(response.rows);
      rowRequests.delete(response.request);
    }
  }

  return {
    load(onProgress) {
      worker?.terminate();
      const started = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker = started;
      return new Promise((resolve, reject) => {
        started.onerror = (event) => reject(new Error(event.message || 'The worker stopped.'));
        started.onmessage = ({ data }: MessageEvent<Response>) => {
          if (data.kind === 'progress') onProgress(data.loaded, data.total);
          else if (data.kind === 'ready') resolve();
          else if (data.kind === 'failed') reject(new Error(data.message));
          else receive(data);
        };
        send({ kind: 'load', types: dataset.types, neighbourhoods: dataset.neighbourhoods });
      });
    },
    filter(filter: Filter, sort: Sort) {
      pending?.resolve(null); // whoever waited for the older filter gets nothing
      const id = ++newest;
      return new Promise((resolve) => {
        pending = { id, resolve };
        send({ kind: 'filter', id, filter, sort });
      });
    },
    rows(id, sort, start, end) {
      const request = ++requests;
      return new Promise((resolve) => {
        rowRequests.set(request, resolve);
        send({ kind: 'rows', request, id, sort, start, end });
      });
    },
  };
}
