import type { BuildingKind, FactorScores } from '../city/types';

// Every number worth adjusting by playing lives here.

// Driving

/** Meters per second on an empty street. Streets with more than two car lanes are arterials. */
export const FREE_SPEED = { local: 9, arterial: 13 };

/** Seconds lost at each turn. Also stops drivers zigzagging through the grid for no reason. */
export const TURN_SECONDS = 4;

// Congestion

/** Each simulated commuter stands for this many cars. Raise it to jam the whole city harder. */
export const CARS_PER_COMMUTER = 1;

/** Road length one queued car takes up. A street is full when its lanes are packed this tightly. */
export const METERS_PER_CAR = 8;

/**
 * Travel time on a street is multiplied by 1 + strength * congestion ^ power. A higher power
 * keeps half-full streets quick and makes full ones much slower.
 */
export const SLOWDOWN = { strength: 2, power: 3 };

// Choosing between car and bus. Each factor is measured in minutes, or dollars for cost, then
// multiplied by its weight here and by the commuter's own weight. The lower total wins.

export const FACTOR_WEIGHTS: FactorScores = { time: 1, cost: 1, comfort: 1, reliability: 1 };

// Car: cost is fuel and parking. Comfort and reliability only suffer in traffic.

export const FUEL_DOLLARS_PER_KM = 0.2;

/** Depends on where the job is, since land downtown is worth more. */
export const PARKING_DOLLARS: Record<BuildingKind, number> = {
  tower: 6,
  midrise: 4,
  townhouse: 0,
  house: 0,
};

/** Finding a space and walking from it. */
export const PARKING_MINUTES = 1.5;

/** Penalty for each minute lost to traffic. */
export const CAR_DELAY = { discomfort: 0.2, unreliability: 0.2 };

// Bus: time is walking, waiting and riding.

export const FARE_DOLLARS = 2;

/** Meters per second. */
export const WALKING_SPEED = 1.4;
export const BUS_TOP_SPEED = 10;

export const SECONDS_PER_STOP = 10;

/** Nobody walks further than this at either end of a ride. */
export const MAX_WALK_METERS = 320;

/** Penalty for each minute of walking, on top of the time it takes. */
export const WALKING_DISCOMFORT = 0.3;

/** Seats that go by in this many minutes are the seats commuters compete for. */
export const RUSH_MINUTES = 15;
export const SEATS_PER_BUS = 20;

/** Penalty for each minute on board is strength * (riders / seats) ^ power. */
export const CROWDING = { strength: 2, power: 3 };

/** Penalty for each minute the bus loses to traffic. This is what bus lanes would fix. */
export const BUS_DELAY_UNRELIABILITY = 0.6;

// Settling: commuters reconsider one at a time until nobody finds anything better.

/** Commuters only change their mind to save at least this share, so near-ties don't flip. */
export const WORTH_CHANGING = 0.01;

/** Gives up on settling after everyone has reconsidered this many times. */
export const MAX_ROUNDS = 20;
