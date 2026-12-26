import type { SimulationResult } from './types';

// The simulation's results boiled down to the numbers a player cares about.

export interface CitySummary {
  riders: number;
  /** Door to door, for drivers and riders alike. */
  averageMinutes: number;
  jammedStreets: number;
}

export function summarize(result: SimulationResult): CitySummary {
  const { trips, traffic } = result;
  const totalMinutes = trips.reduce((sum, { minutes }) => sum + minutes, 0);
  return {
    riders: countRiders(result),
    averageMinutes: trips.length > 0 ? totalMinutes / trips.length : 0,
    // A street is jammed when either side has more cars than it has room for.
    jammedStreets: traffic.filter(
      ({ forward, backward }) => Math.max(forward.congestion, backward.congestion) > 1,
    ).length,
  };
}

/** Riders in the whole city, or on one line. */
export function countRiders({ trips }: SimulationResult, routeId?: number): number {
  return trips.filter(({ ride }) => ride && (routeId === undefined || ride.routeId === routeId))
    .length;
}

/** Dollars a day from the whole city, or from one line. */
export function dailyFares(result: SimulationResult, routeId?: number): number {
  return countRiders(result, routeId) * result.fare;
}
