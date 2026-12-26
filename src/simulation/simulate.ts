import { changeRiders, createBusLine, createBusTimes, createRideFinder, type Ride } from './busLines';
import { findBetterPath, settle, settleDrivers } from './driving';
import { backwardLane, forwardLane, laneToStep } from './roadNetwork';
import { findBestRide, scoreDrive } from './scoring';
import { createStreets } from './streets';
import { FARE_DOLLARS, WORTH_CHANGING } from './tuning';
import type { BusRide, Simulate, Trip } from './types';

/**
 * Finds a steady state: everyone takes the option that suits them best, given the traffic and
 * the crowding that everyone else makes.
 */
export const simulate: Simulate = (city, commuters, routes, fare = FARE_DOLLARS.start) => {
  const { network, findPath, addresses, settledPaths } = settleDrivers(city, commuters);
  const streets = createStreets(city, network);
  const buses = createBusTimes(network, streets);
  const lines = routes.flatMap((route) => createBusLine(city, route) ?? []);

  // Everyone starts out driving, which is where a city without buses settles.
  const paths = [...settledPaths];
  paths.forEach(streets.addDriver);
  const chosenRides = commuters.map((): Ride | null => null);
  const findRides = createRideFinder(lines);
  const availableRides = addresses.map(({ homePoint, workPoint }) =>
    findRides(homePoint, workPoint),
  );

  const leave = (id: number) => {
    const ride = chosenRides[id];
    if (ride) changeRiders(ride, -1);
    else streets.removeDriver(paths[id]);
  };
  const join = (id: number) => {
    const ride = chosenRides[id];
    if (ride) changeRiders(ride, 1);
    else streets.addDriver(paths[id]);
  };
  const scoreDriving = (id: number) =>
    scoreDrive(commuters[id], paths[id], city.lots[commuters[id].workLotId], network, streets);
  const scoreBestRide = (id: number, rides: readonly Ride[]) =>
    findBestRide(commuters[id], rides, buses, fare);

  /** Returns whether the commuter changed how they get to work. */
  function reconsider(id: number): boolean {
    const currentRide = chosenRides[id];
    const betterPath = findBetterPath(findPath, addresses[id], paths[id], streets);
    if (betterPath) paths[id] = betterPath;

    const drive = scoreDriving(id);
    const ride = scoreBestRide(id, availableRides[id]);
    const current = currentRide ? scoreBestRide(id, [currentRide])! : drive;
    const best = ride && ride.total < drive.total ? ride : drive;
    if (best.total < current.total * (1 - WORTH_CHANGING)) {
      chosenRides[id] = best === ride ? ride.ride : null;
      return true;
    }
    return betterPath !== null && !currentRide;
  }

  if (lines.length > 0) {
    settle(commuters.length, (id) => {
      leave(id);
      const changed = reconsider(id);
      join(id);
      return changed;
    });
  }

  const trips = commuters.map((_, id): Trip => {
    const chosenRide = chosenRides[id];
    leave(id);
    const drive = scoreDriving(id);
    const ride = scoreBestRide(id, chosenRide ? [chosenRide] : availableRides[id]);
    join(id);
    return {
      mode: chosenRide ? 'bus' : 'car',
      ride: chosenRide && describeRide(chosenRide),
      minutes: (chosenRide && ride ? ride : drive).minutes,
      drivingPath: paths[id].lanes.map(laneToStep),
      carScore: drive.scores,
      busScore: ride?.scores ?? null,
    };
  });
  return {
    fare,
    traffic: city.segments.map(({ id }) => ({
      forward: streets.traffic(forwardLane(id)),
      backward: streets.traffic(backwardLane(id)),
    })),
    trips,
  };
};

function describeRide({ legs }: Ride): BusRide {
  return legs.map(({ line, run, from, to }) => ({
    routeId: line.routeId,
    fromStopId: run.intersectionIds[from],
    toStopId: run.intersectionIds[to],
  })) as BusRide;
}
