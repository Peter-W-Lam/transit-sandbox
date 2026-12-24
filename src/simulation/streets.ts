import type { City } from '../city/types';
import type { DrivingPath } from './drivingPaths';
import type { RoadNetwork } from './roadNetwork';
import { CARS_PER_COMMUTER, METERS_PER_CAR, SLOWDOWN } from './tuning';
import type { LaneTraffic } from './types';

/** How many cars are on each lane right now, and how slow that makes it. */
export interface Streets {
  /** Seconds to drive the whole of each lane in today's traffic. */
  seconds: Float64Array;
  /** The same, as it would be for one more commuter who chose to drive there. */
  secondsIfJoined: Float64Array;
  /** The same, with no traffic at all. */
  emptySeconds: Float64Array;
  addDriver(path: DrivingPath): void;
  removeDriver(path: DrivingPath): void;
  traffic(lane: number): LaneTraffic;
}

export function createStreets(city: City, network: RoadNetwork): Streets {
  const { laneCount, length, freeSpeed } = network;
  const cars = new Float64Array(laneCount);
  const capacity = Float64Array.from(
    length,
    (meters, lane) => ((city.segments[lane >> 1].carLanes / 2) * meters) / METERS_PER_CAR,
  );
  const emptySeconds = Float64Array.from(length, (meters, lane) => meters / freeSpeed[lane]);
  const seconds = new Float64Array(laneCount);
  const secondsIfJoined = new Float64Array(laneCount);

  const secondsWith = (lane: number, carCount: number) =>
    emptySeconds[lane] *
    (1 + SLOWDOWN.strength * (carCount / capacity[lane]) ** SLOWDOWN.power);

  function changeCars(lane: number, change: number): void {
    cars[lane] += change;
    seconds[lane] = secondsWith(lane, cars[lane]);
    secondsIfJoined[lane] = secondsWith(lane, cars[lane] + CARS_PER_COMMUTER);
  }
  for (let lane = 0; lane < laneCount; lane++) changeCars(lane, 0);

  return {
    seconds,
    secondsIfJoined,
    emptySeconds,
    addDriver({ lanes }) {
      for (const lane of lanes) changeCars(lane, CARS_PER_COMMUTER);
    },
    removeDriver({ lanes }) {
      for (const lane of lanes) changeCars(lane, -CARS_PER_COMMUTER);
    },
    traffic: (lane) => ({
      cars: cars[lane],
      congestion: cars[lane] / capacity[lane],
      speed: length[lane] / seconds[lane],
    }),
  };
}
