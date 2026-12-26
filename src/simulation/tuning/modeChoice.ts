import type { BuildingKind, FactorScores } from '../../city/types';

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

// Settling: commuters reconsider one at a time until nobody finds anything better.

/** Commuters only change their mind to save at least this share, so near-ties don't flip. */
export const WORTH_CHANGING = 0.01;

/** Gives up on settling after everyone has reconsidered this many times. */
export const MAX_ROUNDS = 20;
