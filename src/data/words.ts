import { everything, type Dataset, type Filter } from './dataset';

const number = new Intl.NumberFormat('en-CA');
export const formatCount = (n: number) => number.format(n);
export const plural = (n: number, noun: string) => `${formatCount(n)} ${noun}${n === 1 ? '' : 's'}`;

/** "2019-01 to 2023-06". The newest month is still filling up, so it names the day it reaches. */
export function describeMonths({ from, to }: Filter, dataset: Dataset): string {
  const newest = dataset.months.length - 1;
  const end = to === newest ? dataset.lastDate : dataset.months[to];
  const text = from === to && to < newest ? end : `${dataset.months[from]} to ${end}`;
  return text.replaceAll('-', '-\u2060'); // an invisible joiner, so a date never breaks across lines
}

/**
 * Say in words what a number covers. `across` names the filter that number leaves out:
 * the map counts across all neighbourhoods, the type list across all crime types.
 */
export function describe(
  filter: Filter,
  dataset: Dataset,
  across?: 'type' | 'neighbourhood',
): string {
  const type = across === 'type' ? null : filter.type;
  const place = across === 'neighbourhood' ? null : filter.neighbourhood;
  const parts = [
    type === null ? 'All crime types' : dataset.types[type],
    place === null ? 'all neighbourhoods' : dataset.neighbourhoods[place],
    describeMonths(filter, dataset),
  ];
  if (filter.block.trim()) parts.push(`street has “${filter.block.trim()}”`);
  return parts.join(', ');
}

export function isFiltered(filter: Filter, dataset: Dataset): boolean {
  const all = everything(dataset);
  return (
    filter.from !== all.from ||
    filter.to !== all.to ||
    filter.type !== null ||
    filter.neighbourhood !== null ||
    filter.block.trim() !== ''
  );
}
