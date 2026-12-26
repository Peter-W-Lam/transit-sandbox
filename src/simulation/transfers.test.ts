import { describe, expect, it } from 'vitest';
import { generateCity } from '../city/generateCity';
import { generateCommuters } from '../city/generateCommuters';
import type { BusRoute } from '../city/types';
import { createBusLine, createRideFinder } from './busLines';
import { simulate } from './simulate';
import { countRiders, dailyFares, summarize } from './summary';

const city = generateCity();
const commuters = generateCommuters(city);
const at = (column: number, row: number) => row * 11 + column;
const eleven = Array.from({ length: 11 }, (_, index) => index);

function line(id: number, intersectionIds: number[], extraStops: number[] = []): BusRoute {
  const stopIds = intersectionIds.filter(
    (stop, index) => index % 2 === 0 || extraStops.includes(stop),
  );
  return { id, color: '#000000', intersectionIds, stopIds, busCount: 6 };
}

// These cross at column 8, row 4, where both stop.
const across = line(1, eleven.map((column) => at(column, 4)));
const down = line(2, eleven.map((row) => at(8, row)));
const together = simulate(city, commuters, [across, down]);

describe('finding rides', () => {
  const findRidesOn = (...routes: BusRoute[]) =>
    createRideFinder(routes.map((route) => createBusLine(city, route)!));
  const home = city.intersections[at(0, 4)];
  const work = city.intersections[at(8, 10)];

  it('connects two lines where both stop', () => {
    expect(findRidesOn(across)(home, work)).toEqual([]);
    const rides = findRidesOn(across, down)(home, work);
    expect(rides.length).toBeGreaterThan(0);
    for (const { legs } of rides) {
      expect(legs).toHaveLength(2);
      const [first, second] = legs;
      expect(first.run.intersectionIds[first.to]).toBe(at(8, 4));
      expect(second!.run.intersectionIds[second!.from]).toBe(at(8, 4));
      expect(first.to).toBeGreaterThan(first.from);
      expect(second!.to).toBeGreaterThan(second!.from);
    }
  });

  it('needs both lines to stop there', () => {
    const passesBy = { ...down, stopIds: down.stopIds.filter((id) => id !== at(8, 4)) };
    expect(findRidesOn(across, passesBy)(home, work)).toEqual([]);
  });
});

describe('transfers', () => {
  it('make two lines carry more people than they do apart', () => {
    const apart = [across, down].map((route) => countRiders(simulate(city, commuters, [route])));
    expect(summarize(together).transfers).toBeGreaterThan(0);
    expect(countRiders(together)).toBeGreaterThan(apart[0] + apart[1]);
  });

  it('count riders on both lines, but only once for the city', () => {
    const onEachLine = countRiders(together, 1) + countRiders(together, 2);
    expect(onEachLine).toBe(countRiders(together) + summarize(together).transfers);
  });

  it('cost one fare, which the two lines split', () => {
    expect(dailyFares(together)).toBe(countRiders(together) * together.fare);
    expect(dailyFares(together, 1) + dailyFares(together, 2)).toBeCloseTo(dailyFares(together));
  });
});
