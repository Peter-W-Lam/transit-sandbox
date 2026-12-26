// Parking, and what gets built when it empties. Every lot starts full.

/** Lot area for each driver's car. Raise it to empty the lots with fewer bus riders. */
export const PARKING_METERS2_PER_SPACE = 120;

/** About two blocks. Nobody parks further from work than this. */
export const MAX_PARKING_WALK_METERS = 220;

/** A lot that stays empty this long is built on. Half a day is an evening rush and a night. */
export const EMPTY_DAYS_BEFORE_BUILDING = 0.5;

/** One at a time, so the player can see what each new building does to the city. */
export const LOTS_BUILT_PER_NIGHT = 1;
