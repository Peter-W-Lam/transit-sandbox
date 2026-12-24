import type { City, Commuter } from '../city/types';
import { createPathFinder, drivingSeconds, type DrivingPath } from './drivingPaths';
import {
  backwardLane,
  createRoadNetwork,
  forwardLane,
  laneToStep,
  lotAddress,
} from './roadNetwork';
import { createStreets, type Streets } from './streets';
import { MAX_ROUNDS, WORTH_CHANGING } from './tuning';
import type { Simulate } from './types';

/**
 * Finds a steady state: everyone drives the quickest way they can, given the traffic that
 * everyone else makes.
 */
export const simulate: Simulate = (city, commuters) => {
  const { streets, paths } = settle(city, commuters);
  return {
    traffic: city.segments.map(({ id }) => ({
      forward: streets.traffic(forwardLane(id)),
      backward: streets.traffic(backwardLane(id)),
    })),
    trips: paths.map((path) => ({
      mode: 'car',
      minutes: drivingSeconds(path, streets.seconds) / 60,
      drivingPath: path.lanes.map(laneToStep),
      carScore: null,
      busScore: null,
    })),
  };
};

/**
 * Commuters choose one at a time, each seeing the traffic left by those before them, and
 * reconsider in turn until nobody wants to change.
 */
function settle(
  city: City,
  commuters: readonly Commuter[],
): { streets: Streets; paths: DrivingPath[] } {
  const network = createRoadNetwork(city);
  const findPath = createPathFinder(network);
  const streets = createStreets(city, network);
  const homes = commuters.map(({ homeLotId }) => lotAddress(city, city.lots[homeLotId]));
  const works = commuters.map(({ workLotId }) => lotAddress(city, city.lots[workLotId]));

  const paths = commuters.map((_, id) => {
    const path = findPath(homes[id], works[id], streets.secondsIfJoined);
    if (!path) throw new Error(`Commuter ${id} has no way to drive to work`);
    streets.addDriver(path);
    return path;
  });

  let settled = false;
  for (let round = 0; round < MAX_ROUNDS && !settled; round++) {
    settled = true;
    paths.forEach((current, id) => {
      streets.removeDriver(current);
      const worthwhile =
        drivingSeconds(current, streets.secondsIfJoined) * (1 - WORTH_CHANGING);
      const better = findPath(homes[id], works[id], streets.secondsIfJoined, worthwhile);
      if (better) {
        paths[id] = better;
        settled = false;
      }
      streets.addDriver(paths[id]);
    });
  }
  return { streets, paths };
}
