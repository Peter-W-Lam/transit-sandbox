// Every number worth adjusting by playing lives here.

/** Meters per second on an empty street. Streets with more than two car lanes are arterials. */
export const FREE_SPEED = { local: 9, arterial: 13 };

/** Seconds lost at each turn. Also stops drivers zigzagging through the grid for no reason. */
export const TURN_SECONDS = 4;
