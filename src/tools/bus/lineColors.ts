import type { BusRoute } from '../../city/types';

/** Stays clear of green, yellow, orange and red, which mean congestion. */
const LINE_COLORS = [
  '#1d5fd6',
  '#8b35c9',
  '#0797c0',
  '#d3249a',
  '#1b2a63',
  '#f07cc4',
  '#23262d',
  '#9d86ee',
];

/** The color used by the fewest lines so far. */
export function nextLineColor(routes: readonly BusRoute[]): string {
  const timesUsed = (color: string) => routes.filter((route) => route.color === color).length;
  return LINE_COLORS.reduce((best, color) => (timesUsed(color) < timesUsed(best) ? color : best));
}
