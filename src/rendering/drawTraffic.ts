import type { City } from '../city/types';
import type { OverlayLayer } from './overlay';

/** Stub: Track C colors each side of each street here. Drawn under bus routes. */
export function createCongestionLayer(_city: City): OverlayLayer {
  return () => {};
}

/** Stub: Track C draws moving cars here. Drawn over bus routes. */
export function createCarLayer(_city: City): OverlayLayer {
  return () => {};
}
