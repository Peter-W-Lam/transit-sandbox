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
