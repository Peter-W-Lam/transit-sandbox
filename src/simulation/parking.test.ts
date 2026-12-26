import { describe, expect, it } from 'vitest';
import { generateCity } from '../city/generateCity';
import { generateCommuters } from '../city/generateCommuters';
import type { City, Commuter } from '../city/types';
import { buildOnParking } from '../game/growth';
import { findParking, spacesIn, trackEmptyLots, type Parking } from './parking';
import type { SimulationResult, Trip } from './types';

const city = generateCity();
const commuters = generateCommuters(city);

/** Everyone drives, apart from the commuters picked out to ride the bus. */
function parkingWith(
  isRider: (commuter: Commuter) => boolean,
  inCity: City = city,
  people: readonly Commuter[] = commuters,
): Parking {
  const trips = people.map((commuter) => ({ mode: isRider(commuter) ? 'bus' : 'car' }) as Trip);
  return findParking(inCity, people, { trips } as SimulationResult);
}

const total = (parking: Parking, key: 'cars' | 'spaces') =>
  [...parking.values()].reduce((sum, lot) => sum + lot[key], 0);

/** The workplace with the most commuters, which is a tower in the middle of downtown. */
const busiest = commuters
  .map(({ workLotId }) => workLotId)
  .sort(
    (a, b) =>
      commuters.filter((commuter) => commuter.workLotId === b).length -
      commuters.filter((commuter) => commuter.workLotId === a).length,
  )[0];
const worksAtBusiest = ({ workLotId }: Commuter) => workLotId === busiest;

describe('parking', () => {
  it('is full in every lot while everyone drives', () => {
    const parking = parkingWith(() => false);
    expect(parking.size).toBe(city.lots.filter((lot) => lot.use === 'parking').length);
    for (const [lotId, { spaces, cars }] of parking) {
      expect(spaces).toBe(spacesIn(city.lots[lotId]));
      expect(spaces).toBeGreaterThan(5);
      expect(cars).toBe(spaces);
    }
  });

  it('loses one car for every bus rider', () => {
    const riders = commuters.filter(worksAtBusiest).length;
    const parking = parkingWith(worksAtBusiest);
    expect(riders).toBeGreaterThan(20);
    expect(total(parking, 'cars')).toBe(total(parking, 'spaces') - riders);
  });

  it('empties one lot at a time instead of thinning them all', () => {
    const parking = parkingWith(worksAtBusiest);
    const lots = [...parking.values()];
    expect(lots.filter(({ cars }) => cars === 0).length).toBeGreaterThan(0);
    expect(lots.filter(({ cars, spaces }) => cars > 0 && cars < spaces).length).toBeLessThanOrEqual(1);
  });

  it('only empties lots within a short walk of where the riders work', () => {
    const { rect } = city.lots[busiest];
    for (const [lotId, { cars, spaces }] of parkingWith(worksAtBusiest)) {
      const lot = city.lots[lotId].rect;
      const blocksAway = (Math.abs(lot.x - rect.x) + Math.abs(lot.y - rect.y)) / 100;
      if (blocksAway > 3) expect(cars).toBe(spaces);
    }
  });

  it('empties most lots once nobody drives, but not the ones with too few jobs in reach', () => {
    const lots = [...parkingWith(() => true).values()];
    const empty = lots.filter(({ cars }) => cars === 0).length;
    expect(empty).toBeGreaterThan(lots.length * 0.7);
    expect(empty).toBeLessThan(lots.length);
  });
});

describe('parking after a lot is built on', () => {
  const emptied = [...parkingWith(worksAtBusiest)].find(([, { cars }]) => cars === 0)![0];
  const grown = buildOnParking(city, commuters, [emptied]);
  const isNew = ({ id }: Commuter) => id >= commuters.length;
  const afterGrowth = (isRider: (commuter: Commuter) => boolean) =>
    parkingWith(isRider, grown.city, grown.commuters);

  it('no longer counts the lot', () => {
    const parking = afterGrowth(() => false);
    expect(parking.has(emptied)).toBe(false);
    expect(parking.size).toBe(parkingWith(() => false).size - 1);
  });

  it('keeps the other lots full when the riders go back to driving', () => {
    for (const { cars, spaces } of afterGrowth(() => false).values()) expect(cars).toBe(spaces);
  });

  it('uses up the spaces that the first riders freed', () => {
    const riders = commuters.filter(worksAtBusiest).length;
    const parking = afterGrowth((commuter) => worksAtBusiest(commuter) || isNew(commuter));
    const freed = total(parking, 'spaces') - total(parking, 'cars');
    expect(freed).toBe(riders - spacesIn(city.lots[emptied]));
  });

  it('takes a space back for everyone who drives to the new building', () => {
    const newDrivers = grown.newCommuterIds.length;
    const parking = afterGrowth(worksAtBusiest);
    const freed = total(parking, 'spaces') - total(parking, 'cars');
    const riders = commuters.filter(worksAtBusiest).length;
    expect(newDrivers).toBeGreaterThan(0);
    expect(freed).toBe(Math.max(0, riders - spacesIn(city.lots[emptied]) - newDrivers));
  });
});

describe('empty lots', () => {
  const lot = (cars: number) => ({ spaces: 10, cars });

  it('remember when they emptied for as long as they stay empty', () => {
    const first = trackEmptyLots(new Map([[1, lot(0)], [2, lot(4)]]), new Map(), 0.25);
    expect([...first]).toEqual([[1, 0.25]]);

    const later = trackEmptyLots(new Map([[1, lot(0)], [2, lot(0)]]), first, 0.75);
    expect([...later]).toEqual([[1, 0.25], [2, 0.75]]);
  });

  it('start over when cars come back', () => {
    const first = trackEmptyLots(new Map([[1, lot(0)]]), new Map(), 0.25);
    const refilled = trackEmptyLots(new Map([[1, lot(3)]]), first, 0.5);
    expect(refilled.size).toBe(0);
    expect([...trackEmptyLots(new Map([[1, lot(0)]]), refilled, 2)]).toEqual([[1, 2]]);
  });
});
