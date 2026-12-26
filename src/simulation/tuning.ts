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

/** The player sets one fare for every line. Above the highest, almost nobody would ride. */
export const FARE_DOLLARS = { start: 2, min: 0, max: 6, step: 0.5 };


/** Meters per second. */
export const WALKING_SPEED = 1.4;
export const BUS_TOP_SPEED = 10;

export const SECONDS_PER_STOP = 10;

/** Nobody walks further than this at either end of a ride. */
export const MAX_WALK_METERS = 320;

/** Penalty for each minute of walking, on top of the time it takes. */
export const WALKING_DISCOMFORT = 0.3;

/** Penalty for changing buses, on top of the wait for the second one. The second ride is free. */
export const TRANSFER_DISCOMFORT = 1;

/** Commuters only consider this many places to change between each pair of lines. */
export const TRANSFERS_PER_LINE_PAIR = 2;

/** Seats that go by in this many minutes are the seats commuters compete for. */
export const RUSH_MINUTES = 15;
export const SEATS_PER_BUS = 20;

/** Penalty for each minute on board is strength * (riders / seats) ^ power. */
export const CROWDING = { strength: 2, power: 3 };

/** Penalty for each minute the bus loses to traffic. This is what bus lanes would fix. */
export const BUS_DELAY_UNRELIABILITY = 0.6;

// Money. Fares are up with the rest of the bus numbers.

/** Enough for one line across town with a few buses, and a little to spare. */
export const STARTING_DOLLARS = 700;
/** Paid once for each new stop. */
export const STOP_DOLLARS = 50;
/** Paid for each bus, and paid back when it is removed. */
export const BUS_DOLLARS = 100;
/** The third bus on a good line earns more than this, and the fourth usually doesn't. */
export const BUS_DOLLARS_PER_DAY = 20;
/** What the city chips in, so that a player in debt can always recover. */
export const CITY_DOLLARS_PER_DAY = 40;

// The day. Hours count up from the start of the day at 6 am, so 1 am is 25.

/** How many real seconds each part of the day lasts. The rushes get the most. */
export const DAY_PHASES = [
  { name: 'Morning rush', startHour: 6, endHour: 10, seconds: 45 },
  { name: 'Midday', startHour: 10, endHour: 15, seconds: 25 },
  { name: 'Evening rush', startHour: 15, endHour: 19, seconds: 45 },
  { name: 'Evening', startHour: 19, endHour: 22, seconds: 13 },
  { name: 'Night', startHour: 22, endHour: 30, seconds: 22 },
];

/** Every rider pays one fare a day. */
export const DAY_SECONDS = DAY_PHASES.reduce((sum, { seconds }) => sum + seconds, 0);

export const FAST_FORWARD_SPEED = 3;

/**
 * How much of the simulated rush is on the road: first heading to work, then heading home.
 * [1, 0] is exactly what the simulation worked out. Ends where it starts, 24 hours later.
 */
export const TRAFFIC_BY_HOUR = [
  { hour: 6, values: [0.15, 0.05] },
  { hour: 7.5, values: [1, 0] },
  { hour: 8.75, values: [1, 0] },
  { hour: 10, values: [0.3, 0.15] },
  { hour: 12.5, values: [0.25, 0.25] },
  { hour: 15, values: [0.15, 0.3] },
  { hour: 16.5, values: [0, 1] },
  { hour: 17.75, values: [0, 1] },
  { hour: 19, values: [0.1, 0.35] },
  { hour: 22, values: [0.05, 0.08] },
  { hour: 28, values: [0.02, 0.02] },
  { hour: 30, values: [0.15, 0.05] },
];

// Settling: commuters reconsider one at a time until nobody finds anything better.

/** Commuters only change their mind to save at least this share, so near-ties don't flip. */
export const WORTH_CHANGING = 0.01;

/** Gives up on settling after everyone has reconsidered this many times. */
export const MAX_ROUNDS = 20;

// Parking, and what gets built when it empties. Every lot starts full.

/** Lot area for each driver's car. Raise it to empty the lots with fewer bus riders. */
export const PARKING_METERS2_PER_SPACE = 120;

/** About two blocks. Nobody parks further from work than this. */
export const MAX_PARKING_WALK_METERS = 220;

/** A lot that stays empty this long is built on. Half a day is an evening rush and a night. */
export const EMPTY_DAYS_BEFORE_BUILDING = 0.5;

/** One at a time, so the player can see what each new building does to the city. */
export const LOTS_BUILT_PER_NIGHT = 1;
