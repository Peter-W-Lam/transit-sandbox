// Money. Fares are with the rest of the bus numbers, in bus.ts.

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
