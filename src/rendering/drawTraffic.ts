import { LANE_WIDTH, type City, type Rect } from '../city/types';
import type { SimulationResult } from '../simulation/types';
import type { OverlayLayer } from './overlay';
import { congestionColor } from './traffic/congestionColor';
import { findRoadSides, move, rightOf, type RoadSide } from './traffic/roadSides';

/** Strong when zoomed out and streets are thin, then lighter so lane markings show through. */
const ROAD_COLOR = { farZoom: 1.5, farOpacity: 1, nearZoom: 5, nearOpacity: 0.72 };

/** Colors each side of each street by how congested it is. Drawn under bus routes. */
export function createCongestionLayer(city: City): OverlayLayer {
  const sides = findRoadSides(city).map((side) => ({ ...side, rect: roadSideRect(side) }));
  let coloredTraffic: SimulationResult['traffic'] | null = null;
  let colors: string[] = [];

  return (ctx, { simulation }, { zoom }) => {
    if (simulation.traffic !== coloredTraffic) {
      coloredTraffic = simulation.traffic;
      colors = sides.map(({ segmentId, direction }) =>
        congestionColor(simulation.traffic[segmentId][direction].congestion),
      );
    }
    ctx.globalAlpha = roadColorOpacity(zoom);
    sides.forEach(({ rect }, index) => {
      ctx.fillStyle = colors[index];
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    });
  };
}

function roadColorOpacity(zoom: number): number {
  const { farZoom, farOpacity, nearZoom, nearOpacity } = ROAD_COLOR;
  const nearness = Math.min(1, Math.max(0, (zoom - farZoom) / (nearZoom - farZoom)));
  return farOpacity + (nearOpacity - farOpacity) * nearness;
}

/** The asphalt between the center line and the right-hand curb. */
function roadSideRect({ start, heading, length, laneCount }: RoadSide): Rect {
  const farCorner = move(
    move(start, heading, length),
    rightOf(heading),
    laneCount * LANE_WIDTH,
  );
  return {
    x: Math.min(start.x, farCorner.x),
    y: Math.min(start.y, farCorner.y),
    width: Math.abs(farCorner.x - start.x),
    height: Math.abs(farCorner.y - start.y),
  };
}

/** Stub: Track C draws moving cars here. Drawn over bus routes. */
export function createCarLayer(_city: City): OverlayLayer {
  return () => {};
}
