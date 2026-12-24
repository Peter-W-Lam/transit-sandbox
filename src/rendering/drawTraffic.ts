import { createRandom } from '../city/random';
import { LANE_WIDTH, type City, type Rect } from '../city/types';
import type { SimulationResult } from '../simulation/types';
import type { OverlayLayer } from './overlay';
import { createBusMotion } from './traffic/busMotion';
import { createCarMotion } from './traffic/carMotion';
import { congestionColor } from './traffic/congestionColor';
import { drawBuses } from './traffic/drawBuses';
import { drawCars } from './traffic/drawCars';
import { buildLanes } from './traffic/lanes';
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

/** Longest step traffic takes at once, so it doesn't leap ahead after the page was hidden. */
const MAX_STEP_SECONDS = 0.1;
const CAR_SEED = 11;

/**
 * Draws cars to match each street's traffic, and the buses on each line. They are decoration.
 * Drawn over bus routes.
 */
export function createCarLayer(city: City): OverlayLayer {
  const sides = findRoadSides(city);
  const cars = createCarMotion(buildLanes(sides), createRandom(CAR_SEED));
  const buses = createBusMotion(sides);
  let shownSimulation: SimulationResult | null = null;
  let lastTime: number | null = null;

  return (ctx, { simulation, routes }, { time, view, zoom }) => {
    // The simulation reruns on every route change, so this also catches new and edited routes.
    if (simulation !== shownSimulation) {
      shownSimulation = simulation;
      cars.setTraffic(simulation.traffic);
      buses.update(routes, simulation.traffic);
    }
    const elapsed = lastTime === null ? 0 : (time - lastTime) / 1000;
    lastTime = time;
    const step = Math.min(elapsed, MAX_STEP_SECONDS);
    cars.step(step);
    buses.step(step);
    drawCars(ctx, cars, view, zoom);
    ctx.globalAlpha = 1;
    drawBuses(ctx, buses, view, zoom);
  };
}
