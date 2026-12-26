import type { BusRoute, City, Commuter, FactorScores } from '../city/types';

export type Mode = 'car' | 'bus';

/** 'forward' runs from the segment's `from` intersection to its `to`: east or south. */
export type Direction = 'forward' | 'backward';

export interface PathStep {
  segmentId: number;
  direction: Direction;
}

/** Traffic on one side of a street. */
export interface LaneTraffic {
  cars: number;
  /** Cars divided by capacity. 0 is empty and 1 is full; it can go above 1. */
  congestion: number;
  /** Meters per second after slowing for congestion. */
  speed: number;
}

/** A ride on one bus line, and the intersections where the commuter gets on and off. */
export interface BusLeg {
  routeId: number;
  fromStopId: number;
  toStopId: number;
}

/** How a commuter gets to work by bus: one leg, or two if they change lines on the way. */
export type BusRide = [BusLeg] | [BusLeg, BusLeg];

export interface Trip {
  mode: Mode;
  /** Null for drivers. */
  ride: BusRide | null;
  minutes: number;
  /** Kept for bus riders too, to show the drive they avoided. */
  drivingPath: PathStep[];
  /** Null until mode choice exists. */
  carScore: FactorScores | null;
  /** Null when no bus route works for this commuter. */
  busScore: FactorScores | null;
}

export interface SimulationResult {
  /** Dollars each bus rider pays. */
  fare: number;
  /** Indexed by segment id. */
  traffic: Record<Direction, LaneTraffic>[];
  /** Indexed by commuter id. */
  trips: Trip[];
}

/** Must be pure: the same inputs always give the same result. */
export type Simulate = (
  city: City,
  commuters: readonly Commuter[],
  routes: readonly BusRoute[],
  /** Dollars. The usual starting fare if left out. */
  fare?: number,
) => SimulationResult;
