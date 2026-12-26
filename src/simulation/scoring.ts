import type { Commuter, FactorScores, Lot } from '../city/types';
import { seatsPassing, type BusLine, type BusTimes, type Ride } from './busLines';
import { drivingSeconds, sumAlong, type DrivingPath } from './drivingPaths';
import type { RoadNetwork } from './roadNetwork';
import type { Streets } from './streets';
import {
  BUS_DELAY_UNRELIABILITY,
  CAR_DELAY,
  CARS_PER_COMMUTER,
  CROWDING,
  FACTOR_WEIGHTS,
  FUEL_DOLLARS_PER_KM,
  PARKING_DOLLARS,
  PARKING_MINUTES,
  SECONDS_PER_STOP,
  WALKING_DISCOMFORT,
  WALKING_SPEED,
} from './tuning';

/** A way to get to work, as one commuter sees it. */
export interface Option {
  minutes: number;
  /** Already weighted, so these add up to the total. */
  scores: FactorScores;
  /** The option with the lowest total wins. */
  total: number;
}

export interface RideOption extends Option {
  ride: Ride;
}

function weigh(commuter: Commuter, minutes: number, factors: FactorScores): Option {
  const { weights } = commuter;
  const scores: FactorScores = {
    time: factors.time * FACTOR_WEIGHTS.time * weights.time,
    cost: factors.cost * FACTOR_WEIGHTS.cost * weights.cost,
    comfort: factors.comfort * FACTOR_WEIGHTS.comfort * weights.comfort,
    reliability: factors.reliability * FACTOR_WEIGHTS.reliability * weights.reliability,
  };
  const total = scores.time + scores.cost + scores.comfort + scores.reliability;
  return { minutes, scores, total };
}

/** Assumes the commuter isn't on the road yet, and counts the car they would add. */
export function scoreDrive(
  commuter: Commuter,
  path: DrivingPath,
  workplace: Lot,
  network: RoadNetwork,
  streets: Streets,
): Option {
  const { secondsIfJoined, emptySeconds } = streets;
  const minutes = drivingSeconds(path, secondsIfJoined) / 60 + PARKING_MINUTES;
  const delay = (sumAlong(path, secondsIfJoined) - sumAlong(path, emptySeconds)) / 60;
  const fuel = (sumAlong(path, network.length) / 1000) * FUEL_DOLLARS_PER_KM;
  const parking = workplace.building ? PARKING_DOLLARS[workplace.building.kind] : 0;
  return weigh(commuter, minutes, {
    time: minutes,
    cost: fuel + parking,
    comfort: delay * CAR_DELAY.discomfort,
    reliability: delay * CAR_DELAY.unreliability,
  });
}

/** Assumes the commuter isn't on a bus yet, and counts the space they would take up. */
export function findBestRide(
  commuter: Commuter,
  rides: readonly Ride[],
  buses: BusTimes,
  fare: number,
): RideOption | null {
  let best: RideOption | null = null;
  // Rides on the same line come one after another, so only the last line's headway is needed.
  let line: BusLine | null = null;
  let headway = 0;
  for (const ride of rides) {
    if (ride.line !== line) {
      line = ride.line;
      headway = buses.headway(line);
    }
    const option = scoreRide(commuter, ride, headway, buses, fare);
    if (!best || option.total < best.total) best = { ...option, ride };
  }
  return best;
}

function scoreRide(
  commuter: Commuter,
  ride: Ride,
  headway: number,
  buses: BusTimes,
  fare: number,
): Option {
  const { run, from, to, stopsBetween, walkMeters } = ride;
  const seats = seatsPassing(headway);
  let ridingSeconds = stopsBetween * SECONDS_PER_STOP;
  let delay = 0;
  let crowding = 0;
  for (let leg = from; leg < to; leg++) {
    const lane = run.lanes[leg];
    const seconds = buses.laneSeconds(lane);
    const load = (run.riders[leg] + CARS_PER_COMMUTER) / seats;
    ridingSeconds += seconds;
    delay += buses.laneDelay(lane);
    crowding += seconds * CROWDING.strength * load ** CROWDING.power;
  }
  const walkMinutes = walkMeters / WALKING_SPEED / 60;
  const minutes = walkMinutes + (headway / 2 + ridingSeconds) / 60;
  return weigh(commuter, minutes, {
    time: minutes,
    cost: fare,
    comfort: walkMinutes * WALKING_DISCOMFORT + crowding / 60,
    reliability: (delay / 60) * BUS_DELAY_UNRELIABILITY,
  });
}
