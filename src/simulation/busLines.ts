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
  TRANSFERS_PER_LINE_PAIR,
  WALKING_SPEED,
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
  /** Meters driven by the time it gets to each intersection. */
  metersTo: number[];
  /** Riders on board along each of those lanes. */
  riders: number[];
  stops: BusStop[];
}

interface BusStop extends Point {
  /** The intersection it is at. */
  id: number;
  /** How many lanes the bus has driven when it gets here. */
  position: number;
}

/** Riding one line from one stop to another. */
export interface RideLeg {
  line: BusLine;
  run: BusRun;
  /** Positions of the stops to get on and off at. */
  from: number;
  to: number;
  stopsBetween: number;
}

/** A way for one commuter to get to work by bus. */
export interface Ride {
  /** One, or two when changing lines. */
  legs: [RideLeg] | [RideLeg, RideLeg];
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
      metersTo: addUpMeters(city, lanes),
      riders: lanes.map(() => 0),
      stops: ids.flatMap((id, position) => {
        const { x, y } = city.intersections[id];
        return stopIds.includes(id) ? [{ id, position, x, y }] : [];
      }),
    };
  };
  return {
    routeId,
    busCount,
    runs: [createRun(intersectionIds), createRun(intersectionIds.toReversed())],
  };
}

function addUpMeters(city: City, lanes: number[]): number[] {
  const meters = [0];
  for (const lane of lanes) meters.push(meters[meters.length - 1] + city.segments[lane >> 1].length);
  return meters;
}

function laneBetween(city: City, start: number, end: number): number {
  for (const { id, from, to } of city.segments) {
    if (from === start && to === end) return forwardLane(id);
    if (from === end && to === start) return backwardLane(id);
  }
  throw new Error(`No street joins intersections ${start} and ${end}`);
}

/** A stop close enough to walk to, and where it comes in its run's list of stops. */
interface NearbyStop {
  index: number;
  walkMeters: number;
}

/** Where riders can change between two runs: indexes into each run's list of stops. */
interface Transfer {
  leaveAt: number;
  boardAt: number;
}

/**
 * Finds every way to ride to work with a stop close enough to walk to at both ends. Trips that
 * change lines are cut down to the few that look quickest, since there can be very many.
 */
export function createRideFinder(lines: readonly BusLine[]): (home: Point, work: Point) => Ride[] {
  const runs = lines.flatMap((line) => line.runs.map((run) => ({ line, run })));
  const transfers = runs.map((first) =>
    runs.map((second) => (first.line === second.line ? [] : findTransfers(first.run, second.run))),
  );

  return (home, work) => {
    const nearHome = runs.map(({ run }) => findNearbyStops(run, home));
    const nearWork = runs.map(({ run }) => findNearbyStops(run, work));
    const rides: Ride[] = [];

    runs.forEach(({ line, run }, first) => {
      for (const start of nearHome[first]) {
        for (const end of nearWork[first]) {
          if (end.index <= start.index) continue;
          rides.push({
            legs: [createLeg(line, run, start.index, end.index)],
            walkMeters: start.walkMeters + end.walkMeters,
          });
        }
      }
      if (nearHome[first].length === 0) return;

      runs.forEach(({ line: nextLine, run: nextRun }, second) => {
        if (nearWork[second].length === 0) return;
        const options: { ride: Ride; seconds: number }[] = [];
        for (const { leaveAt, boardAt } of transfers[first][second]) {
          for (const start of nearHome[first]) {
            if (start.index >= leaveAt) continue;
            for (const end of nearWork[second]) {
              if (end.index <= boardAt) continue;
              const legs: Ride['legs'] = [
                createLeg(line, run, start.index, leaveAt),
                createLeg(nextLine, nextRun, boardAt, end.index),
              ];
              const ride = { legs, walkMeters: start.walkMeters + end.walkMeters };
              options.push({ ride, seconds: secondsWithoutTraffic(ride) });
            }
          }
        }
        options.sort((a, b) => a.seconds - b.seconds);
        for (const { ride } of options.slice(0, TRANSFERS_PER_LINE_PAIR)) rides.push(ride);
      });
    });
    return rides;
  };
}

function findNearbyStops({ stops }: BusRun, point: Point): NearbyStop[] {
  return stops.flatMap((stop, index) => {
    const walkMeters = walkingDistance(stop, point);
    return walkMeters <= MAX_WALK_METERS ? [{ index, walkMeters }] : [];
  });
}

/** Riders change lines where both stop at the same intersection. */
function findTransfers(first: BusRun, second: BusRun): Transfer[] {
  const stopIds = second.stops.map(({ id }) => id);
  return first.stops.flatMap(({ id }, leaveAt) => {
    const boardAt = stopIds.indexOf(id);
    return boardAt === -1 ? [] : [{ leaveAt, boardAt }];
  });
}

function createLeg(line: BusLine, run: BusRun, start: number, end: number): RideLeg {
  return {
    line,
    run,
    from: run.stops[start].position,
    to: run.stops[end].position,
    stopsBetween: end - start - 1,
  };
}

function secondsWithoutTraffic({ legs, walkMeters }: Ride): number {
  let seconds = walkMeters / WALKING_SPEED;
  for (const { run, from, to, stopsBetween } of legs) {
    seconds += (run.metersTo[to] - run.metersTo[from]) / BUS_TOP_SPEED;
    seconds += stopsBetween * SECONDS_PER_STOP;
  }
  return seconds;
}

/** Along the streets, which all run north-south or east-west. */
function walkingDistance(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function changeRiders({ legs }: Ride, change: 1 | -1): void {
  for (const { run, from, to } of legs) {
    for (let lane = from; lane < to; lane++) run.riders[lane] += change * CARS_PER_COMMUTER;
  }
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
