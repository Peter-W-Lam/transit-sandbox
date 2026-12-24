import type { City, Commuter, Point } from '../city/types';
import {
  createPathFinder,
  drivingSeconds,
  type DrivingPath,
  type FindDrivingPath,
} from './drivingPaths';
import {
  createRoadNetwork,
  lotAddress,
  type RoadNetwork,
  type StreetAddress,
} from './roadNetwork';
import { createStreets, type Streets } from './streets';
import { MAX_ROUNDS, WORTH_CHANGING } from './tuning';

// Where a city without buses settles, with everyone driving. Bus routes build on this.

/** Everything that stays the same when bus routes change. */
export interface DrivingCity {
  network: RoadNetwork;
  findPath: FindDrivingPath;
  /** Indexed by commuter id, like the paths. */
  addresses: Addresses[];
  settledPaths: DrivingPath[];
}

export interface Addresses {
  home: StreetAddress;
  work: StreetAddress;
  homePoint: Point;
  workPoint: Point;
}

let last: { city: City; commuters: readonly Commuter[]; result: DrivingCity } | null = null;

/**
 * Remembers the last answer, because working it out is most of the simulation's cost and the
 * player only ever changes the routes. The answer depends on nothing else, so this stays pure.
 */
export function settleDrivers(city: City, commuters: readonly Commuter[]): DrivingCity {
  if (last?.city !== city || last.commuters !== commuters) {
    last = { city, commuters, result: findSettledDrivers(city, commuters) };
  }
  return last.result;
}

function findSettledDrivers(city: City, commuters: readonly Commuter[]): DrivingCity {
  const network = createRoadNetwork(city);
  const findPath = createPathFinder(network);
  const streets = createStreets(city, network);
  const addresses = commuters.map(({ homeLotId, workLotId }): Addresses => {
    const home = lotAddress(city, city.lots[homeLotId]);
    const work = lotAddress(city, city.lots[workLotId]);
    return { home, work, homePoint: toPoint(city, home), workPoint: toPoint(city, work) };
  });

  const settledPaths = addresses.map(({ home, work }, id) => {
    const path = findPath(home, work, streets.secondsIfJoined);
    if (!path) throw new Error(`Commuter ${id} has no way to drive to work`);
    streets.addDriver(path);
    return path;
  });
  settle(commuters.length, (id) => {
    streets.removeDriver(settledPaths[id]);
    const better = findBetterPath(findPath, addresses[id], settledPaths[id], streets);
    if (better) settledPaths[id] = better;
    streets.addDriver(settledPaths[id]);
    return better !== null;
  });
  return { network, findPath, addresses, settledPaths };
}

function toPoint(city: City, { segmentId, fraction }: StreetAddress): Point {
  const { from, to } = city.segments[segmentId];
  const start = city.intersections[from];
  const end = city.intersections[to];
  return {
    x: start.x + (end.x - start.x) * fraction,
    y: start.y + (end.y - start.y) * fraction,
  };
}

/** Lets commuters reconsider in turn until nobody wants to change. */
export function settle(commuterCount: number, reconsider: (id: number) => boolean): void {
  for (let round = 0; round < MAX_ROUNDS; round++) {
    let changes = 0;
    for (let id = 0; id < commuterCount; id++) if (reconsider(id)) changes++;
    if (changes === 0) return;
  }
}

/** Null if nothing is worth changing to. Assumes the driver isn't on the road yet. */
export function findBetterPath(
  findPath: FindDrivingPath,
  { home, work }: Addresses,
  current: DrivingPath,
  { secondsIfJoined }: Streets,
): DrivingPath | null {
  const worthwhile = drivingSeconds(current, secondsIfJoined) * (1 - WORTH_CHANGING);
  return findPath(home, work, secondsIfJoined, worthwhile);
}
