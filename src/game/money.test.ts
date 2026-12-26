import { describe, expect, it } from 'vitest';
import { generateCity } from '../city/generateCity';
import type { BusRoute } from '../city/types';
import {
  BUS_DOLLARS,
  BUS_DOLLARS_PER_DAY,
  CITY_DOLLARS_PER_DAY,
  DAY_SECONDS,
  FARE_DOLLARS,
  STOP_DOLLARS,
} from '../simulation/tuning';
import type { Simulate, Trip } from '../simulation/types';
import { costOfLine, dailyBudget, dailyLineProfit } from './budget';
import { createGame } from './game';

const city = generateCity();
const line = { color: '#123456', intersectionIds: [0, 1, 2, 3, 4], stopIds: [0, 2, 4], busCount: 2 };
const LINE_COST = 3 * STOP_DOLLARS + 2 * BUS_DOLLARS;

/** Ten people ride every line. */
const simulateRiders: Simulate = (_city, _commuters, routes, fare = 0) => ({
  fare,
  traffic: [],
  trips: routes.flatMap(({ id }) =>
    Array.from({ length: 10 }, () => ({ ride: [{ routeId: id }] }) as Partial<Trip> as Trip),
  ),
});

const start = (dollars: number) => createGame(city, [], simulateRiders, dollars);

function startWithLine(dollarsLeft: number) {
  const game = start(LINE_COST + dollarsLeft);
  const id = game.addRoute(line)!;
  return { game, id, route: () => game.state.routes.find((route) => route.id === id) };
}

describe('buying a line', () => {
  it('costs its stops and buses', () => {
    expect(costOfLine(line)).toBe(LINE_COST);
    const { game } = startWithLine(25);
    expect(game.clock.balance).toBe(25);
  });

  it('does nothing without enough money', () => {
    const game = start(LINE_COST - 1);
    expect(game.addRoute(line)).toBeNull();
    expect(game.state.routes).toEqual([]);
    expect(game.clock.balance).toBe(LINE_COST - 1);
  });

  it('never charges for the stops other lines get to connect to it', () => {
    const { game, id, route } = startWithLine(LINE_COST);
    game.addRoute({ ...line, intersectionIds: [1, 12, 23, 34], stopIds: [1, 23, 34] }, new Map([[id, [0, 1, 2, 4]]]));
    expect(route()!.stopIds).toEqual([0, 1, 2, 4]);
    expect(game.clock.balance).toBe(0);
  });
});

describe('changing a line', () => {
  it('charges for new stops, but pays nothing back for removed ones', () => {
    const { game, id } = startWithLine(500);
    expect(game.updateRoute(id, { stopIds: [0, 1, 4] })).toBe(STOP_DOLLARS);
    expect(game.updateRoute(id, { stopIds: [0, 4] })).toBe(0);
    expect(game.clock.balance).toBe(500 - STOP_DOLLARS);
  });

  it('charges for buses, and pays them back in full', () => {
    const { game, id } = startWithLine(500);
    game.updateRoute(id, { busCount: 5 });
    expect(game.clock.balance).toBe(500 - 3 * BUS_DOLLARS);
    game.updateRoute(id, { busCount: 1 });
    expect(game.clock.balance).toBe(500 + BUS_DOLLARS);
  });

  it('does nothing without enough money', () => {
    const { game, id, route } = startWithLine(STOP_DOLLARS - 1);
    const before = route();
    expect(game.updateRoute(id, { stopIds: [0, 1, 2, 4] })).toBeNull();
    expect(route()).toBe(before);
    expect(game.clock.balance).toBe(STOP_DOLLARS - 1);
  });

  it('gives back exactly what an undone change cost', () => {
    const { game, id, route } = startWithLine(500);
    const cost = game.updateRoute(id, { stopIds: [0, 1, 2, 3, 4] })!;
    game.undoRouteChange(id, line, cost);
    expect(route()!.stopIds).toEqual(line.stopIds);
    expect(game.clock.balance).toBe(500);
  });

  it('pays back only the buses when the line is deleted', () => {
    const { game, id } = startWithLine(0);
    game.deleteRoute(id);
    expect(game.clock.balance).toBe(2 * BUS_DOLLARS);
  });
});

describe('daily money', () => {
  it('is fares, less running the buses, plus what the city pays', () => {
    const { game } = startWithLine(500);
    const expected = 10 * FARE_DOLLARS.start - 2 * BUS_DOLLARS_PER_DAY + CITY_DOLLARS_PER_DAY;
    expect(dailyBudget(game.state.simulation, game.state.routes).profit).toBe(expected);
    game.tick(DAY_SECONDS);
    expect(game.clock.balance).toBeCloseTo(500 + expected);
  });

  it('adds up to every line’s profit plus what the city pays', () => {
    const { game } = startWithLine(LINE_COST);
    game.addRoute({ ...line, busCount: 1 });
    const { simulation, routes } = game.state;
    const lines = routes.reduce(
      (sum, route: BusRoute) => sum + dailyLineProfit(simulation, route),
      0,
    );
    expect(dailyBudget(simulation, routes).profit).toBeCloseTo(lines + CITY_DOLLARS_PER_DAY);
  });
});

describe('debt', () => {
  it('comes from running costs, and stops the player from buying but not from selling', () => {
    const { game, id } = startWithLine(0);
    game.setFare(0);
    game.updateRoute(id, { busCount: 2 });
    for (let day = 0; day < 3; day++) game.tick(DAY_SECONDS);
    expect(game.clock.balance).toBeCloseTo(0);

    const deeper = startWithLine(6 * BUS_DOLLARS);
    deeper.game.setFare(0);
    deeper.game.updateRoute(deeper.id, { busCount: 8 });
    deeper.game.tick(DAY_SECONDS);
    expect(deeper.game.clock.balance).toBeLessThan(0);
    expect(deeper.game.updateRoute(deeper.id, { busCount: 9 })).toBeNull();
    expect(deeper.game.updateRoute(deeper.id, { stopIds: [0, 4] })).toBe(0);
    expect(deeper.game.updateRoute(deeper.id, { busCount: 1 })).toBe(-7 * BUS_DOLLARS);
    expect(deeper.game.clock.balance).toBeGreaterThan(0);
  });

  it('always recovers once the player stops spending', () => {
    const game = start(-500);
    for (let day = 0; day < 13; day++) game.tick(DAY_SECONDS);
    expect(game.clock.balance).toBeCloseTo(-500 + 13 * CITY_DOLLARS_PER_DAY);
  });
});
