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
