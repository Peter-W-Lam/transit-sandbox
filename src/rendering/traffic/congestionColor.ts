/**
 * Green to red, by cars divided by capacity. The colors also get darker as roads fill up, so
 * they can be told apart without seeing red and green as different.
 */
const COLOR_STOPS: { congestion: number; rgb: [number, number, number] }[] = [
  { congestion: 0, rgb: [38, 176, 98] },
  { congestion: 0.35, rgb: [140, 204, 66] },
  { congestion: 0.6, rgb: [255, 202, 40] },
  { congestion: 0.85, rgb: [248, 120, 32] },
  { congestion: 1, rgb: [222, 40, 34] },
  { congestion: 1.4, rgb: [128, 8, 30] },
];

/** A CSS color. Past the last stop, roads can't look any worse. */
export function congestionColor(congestion: number): string {
  const upper = COLOR_STOPS.findIndex((stop) => congestion <= stop.congestion);
  if (upper === 0) return toCss(COLOR_STOPS[0].rgb);
  if (upper === -1) return toCss(COLOR_STOPS[COLOR_STOPS.length - 1].rgb);

  const before = COLOR_STOPS[upper - 1];
  const after = COLOR_STOPS[upper];
  const share = (congestion - before.congestion) / (after.congestion - before.congestion);
  return toCss(before.rgb.map((value, index) => value + (after.rgb[index] - value) * share));
}

function toCss(rgb: number[]): string {
  return `rgb(${rgb.map(Math.round).join(', ')})`;
}
