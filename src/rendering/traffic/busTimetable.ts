import { LANE_WIDTH, type BusRoute, type Point } from '../../city/types';
import type { SimulationResult } from '../../simulation/types';
import { BUS_TOP_SPEED, SECONDS_PER_STOP } from '../../simulation/tuning';
import { move, rightOf, type RoadSide } from './roadSides';

/** Where a bus is when it is this far into its round trip. */
interface Waypoint extends Point {
  /** Which way the bus points, as a unit vector. */
  heading: Point;
  /** Meters driven. Stays the same while the bus waits at a stop. */
  distance: number;
  seconds: number;
}

/** When a bus reaches a stop on its round trip. */
export interface Arrival {
  stopId: number;
  seconds: number;
}

/** A round trip along a bus line and back, ending where it began. */
export interface Timetable {
  waypoints: Waypoint[];
  arrivals: Arrival[];
  roundTripSeconds: number;
}

/** Buses wait this far back from the crossing, so that their front is behind the crosswalk. */
const STOP_SETBACK = 11.5;
const CURVE_STEPS = 10;

/** Follows the simulation's rules, so buses on the map run as often as commuters expect. */
export function createTimetable(
  { intersectionIds, stopIds }: Pick<BusRoute, 'intersectionIds' | 'stopIds'>,
  sides: RoadSide[],
  traffic: SimulationResult['traffic'],
): Timetable {
  const there = findSides(sides, intersectionIds);
  const back = findSides(sides, intersectionIds.toReversed());
  const loop = [...there, ...back];
  const waypoints: Waypoint[] = [];
  const arrivals: Arrival[] = [];
  let distance = 0;
  let seconds = 0;

  const driveTo = (point: Point, heading: Point, speed: number) => {
    const last = waypoints.at(-1);
    const step = last ? Math.hypot(point.x - last.x, point.y - last.y) : 0;
    distance += step;
    seconds += step / speed;
    waypoints.push({ x: point.x, y: point.y, heading, distance, seconds });
  };

  const speedOn = ({ segmentId, direction }: RoadSide) =>
    Math.min(BUS_TOP_SPEED, traffic[segmentId][direction].speed);

  loop.forEach((side, index) => {
    const next = loop[(index + 1) % loop.length];
    const { heading } = side;
    const start = curbLaneStart(side);
    const speed = speedOn(side);

    driveTo(start, heading, speed);
    if (stopIds.includes(side.toIntersectionId)) {
      driveTo(move(start, heading, side.length - STOP_SETBACK), heading, speed);
      arrivals.push({ stopId: side.toIntersectionId, seconds });
      // At the end of the line it lets riders off, then picks up riders going the other way.
      const isEndOfLine = index === there.length - 1 || index === loop.length - 1;
      seconds += SECONDS_PER_STOP * (isEndOfLine ? 2 : 1);
      waypoints.push({ ...waypoints[waypoints.length - 1], seconds });
    }
    const end = move(start, heading, side.length);
    driveTo(end, heading, speed);
    for (const step of curveBetween(end, heading, curbLaneStart(next), next.heading)) {
      driveTo(step, step.heading, speedOn(next));
    }
  });
  return { waypoints, arrivals, roundTripSeconds: seconds };
}

function findSides(sides: RoadSide[], intersectionIds: number[]): RoadSide[] {
  return intersectionIds.slice(1).map((to, index) => {
    const from = intersectionIds[index];
    const side = sides.find(
      ({ fromIntersectionId, toIntersectionId }) =>
        fromIntersectionId === from && toIntersectionId === to,
    );
    if (!side) throw new Error(`No street joins intersections ${from} and ${to}`);
    return side;
  });
}

function curbLaneStart({ start, heading, laneCount }: RoadSide): Point {
  return move(start, rightOf(heading), (laneCount - 0.5) * LANE_WIDTH);
}

/** Points along a smooth turn through a crossing, including its end. Handles U-turns too. */
function curveBetween(
  from: Point,
  fromHeading: Point,
  to: Point,
  toHeading: Point,
): (Point & { heading: Point })[] {
  // This reach makes the curve close to a circle for both quarter turns and U-turns.
  const isUTurn = fromHeading.x === -toHeading.x && fromHeading.y === -toHeading.y;
  const reach = Math.hypot(to.x - from.x, to.y - from.y) * (isUTurn ? 0.67 : 0.39);
  const a = move(from, fromHeading, reach);
  const b = move(to, toHeading, -reach);

  return Array.from({ length: CURVE_STEPS }, (_, index) => {
    const t = (index + 1) / CURVE_STEPS;
    const u = 1 - t;
    const at = (p: number, q: number, r: number, s: number) =>
      u ** 3 * p + 3 * u ** 2 * t * q + 3 * u * t ** 2 * r + t ** 3 * s;
    const slope = (p: number, q: number, r: number, s: number) =>
      u ** 2 * (q - p) + 2 * u * t * (r - q) + t ** 2 * (s - r);
    return {
      x: at(from.x, a.x, b.x, to.x),
      y: at(from.y, a.y, b.y, to.y),
      heading: unit({ x: slope(from.x, a.x, b.x, to.x), y: slope(from.y, a.y, b.y, to.y) }),
    };
  });
}

function unit({ x, y }: Point): Point {
  const size = Math.hypot(x, y) || 1;
  return { x: x / size, y: y / size };
}

export interface BusPosition extends Point {
  heading: Point;
  distance: number;
}

export function busAt({ waypoints, roundTripSeconds }: Timetable, seconds: number): BusPosition {
  const time = seconds % roundTripSeconds;
  const index = Math.max(1, firstIndex(waypoints, (waypoint) => waypoint.seconds >= time));
  const before = waypoints[index - 1];
  const after = waypoints[index];
  const share = (time - before.seconds) / (after.seconds - before.seconds || 1);
  const between = (a: number, b: number) => a + (b - a) * share;
  return {
    x: between(before.x, after.x),
    y: between(before.y, after.y),
    heading: unit({
      x: between(before.heading.x, after.heading.x),
      y: between(before.heading.y, after.heading.y),
    }),
    distance: between(before.distance, after.distance),
  };
}

/**
 * Where a bus is in a new timetable for the same path, given where it was in the old one. A bus
 * waiting at a stop keeps the time it has already waited.
 */
export function moveToTimetable(from: Timetable, to: Timetable, seconds: number): number {
  const { distance } = busAt(from, seconds);
  const waited = Math.max(0, seconds - secondsAt(from, distance));
  return (secondsAt(to, distance) + Math.min(waited, waitAt(to, distance))) % to.roundTripSeconds;
}

/** How long buses stand still at this point. Zero unless it is a stop. */
function waitAt({ waypoints }: Timetable, distance: number): number {
  const here = waypoints.filter((waypoint) => Math.abs(waypoint.distance - distance) < 0.001);
  return here.length > 1 ? here[here.length - 1].seconds - here[0].seconds : 0;
}

/** When a bus gets to this point of its round trip. */
function secondsAt({ waypoints }: Timetable, distance: number): number {
  const index = Math.max(1, firstIndex(waypoints, (waypoint) => waypoint.distance >= distance));
  const before = waypoints[index - 1];
  const after = waypoints[index];
  const share = (distance - before.distance) / (after.distance - before.distance || 1);
  return before.seconds + (after.seconds - before.seconds) * share;
}

/** The last index if nothing matches. Expects every item after the first match to match too. */
function firstIndex<Item>(items: Item[], matches: (item: Item) => boolean): number {
  let low = 0;
  let high = items.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (matches(items[middle])) high = middle;
    else low = middle + 1;
  }
  return low;
}
