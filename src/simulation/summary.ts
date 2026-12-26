import type { BusRide, SimulationResult } from './types';

// The simulation's results boiled down to the numbers a player cares about.

export interface CitySummary {
  riders: number;
  /** Riders who change buses on the way. */
  transfers: number;
  /** Door to door, for drivers and riders alike. */
  averageMinutes: number;
  jammedStreets: number;
}

export function summarize(result: SimulationResult): CitySummary {
  const { trips, traffic } = result;
  const totalMinutes = trips.reduce((sum, { minutes }) => sum + minutes, 0);
  return {
    riders: countRiders(result),
    transfers: trips.filter(({ ride }) => ride?.length === 2).length,
    averageMinutes: trips.length > 0 ? totalMinutes / trips.length : 0,
    // A street is jammed when either side has more cars than it has room for.
    jammedStreets: traffic.filter(
      ({ forward, backward }) => Math.max(forward.congestion, backward.congestion) > 1,
    ).length,
  };
}

/** Riders in the whole city, or on one line. People who change buses count on both lines. */
export function countRiders({ trips }: SimulationResult, routeId?: number): number {
  return trips.filter(({ ride }) => ride && (routeId === undefined || usesLine(ride, routeId)))
    .length;
}

export function usesLine(ride: BusRide, routeId: number): boolean {
  return ride.some((leg) => leg.routeId === routeId);
}

/** Dollars a day from the whole city, or one line's part. Two lines split a transfer's fare. */
export function dailyFares({ trips, fare }: SimulationResult, routeId?: number): number {
  return trips.reduce((sum, { ride }) => {
    if (!ride || (routeId !== undefined && !usesLine(ride, routeId))) return sum;
    return sum + (routeId === undefined ? fare : fare / ride.length);
  }, 0);
}
