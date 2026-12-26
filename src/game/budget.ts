import type { BusRoute } from '../city/types';
import { dailyFares } from '../simulation/summary';
import {
  BUS_DOLLARS,
  BUS_DOLLARS_PER_DAY,
  CITY_DOLLARS_PER_DAY,
  STOP_DOLLARS,
} from '../simulation/tuning';
import type { SimulationResult } from '../simulation/types';

// What things cost to buy and to run. Stops are paid for once, and buses can be handed back for
// what they cost, so trying out bus counts is free but moving a line is not.

type Purchase = Pick<BusRoute, 'stopIds' | 'busCount'>;

const NOTHING: Purchase = { stopIds: [], busCount: 0 };

/** Dollars to go from one version of a line to another. Negative when money comes back. */
export function costOfChange(before: Purchase, after: Purchase): number {
  const newStops = after.stopIds.filter((id) => !before.stopIds.includes(id));
  return newStops.length * STOP_DOLLARS + (after.busCount - before.busCount) * BUS_DOLLARS;
}

export function costOfLine(line: Purchase): number {
  return costOfChange(NOTHING, line);
}

/** Dollars a day. */
export interface DailyBudget {
  fares: number;
  /** What running the buses costs, as a positive number. */
  buses: number;
  city: number;
  profit: number;
}

export function dailyBudget(
  simulation: SimulationResult,
  routes: readonly BusRoute[],
): DailyBudget {
  const fares = dailyFares(simulation);
  const busCount = routes.reduce((sum, route) => sum + route.busCount, 0);
  const buses = busCount * BUS_DOLLARS_PER_DAY;
  return { fares, buses, city: CITY_DOLLARS_PER_DAY, profit: fares - buses + CITY_DOLLARS_PER_DAY };
}

/** What a line's fares leave over each day after running its buses. */
export function dailyLineProfit(simulation: SimulationResult, { id, busCount }: BusRoute): number {
  return dailyFares(simulation, id) - busCount * BUS_DOLLARS_PER_DAY;
}
