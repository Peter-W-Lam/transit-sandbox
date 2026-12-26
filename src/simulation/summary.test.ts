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
      for (const { routeId, fromStopId, toStopId } of ride) {
        const { stopIds } = routeId === acrossTown.id ? acrossTown : downTown;
        expect(stopIds).toContain(fromStopId);
        expect(stopIds).toContain(toStopId);
        expect(fromStopId).not.toBe(toStopId);
      }
    }
  });
});

describe('city summary', () => {
  it('counts every rider on one line when the lines do not connect', () => {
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
    const { id } = acrossTown;
    expect(dailyFares(before)).toBe(0);
    expect(dailyFares({ ...after, fare: 3.5 })).toBe(countRiders(after) * 3.5);
    expect(dailyFares({ ...after, fare: 3.5 }, id)).toBe(countRiders(after, id) * 3.5);
  });
});

describe('fares', () => {
  const network = [acrossTown, downTown];
  const at = (fare: number) => simulate(city, commuters, network, fare);

  it('bring in more riders when they are low, and fewer when they are high', () => {
    const riders = [0, 1, 2, 3, 4, 5].map((fare) => countRiders(at(fare)));
    for (let index = 1; index < riders.length; index++) {
      expect(riders[index]).toBeLessThan(riders[index - 1]);
    }
  });

  it('send people back to their cars when they are high', () => {
    expect(summarize(at(5)).jammedStreets).toBeGreaterThan(summarize(at(1)).jammedStreets);
  });

  it('earn the most somewhere in between', () => {
    const middle = dailyFares(at(2));
    expect(dailyFares(at(0))).toBe(0);
    expect(middle).toBeGreaterThan(dailyFares(at(0.5)));
    expect(middle).toBeGreaterThan(dailyFares(at(FARE_DOLLARS.max)));
  });
});
