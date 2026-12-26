import type { SimulationResult } from '../../simulation/types';

/** A commuter who changed how they get to work. */
export interface HomeSwitch {
  commuterId: number;
  /** The line they get on near home. Null if they went back to driving. */
  routeId: number | null;
  /** Where they get on the bus, or used to. */
  stopId: number;
}

/**
 * Everyone who started riding a line, moved to another one, or gave up on the bus. People who
 * only just arrived in the city count if they ride.
 */
export function findSwitches(before: SimulationResult, after: SimulationResult): HomeSwitch[] {
  return after.trips.flatMap(({ ride }, commuterId) => {
    const oldLeg = before.trips[commuterId]?.ride?.[0];
    const leg = ride?.[0];
    const stopId = (leg ?? oldLeg)?.fromStopId;
    if (stopId === undefined || leg?.routeId === oldLeg?.routeId) return [];
    return [{ commuterId, routeId: leg?.routeId ?? null, stopId }];
  });
}
