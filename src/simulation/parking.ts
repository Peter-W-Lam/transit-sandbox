import { floorArea } from '../city/generateCity';
import type { City, Commuter, Lot } from '../city/types';
import { MAX_PARKING_WALK_METERS, PARKING_METERS2_PER_SPACE } from './tuning';
import type { SimulationResult } from './types';

/** How full one parking lot is at rush hour. */
export interface ParkedCars {
  spaces: number;
  cars: number;
}

/** By the id of each parking lot. */
export type Parking = ReadonlyMap<number, ParkedCars>;

/**
 * Every lot is full while everyone drives. Each bus rider frees one space near work, and the
 * freed spaces gather in one lot at a time instead of thinning every lot a little, starting
 * where the most jobs are, because that land is worth the most.
 *
 * Lots that were built on stay in the count. The spaces they had are gone for good, and so is
 * one more for each person who drives to the new building. Those are taken out first, so cutting
 * a bus line refills the remaining lots.
 */
export function findParking(
  city: City,
  commuters: readonly Commuter[],
  { trips }: SimulationResult,
): Parking {
  /** Spaces that riders no longer need, by the lot they work on. */
  const freed = new Map<number, number>();
  /** Drivers to buildings that have no parking of their own, by the lot they work on. */
  const added = new Map<number, number>();
  for (const { id, workLotId } of commuters) {
    const isDriving = trips[id].mode === 'car';
    const isNewBuilding = city.lots[workLotId].wasParking === true;
    if (isNewBuilding && isDriving) added.set(workLotId, (added.get(workLotId) ?? 0) + 1);
    if (!isNewBuilding && !isDriving) freed.set(workLotId, (freed.get(workLotId) ?? 0) + 1);
  }

  const jobs = city.lots.filter((lot) => lot.use === 'jobs');
  const jobsNear = (lot: Lot) =>
    jobs.reduce((sum, job) => sum + (walkBetween(lot, job) <= MAX_PARKING_WALK_METERS ? floorArea(job) : 0), 0);
  const lots = city.lots
    .filter((lot) => lot.use === 'parking' || lot.wasParking)
    .map((lot) => ({ lot, jobsNear: jobsNear(lot) }))
    .sort(
      (a, b) =>
        Number(b.lot.wasParking ?? false) - Number(a.lot.wasParking ?? false) ||
        b.jobsNear - a.jobsNear ||
        a.lot.id - b.lot.id,
    );

  const parking = new Map<number, ParkedCars>();
  for (const { lot } of lots) {
    const spaces = spacesIn(lot);
    let cars = spaces + (added.get(lot.id) ?? 0);
    const nearby = [...freed.keys()]
      .map((workLotId) => ({ workLotId, meters: walkBetween(lot, city.lots[workLotId]) }))
      .filter(({ meters }) => meters <= MAX_PARKING_WALK_METERS)
      .sort((a, b) => a.meters - b.meters || a.workLotId - b.workLotId);
    for (const { workLotId } of nearby) {
      const moved = Math.min(cars, freed.get(workLotId)!);
      cars -= moved;
      freed.set(workLotId, freed.get(workLotId)! - moved);
    }
    if (lot.use === 'parking') parking.set(lot.id, { spaces, cars });
  }
  return parking;
}

export function spacesIn({ rect }: Lot): number {
  return Math.round((rect.width * rect.height) / PARKING_METERS2_PER_SPACE);
}

/** Between the middles of two lots, along the streets. */
function walkBetween(from: Lot, to: Lot): number {
  return (
    Math.abs(from.rect.x + from.rect.width / 2 - to.rect.x - to.rect.width / 2) +
    Math.abs(from.rect.y + from.rect.height / 2 - to.rect.y - to.rect.height / 2)
  );
}

/**
 * When each empty lot emptied, in days since the game started. Lots that were already empty
 * keep their time, and lots with cars in them again drop out.
 */
export function trackEmptyLots(
  parking: Parking,
  emptySince: ReadonlyMap<number, number>,
  days: number,
): ReadonlyMap<number, number> {
  const stillEmpty = new Map<number, number>();
  for (const [lotId, { cars }] of parking) {
    if (cars === 0) stillEmpty.set(lotId, emptySince.get(lotId) ?? days);
  }
  return stillEmpty;
}
