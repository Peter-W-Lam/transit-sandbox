import { describe, expect, it } from 'vitest';
import { generateCity } from '../city/generateCity';
import { generateCommuters } from '../city/generateCommuters';
import type { BusRoute } from '../city/types';
import { simulate } from './simulate';
import { countRiders, dailyFares, summarize } from './summary';
import { FARE_DOLLARS } from './tuning';

const city = generateCity();
const commuters = generateCommuters(city);

function line(id: number, intersectionIds: number[]): BusRoute {
  const stopIds = intersectionIds.filter((_, index) => index % 2 === 0);
  return { id, color: '#000000', intersectionIds, stopIds, busCount: 4 };
}

const eleven = Array.from({ length: 11 }, (_, index) => index);
const acrossTown = line(3, eleven.map((column) => 5 * 11 + column));
const downTown = line(8, eleven.map((row) => row * 11 + 5));

const before = simulate(city, commuters, []);
const after = simulate(city, commuters, [acrossTown, downTown]);

describe('trips', () => {
  it('say which line and stops each bus rider uses, and nothing for drivers', () => {
    for (const { mode, ride } of after.trips) {
      expect(ride !== null).toBe(mode === 'bus');
      if (!ride) continue;
      const { stopIds } = ride.routeId === acrossTown.id ? acrossTown : downTown;
      expect(stopIds).toContain(ride.fromStopId);
      expect(stopIds).toContain(ride.toStopId);
      expect(ride.fromStopId).not.toBe(ride.toStopId);
    }
  });
});

describe('city summary', () => {
  it('counts every rider on exactly one line', () => {
    const onEachLine = [acrossTown, downTown].map(({ id }) => countRiders(after, id));
    expect(Math.min(...onEachLine)).toBeGreaterThan(0);
    expect(onEachLine[0] + onEachLine[1]).toBe(countRiders(after));
    expect(countRiders(after)).toBe(after.trips.filter(({ mode }) => mode === 'bus').length);
  });

  it('shows useful lines helping the whole city', () => {
    const [then, now] = [summarize(before), summarize(after)];
    expect(then.riders).toBe(0);
    expect(now.riders).toBeGreaterThan(0);
    expect(now.averageMinutes).toBeLessThan(then.averageMinutes);
    expect(now.jammedStreets).toBeLessThan(then.jammedStreets);
  });

  it('charges every rider one fare a day', () => {
    expect(dailyFares(0)).toBe(0);
    expect(dailyFares(70)).toBe(70 * FARE_DOLLARS);
  });
});
