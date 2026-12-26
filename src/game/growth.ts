import { createBuilding, floorArea } from '../city/generateCity';
import { randomWeights } from '../city/generateCommuters';
import { createRandom } from '../city/random';
import type { BuildingKind, City, Commuter, Lot } from '../city/types';

export interface Growth {
  city: City;
  commuters: Commuter[];
  /** The people who work in the new buildings. */
  newCommuterIds: number[];
}

/** Whether the city may build here. Always, until the player gets a say in what is built. */
export function mayBuildOn(_lot: Lot): boolean {
  return true;
}

/**
 * Puts a building like its neighbors on each of these parking lots. The new buildings hire as
 * many people for their size as the rest of the city does, who move into homes all over town
 * that had no commuter before. Nothing else about the city changes, and ids stay the same.
 */
export function buildOnParking(
  city: City,
  commuters: readonly Commuter[],
  lotIds: readonly number[],
): Growth {
  const jobsFloorArea = city.lots.reduce(
    (sum, lot) => sum + (lot.use === 'jobs' ? floorArea(lot) : 0),
    0,
  );
  const jobsPerFloorArea = jobsFloorArea > 0 ? commuters.length / jobsFloorArea : 0;
  const takenHomes = new Set(commuters.map(({ homeLotId }) => homeLotId));
  const freeHomes = city.lots.filter((lot) => lot.use === 'homes' && !takenHomes.has(lot.id));

  const lots = [...city.lots];
  const grown = [...commuters];
  const newCommuterIds: number[] = [];
  for (const lotId of lotIds) {
    const lot = lots[lotId];
    if (lot.use !== 'parking') throw new Error(`Lot ${lotId} is not a parking lot`);
    // Seeded by what is being built, so the same game always grows the same way.
    const random = createRandom(lotId * 7919 + grown.length);
    const building = createBuilding(kindAround(city, lot), lot, random);
    lots[lotId] = { ...lot, use: 'jobs', building, wasParking: true };

    const jobs = Math.ceil(floorArea(lots[lotId]) * jobsPerFloorArea);
    for (let job = 0; job < jobs && freeHomes.length > 0; job++) {
      const [home] = freeHomes.splice(random.integer(0, freeHomes.length - 1), 1);
      const id = grown.length;
      grown.push({ id, homeLotId: home.id, workLotId: lotId, weights: randomWeights(random) });
      newCommuterIds.push(id);
    }
  }
  return { city: { ...city, lots }, commuters: grown, newCommuterIds };
}

/** Each block was built as one kind of building. Mid-rise if the whole block is parking. */
function kindAround(city: City, { blockId }: Lot): BuildingKind {
  for (const lotId of city.blocks[blockId].lotIds) {
    const { building } = city.lots[lotId];
    if (building) return building.kind;
  }
  return 'midrise';
}
