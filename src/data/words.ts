import { everything, type Dataset, type Filter } from './dataset';

const number = new Intl.NumberFormat('en-CA');
export const formatCount = (n: number) => number.format(n);
export const plural = (n: number, noun: string) => `${formatCount(n)} ${noun}${n === 1 ? '' : 's'}`;

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** "2026-12" -> "Dec 2026" */
export const formatMonth = (month: string) =>
  `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** "2026-12-18" -> "Dec 18, 2026" */
export const formatDate = (date: string) =>
  `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8))}, ${date.slice(0, 4)}`;

function describeMonths({ from, to }: Filter, dataset: Dataset): string {
  // The newest month is still filling up, so name the day it reaches.
  const last =
    to === dataset.months.length - 1 ? formatDate(dataset.lastDate) : formatMonth(dataset.months[to]);
  return from === to && to < dataset.months.length - 1
    ? last
    : `${formatMonth(dataset.months[from])} to ${last}`;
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
  if (filter.block.trim()) parts.push(`street block has “${filter.block.trim()}”`);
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
