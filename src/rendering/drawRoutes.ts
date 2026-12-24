import type { City } from '../city/types';
import type { OverlayLayer } from './overlay';

/** Stub: Track B draws finished bus routes and their stops here. */
export function createRouteLayer(_city: City): OverlayLayer {
  return () => {};
}
