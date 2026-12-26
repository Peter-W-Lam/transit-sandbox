import { createRandom } from '../city/random';
import { LANE_WIDTH, type City, type Rect } from '../city/types';
import { fareDays, timeOfDay, trafficLevel } from '../simulation/dayCycle';
import { DAY_SECONDS } from '../simulation/tuning';
import type { SimulationResult } from '../simulation/types';
import { streetColorStrength } from './drawLight';
import type { OverlayLayer } from './overlay';
import { createBusMotion } from './traffic/busMotion';
import { createCarMotion } from './traffic/carMotion';
import { congestionColor } from './traffic/congestionColor';
import { createBusPainter } from './traffic/drawBuses';
import { createCarPainter } from './traffic/drawCars';
import { buildLanes } from './traffic/lanes';
import { createFarePops, drawFarePops } from './traffic/farePops';
import { findRoadSides, move, rightOf, type RoadSide } from './traffic/roadSides';

/** Strong when zoomed out and streets are thin, then lighter so lane markings show through. */
const ROAD_COLOR = { farZoom: 1.5, farOpacity: 1, nearZoom: 5, nearOpacity: 0.72 };

/** Streets get most of the way to a new color in this time, so the player can watch jams clear. */
const COLOR_CHANGE_SECONDS = 0.5;
/** Differences in congestion smaller than this can't be seen. */
const SMALLEST_CHANGE = 0.002;

/** Colors each side of each street by how congested it is. Drawn under bus routes. */
export function createCongestionLayer(city: City): OverlayLayer {
  const sides = findRoadSides(city).map((side) => ({ ...side, rect: roadSideRect(side) }));
  let coloredTraffic: SimulationResult['traffic'] | null = null;
  let colors: string[] = [];
  let shown: number[] = [];
  let target: number[] = [];
  let lastTime = 0;

  return (ctx, _state, { time, days, traffic, zoom }) => {
    if (traffic !== coloredTraffic) {
      target = sides.map(({ segmentId, direction }) => traffic[segmentId][direction].congestion);
      if (!coloredTraffic) {
        shown = [...target];
        colors = shown.map(congestionColor);
      }
      coloredTraffic = traffic;
    }
    // Closes the same share of the gap every second, so it keeps up while the target moves.
    const share = 1 - Math.exp(-(time - lastTime) / 1000 / COLOR_CHANGE_SECONDS);
    lastTime = time;
    target.forEach((congestion, index) => {
      const gap = congestion - shown[index];
      if (Math.abs(gap) < SMALLEST_CHANGE) return;
      shown[index] += gap * share;
      colors[index] = congestionColor(shown[index]);
    });
    ctx.globalAlpha = roadColorOpacity(zoom) * streetColorStrength(days);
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

/** Longest step to take at once, so that nothing leaps ahead after the page was hidden. */
export const MAX_STEP_SECONDS = 0.1;
const CAR_SEED = 11;

/**
 * Draws cars to match each street's traffic, the buses on each line, and the fares they collect.
 * They are decoration.
 * Drawn over bus routes.
 */
export function createCarLayer(city: City): OverlayLayer {
  const sides = findRoadSides(city);
  const cars = createCarMotion(buildLanes(sides), createRandom(CAR_SEED));
  const buses = createBusMotion(sides);
  const farePops = createFarePops(city);
  const drawCars = createCarPainter();
  const drawBuses = createBusPainter();
  let shownSimulation: SimulationResult | null = null;
  let shownTraffic: SimulationResult['traffic'] | null = null;
  let lastDays: number | null = null;
  let lastTime = 0;

  return (ctx, { simulation, routes }, { time, days, traffic, view, zoom }) => {
    // The simulation reruns on every route change, so this also catches new and edited routes.
    if (simulation !== shownSimulation) {
      shownSimulation = simulation;
      shownTraffic = null;
      farePops.update(simulation);
    }
    if (traffic !== shownTraffic) {
      shownTraffic = traffic;
      cars.setTraffic(traffic);
      buses.update(routes, traffic);
    }
    const start = lastDays ?? days;
    lastDays = days;
    const elapsed = (time - lastTime) / 1000;
    lastTime = time;
    if (days > start) {
      const { toWork, toHome } = trafficLevel(timeOfDay(days).hour);
      // Amounts float up in real time, so that they can be read while fast-forwarding.
      farePops.step(elapsed, fareDays(start, days), toHome / (toWork + toHome));
    }
    // Fast-forwarding can pass more time than cars can safely drive in one go.
    const steps = Math.ceil(((days - start) * DAY_SECONDS) / MAX_STEP_SECONDS);
    for (let index = 0; index < steps; index++) {
      const step = ((days - start) * DAY_SECONDS) / steps;
      cars.step(step);
      buses.step(step, farePops.collect);
    }
    drawCars(ctx, cars, view, zoom);
    ctx.globalAlpha = 1;
    drawBuses(ctx, buses, view, zoom);
    drawFarePops(ctx, farePops, view, zoom);
  };
}
