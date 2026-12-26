/**
 * How much of the city's detail is drawn. Up close there are windows, doors, trunks and lane
 * markings. From far away those would turn to noise, so buildings are plain blocks of color in
 * the same shapes and places.
 */
export type Detail = 'simple' | 'full';

/** Screen pixels per meter. In between, one look fades into the other. */
const FADE = { from: 1.5, to: 2.1 };

/** How visible the full-detail city is, from 0 to 1. */
export function fullDetailOpacity(zoom: number): number {
  return Math.min(1, Math.max(0, (zoom - FADE.from) / (FADE.to - FADE.from)));
}

/** Vehicles are too small to fade, so they switch halfway. */
export function showsFullDetail(zoom: number): boolean {
  return fullDetailOpacity(zoom) >= 0.5;
}
