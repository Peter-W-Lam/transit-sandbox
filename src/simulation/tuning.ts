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

// Settling: commuters reconsider one at a time until nobody finds anything better.

/** Commuters only change their mind to save at least this share, so near-ties don't flip. */
export const WORTH_CHANGING = 0.01;

/** Gives up on settling after everyone has reconsidered this many times. */
export const MAX_ROUNDS = 20;
