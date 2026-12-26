import type { BusRoute } from '../../city/types';
import type { SimulationResult } from '../../simulation/types';
import {
  busAt,
  createTimetable,
  moveToTimetable,
  type BusPosition,
  type Timetable,
} from './busTimetable';
import type { RoadSide } from './roadSides';

// Buses are decoration, like cars: they show the routes and never affect the simulation.

interface Fleet {
  route: BusRoute;
  timetable: Timetable;
  /** How far each bus is into its round trip, in seconds. */
  buses: number[];
}

export interface BusMotion {
  /** Call when the routes or the traffic change. Buses keep their places where they can. */
  update(routes: readonly BusRoute[], traffic: SimulationResult['traffic']): void;
  step(seconds: number, onArrival?: (routeId: number, stopId: number) => void): void;
  visitBuses(visit: (bus: BusPosition, color: string) => void): void;
}

export function createBusMotion(sides: RoadSide[]): BusMotion {
  let fleets: Fleet[] = [];

  function updateFleet(route: BusRoute, traffic: SimulationResult['traffic']): Fleet {
    const timetable = createTimetable(route, sides, traffic);
    const { roundTripSeconds } = timetable;
    const old = fleets.find((fleet) => fleet.route.id === route.id);
    if (!old || !hasSamePath(old.route, route)) {
      const headway = roundTripSeconds / route.busCount;
      const buses = Array.from({ length: route.busCount }, (_, index) => index * headway);
      return { route, timetable, buses };
    }

    const buses = old.buses
      .slice(0, route.busCount)
      .map((seconds) => moveToTimetable(old.timetable, timetable, seconds));
    while (buses.length < route.busCount) {
      buses.push(middleOfLongestGap(buses, roundTripSeconds));
    }
    return { route, timetable, buses };
  }

  return {
    update(routes, traffic) {
      fleets = routes
        .filter((route) => route.intersectionIds.length > 1)
        .map((route) => updateFleet(route, traffic));
    },
    step(seconds, onArrival) {
      for (const { route, buses, timetable } of fleets) {
        const { arrivals, roundTripSeconds } = timetable;
        buses.forEach((time, index) => {
          buses[index] = (time + seconds) % roundTripSeconds;
          if (!onArrival) return;
          for (const arrival of arrivals) {
            const wait = (arrival.seconds - time + roundTripSeconds) % roundTripSeconds;
            if (wait > 0 && wait <= seconds) onArrival(route.id, arrival.stopId);
          }
        });
      }
    },
    visitBuses(visit) {
      for (const { route, timetable, buses } of fleets) {
        for (const seconds of buses) visit(busAt(timetable, seconds), route.color);
      }
    },
  };
}

function hasSamePath(a: BusRoute, b: BusRoute): boolean {
  return a.intersectionIds.join() === b.intersectionIds.join();
}

function middleOfLongestGap(buses: number[], roundTripSeconds: number): number {
  const sorted = buses.toSorted((a, b) => a - b);
  let longest = 0;
  let middle = 0;
  sorted.forEach((seconds, index) => {
    const next = sorted[index + 1] ?? sorted[0] + roundTripSeconds;
    if (next - seconds > longest) {
      longest = next - seconds;
      middle = (seconds + longest / 2) % roundTripSeconds;
    }
  });
  return middle;
}
