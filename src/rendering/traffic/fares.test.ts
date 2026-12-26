import { describe, expect, it } from 'vitest';
import { generateCity } from '../../city/generateCity';
import { generateCommuters } from '../../city/generateCommuters';
import type { BusRoute } from '../../city/types';
import { createGame } from '../../game/game';
import { fareDays, timeOfDay, trafficLevel } from '../../simulation/dayCycle';
import { simulate } from '../../simulation/simulate';
import { dailyFares } from '../../simulation/summary';
import { createBusMotion } from './busMotion';
import { createTimetable } from './busTimetable';
import { createFarePops } from './farePops';
import { findSwitches } from './homeSwitches';
import { findRoadSides } from './roadSides';

const city = generateCity();
const commuters = generateCommuters(city);
const intersectionIds = Array.from({ length: 11 }, (_, column) => 55 + column);
const route: BusRoute = {
  id: 1,
  color: '#123456',
  intersectionIds,
  stopIds: intersectionIds.filter((_, index) => index % 2 === 0),
  busCount: 4,
};

describe('bus arrivals', () => {
  it('happen once per bus at each stop and direction of a round trip', () => {
    const { traffic } = simulate(city, commuters, [route]);
    const sides = findRoadSides(city);
    const motion = createBusMotion(sides);
    motion.update([route], traffic);

    const arrivals = new Map<number, number>();
    const frames = 40_000;
    const step = createTimetable(route, sides, traffic).roundTripSeconds / frames;
    for (let frame = 0; frame < frames; frame++) {
      motion.step(step, (routeId, stopId) => {
        expect(routeId).toBe(route.id);
        arrivals.set(stopId, (arrivals.get(stopId) ?? 0) + 1);
      });
    }

    // Each end counts once, and each stop between them once each way.
    const ends = [route.stopIds[0], route.stopIds.at(-1)];
    expect(arrivals).toEqual(
      new Map(route.stopIds.map((id) => [id, route.busCount * (ends.includes(id) ? 1 : 2)])),
    );
  });
});

describe('fare pops', () => {
  it('add up to the money the game collects', () => {
    const game = createGame(city, commuters, simulate);
    game.addRoute(route);
    const { simulation, routes } = game.state;
    const motion = createBusMotion(findRoadSides(city));
    motion.update(routes, simulation.traffic);
    const farePops = createFarePops(city);
    farePops.update(simulation);

    let shown = 0;
    const seconds = 1200;
    for (let frame = 0; frame < seconds * 20; frame++) {
      const start = game.clock.days;
      game.tick(1 / 20);
      const { days } = game.clock;
      const { toWork, toHome } = trafficLevel(timeOfDay(days).hour);
      farePops.step(1 / 20, fareDays(start, days), toHome / (toWork + toHome));
      motion.step(1 / 20, farePops.collect);
      farePops.visitPops(({ age, dollars }) => {
        if (age === 0) shown += dollars;
      });
    }
    // The rest is still waiting at the stops.
    const collected = fareDays(0, game.clock.days) * dailyFares(simulation);
    expect(shown).toBeLessThanOrEqual(collected);
    expect(shown).toBeGreaterThan(collected * 0.9);
  });
});

describe('fare pops through the day', () => {
  const { trips } = simulate(city, commuters, [route]);
  const stopsUsed = (end: 'fromStopId' | 'toStopId') =>
    new Set(trips.flatMap(({ ride }) => (ride ? [ride[0][end]] : [])));

  it.each([
    ['near home in the morning', 0, 'fromStopId'],
    ['near work in the evening', 1, 'toStopId'],
  ] as const)('come from the stops %s', (_name, homeShare, end) => {
    const farePops = createFarePops(city);
    farePops.update({ fare: 2, trips, traffic: [] });
    farePops.step(0.1, 1, homeShare);
    let collected = 0;
    for (const stopId of route.stopIds) {
      farePops.collect(route.id, stopId);
      let pops = 0;
      farePops.visitPops(() => pops++);
      expect(pops > collected).toBe(stopsUsed(end).has(stopId));
      collected = pops;
    }
  });
});

describe('home switches', () => {
  const before = simulate(city, commuters, []);
  const after = simulate(city, commuters, [route]);

  it('finds everyone who takes a new line', () => {
    const switches = findSwitches(before, after);
    expect(switches).toHaveLength(after.trips.filter(({ ride }) => ride).length);
    expect(switches.every(({ routeId }) => routeId === route.id)).toBe(true);
  });

  it('finds everyone who goes back to driving', () => {
    const switches = findSwitches(after, before);
    expect(switches).toHaveLength(findSwitches(before, after).length);
    expect(switches.every(({ routeId }) => routeId === null)).toBe(true);
  });

  it('finds nobody when nothing changed', () => {
    expect(findSwitches(after, after)).toEqual([]);
  });
});
