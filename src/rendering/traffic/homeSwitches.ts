import type { SimulationResult } from '../../simulation/types';

/** A commuter who changed how they get to work. */
export interface HomeSwitch {
  commuterId: number;
  /** The line they ride now. Null if they went back to driving. */
  routeId: number | null;
  /** Where they get on the bus, or used to. */
  stopId: number;
}

/** Everyone who started riding a line, moved to another one, or gave up on the bus. */
export function findSwitches(before: SimulationResult, after: SimulationResult): HomeSwitch[] {
  return after.trips.flatMap(({ ride }, commuterId) => {
    const oldRide = before.trips[commuterId].ride;
    const stopId = (ride ?? oldRide)?.fromStopId;
    if (stopId === undefined || ride?.routeId === oldRide?.routeId) return [];
    return [{ commuterId, routeId: ride?.routeId ?? null, stopId }];
  });
}
