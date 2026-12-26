import type { BusRoute, City, Point } from '../city/types';
import { backwardLane, forwardLane, type RoadNetwork } from './roadNetwork';
import type { Streets } from './streets';
import {
  BUS_TOP_SPEED,
  CARS_PER_COMMUTER,
  MAX_WALK_METERS,
  RUSH_MINUTES,
  SEATS_PER_BUS,
  SECONDS_PER_STOP,
} from './tuning';

export interface BusLine {
  routeId: number;
  busCount: number;
  /** Buses drive to the end of the route and back again, so there are two. */
  runs: BusRun[];
}

/** One direction of a line. */
export interface BusRun {
  /** The intersections it passes, in order. */
  intersectionIds: number[];
  /** The lanes it drives, in order. */
  lanes: number[];
  /** Riders on board along each of those lanes. */
  riders: number[];
  stops: BusStop[];
}

interface BusStop extends Point {
  /** How many lanes the bus has driven when it gets here. */
  position: number;
}

/** A way for one commuter to get to work by bus, without changing lines. */
export interface Ride {
  line: BusLine;
  run: BusRun;
  /** Positions of the stops to get on and off at. */
  from: number;
  to: number;
  stopsBetween: number;
  walkMeters: number;
}

/** Null if the route can't carry anyone yet. */
export function createBusLine(city: City, route: BusRoute): BusLine | null {
  const { id: routeId, intersectionIds, stopIds, busCount } = route;
  if (busCount <= 0 || new Set(stopIds).size < 2) return null;

  const createRun = (ids: number[]): BusRun => {
    const lanes = ids.slice(1).map((id, index) => laneBetween(city, ids[index], id));
    return {
      intersectionIds: ids,
      lanes,
      riders: lanes.map(() => 0),
      stops: ids.flatMap((id, position) => {
        const { x, y } = city.intersections[id];
        return stopIds.includes(id) ? [{ position, x, y }] : [];
      }),
    };
  };
  return {
    routeId,
    busCount,
    runs: [createRun(intersectionIds), createRun(intersectionIds.toReversed())],
  };
}

function laneBetween(city: City, start: number, end: number): number {
  for (const { id, from, to } of city.segments) {
    if (from === start && to === end) return forwardLane(id);
    if (from === end && to === start) return backwardLane(id);
  }
  throw new Error(`No street joins intersections ${start} and ${end}`);
}

/** Every ride with a stop close enough to walk to at both ends. */
export function findRides(lines: readonly BusLine[], home: Point, work: Point): Ride[] {
  return lines.flatMap((line) =>
    line.runs.flatMap((run) =>
      run.stops.flatMap((from, index) => {
        const walkToStop = walkingDistance(home, from);
        if (walkToStop > MAX_WALK_METERS) return [];
        return run.stops.slice(index + 1).flatMap((to, stopsBetween): Ride[] => {
          const walkToWork = walkingDistance(to, work);
          if (walkToWork > MAX_WALK_METERS) return [];
          return [
            {
              line,
              run,
              from: from.position,
              to: to.position,
              stopsBetween,
              walkMeters: walkToStop + walkToWork,
            },
          ];
        });
      }),
    ),
  );
}

/** Along the streets, which all run north-south or east-west. */
function walkingDistance(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function changeRiders({ run, from, to }: Ride, change: 1 | -1): void {
  for (let leg = from; leg < to; leg++) run.riders[leg] += change * CARS_PER_COMMUTER;
}

export interface BusTimes {
  /** Seconds for a bus to drive the whole of a lane. Buses get stuck in the same traffic as cars. */
  laneSeconds(lane: number): number;
  /** Seconds lost to traffic on a lane. */
  laneDelay(lane: number): number;
  /** Seconds between buses. */
  headway(line: BusLine): number;
}

export function createBusTimes(network: RoadNetwork, streets: Streets): BusTimes {
  const fastest = network.length.map((length, lane) =>
    Math.max(streets.emptySeconds[lane], length / BUS_TOP_SPEED),
  );
  const laneSeconds = (lane: number) => Math.max(streets.seconds[lane], fastest[lane]);
  return {
    laneSeconds,
    laneDelay: (lane) => laneSeconds(lane) - fastest[lane],
    headway({ busCount, runs }) {
      let roundTrip = 0;
      for (const { lanes, stops } of runs) {
        roundTrip += stops.length * SECONDS_PER_STOP;
        for (const lane of lanes) roundTrip += laneSeconds(lane);
      }
      return roundTrip / busCount;
    },
  };
}

/** Seats going by in each direction while commuters travel. */
export function seatsPassing(headway: number): number {
  return ((RUSH_MINUTES * 60) / headway) * SEATS_PER_BUS;
}
