import type { City } from '../city/types';
import { createGrowthLayer } from './drawGrowth';
import { createLightLayer } from './drawLight';
import { createRouteLayer } from './drawRoutes';
import { createSelectionLayer } from './drawSelection';
import { createCarLayer, createCongestionLayer } from './drawTraffic';
import type { OverlayLayer } from './overlay';

/**
 * Everything drawn on top of the map, bottom to top. A new layer goes in this list. `drawTool`
 * draws the active tool's unfinished work, which goes on top of everything else.
 */
export function createOverlayLayers(city: City, drawTool: OverlayLayer): OverlayLayer[] {
  return [
    createLightLayer(),
    createCongestionLayer(city),
    createGrowthLayer(),
    createRouteLayer(city),
    createCarLayer(city),
    createSelectionLayer(city),
    drawTool,
  ];
}
