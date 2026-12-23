import { everything, type Dataset, type Filter } from './dataset';

/** Read a filter from a query string. Anything unknown is ignored, never an error. */
export function readFilter(search: string, dataset: Dataset): Filter {
  const params = new URLSearchParams(search);
  const all = everything(dataset);
  const find = (list: string[], name: string | null) => {
    const i = name === null ? -1 : list.indexOf(name);
    return i < 0 ? null : i;
  };
  const from = find(dataset.months, params.get('from')) ?? all.from;
  const to = find(dataset.months, params.get('to')) ?? all.to;
  return {
    from: Math.min(from, to),
    to: Math.max(from, to),
    type: find(dataset.types, params.get('type')),
    neighbourhood: find(dataset.neighbourhoods, params.get('neighbourhood')),
    block: params.get('block') ?? '',
  };
}

/** The query string for a filter: only what differs from "everything". */
export function writeFilter(filter: Filter, dataset: Dataset): string {
  const all = everything(dataset);
  const params = new URLSearchParams();
  if (filter.from !== all.from) params.set('from', dataset.months[filter.from]);
  if (filter.to !== all.to) params.set('to', dataset.months[filter.to]);
  if (filter.type !== null) params.set('type', dataset.types[filter.type]);
  if (filter.neighbourhood !== null) {
    params.set('neighbourhood', dataset.neighbourhoods[filter.neighbourhood]);
  }
  if (filter.block.trim()) params.set('block', filter.block.trim());
  const query = params.toString();
  return query ? `?${query}` : '';
}
