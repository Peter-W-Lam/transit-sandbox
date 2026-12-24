import type { City } from '../city/types';
import type { OverlayLayer } from './overlay';

/** Stub: Track C draws the selected commuter's home, workplace and route here. */
export function createSelectionLayer(_city: City): OverlayLayer {
  return () => {};
}
