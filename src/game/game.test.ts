import { describe, expect, it, vi } from 'vitest';
import { generateCity } from '../city/generateCity';
import type { Simulate } from '../simulation/types';
import {
  BUS_DOLLARS_PER_DAY,
  CITY_DOLLARS_PER_DAY,
  DAY_SECONDS,
  FARE_DOLLARS,
  FAST_FORWARD_SPEED,
} from '../simulation/tuning';
import type { Trip } from '../simulation/types';
import { createGame } from './game';

const city = generateCity();
const line = { color: '#123456', intersectionIds: [0, 1, 2], stopIds: [0, 2], busCount: 2 };

/** Enough that these tests never have to think about prices. */
const PLENTY = 100_000;

function setUp() {
  const simulate = vi.fn<Simulate>(() => ({ fare: 2, traffic: [], trips: [] }));
  const game = createGame(city, [], simulate, PLENTY);
  const listener = vi.fn();
  game.subscribe(listener);
  simulate.mockClear();
  return { game, simulate, listener };
}

describe('game', () => {
  it('reruns the simulation with the new routes on every route change', () => {
    const { game, simulate, listener } = setUp();

    const id = game.addRoute(line)!;
    expect(simulate).toHaveBeenLastCalledWith(city, [], [{ ...line, id }], FARE_DOLLARS.start);

    game.updateRoute(id, { busCount: 5 });
    expect(simulate).toHaveBeenLastCalledWith(city, [], [{ ...line, id, busCount: 5 }], FARE_DOLLARS.start);

    game.deleteRoute(id);
    expect(simulate).toHaveBeenLastCalledWith(city, [], [], FARE_DOLLARS.start);

    expect(simulate).toHaveBeenCalledTimes(3);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('never reuses the id of a deleted route', () => {
    const { game } = setUp();
    const first = game.addRoute(line)!;
    game.deleteRoute(first);
    expect(game.addRoute(line)).not.toBe(first);
  });

  it('refuses to change a route that does not exist', () => {
    const { game, simulate } = setUp();
    expect(() => game.updateRoute(99, { busCount: 1 })).toThrow();
    expect(() => game.deleteRoute(99)).toThrow();
    expect(simulate).not.toHaveBeenCalled();
  });

  it('changes tool and selection without rerunning the simulation', () => {
    const { game, simulate, listener } = setUp();
    game.setActiveTool('bus');
    game.selectCommuter(3);
    expect(game.state).toMatchObject({ activeTool: 'bus', selectedCommuterId: 3 });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(simulate).not.toHaveBeenCalled();
  });

  it('stops calling a listener once it unsubscribes', () => {
    const { game } = setUp();
    const listener = vi.fn();
    game.subscribe(listener)();
    game.setActiveTool('bus');
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('fares', () => {
  /** Everyone rides the bus as soon as there is a line. */
  const simulateRiders: Simulate = (_city, _commuters, routes, fare = 0) => ({
    fare,
    traffic: [],
    trips: routes.flatMap(({ id }) =>
      Array.from({ length: 10 }, () => ({ ride: [{ routeId: id }] }) as Partial<Trip> as Trip),
    ),
  });

  /** Buses and city funding change the balance steadily, so fares are what is left. */
  const steady = CITY_DOLLARS_PER_DAY - line.busCount * BUS_DOLLARS_PER_DAY;

  it('come in over the day, and only while there are riders', () => {
    const game = createGame(city, [], simulateRiders, PLENTY);
    game.tick(DAY_SECONDS);
    expect(game.clock.days).toBe(1);
    expect(game.clock.balance).toBeCloseTo(PLENTY + CITY_DOLLARS_PER_DAY);

    game.addRoute(line);
    const { balance } = game.clock;
    game.tick(DAY_SECONDS / 2);
    const fares = game.clock.balance - balance - steady / 2;
    expect(fares).toBeGreaterThan(0);
    expect(fares).toBeLessThan(10 * FARE_DOLLARS.start);
    game.tick(DAY_SECONDS / 2);
    expect(game.clock.balance - balance - steady).toBeCloseTo(10 * FARE_DOLLARS.start);
  });

  it('charge the new fare from the moment it changes, and keep what came in before', () => {
    const game = createGame(city, [], simulateRiders, PLENTY);
    game.addRoute(line);
    game.tick(DAY_SECONDS);
    const { balance } = game.clock;
    game.setFare(5);
    expect(game.clock.balance).toBe(balance);
    game.tick(DAY_SECONDS);
    expect(game.clock.balance - balance - steady).toBeCloseTo(10 * 5);
  });

  it('stay between the lowest and highest allowed', () => {
    const { game, simulate } = setUp();
    game.setFare(-1);
    expect(game.state.fare).toBe(FARE_DOLLARS.min);
    game.setFare(100);
    expect(game.state.fare).toBe(FARE_DOLLARS.max);
    expect(simulate).toHaveBeenLastCalledWith(city, [], [], FARE_DOLLARS.max);
    simulate.mockClear();
    game.setFare(100);
    expect(simulate).not.toHaveBeenCalled();
  });

  it('come in without telling listeners', () => {
    const { game, listener } = setUp();
    game.tick(1);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('pausing and fast-forwarding', () => {
  it('stops the clock and the money while paused', () => {
    const { game, simulate } = setUp();
    game.tick(5);
    const { clock } = game;
    game.setPaused(true);
    game.tick(5);
    expect(game.clock).toEqual(clock);

    game.setPaused(false);
    game.tick(5);
    expect(game.clock.days).toBeCloseTo(clock.days * 2);
    expect(simulate).not.toHaveBeenCalled();
  });

  it('moves the clock faster, and ends a pause', () => {
    const { game } = setUp();
    game.setPaused(true);
    game.setFastForwarding(true);
    expect(game.state).toMatchObject({ isPaused: false, isFastForwarding: true });
    game.tick(DAY_SECONDS / FAST_FORWARD_SPEED);
    expect(game.clock.days).toBeCloseTo(1);
  });

  it('keeps going when a line is added, at the same time of day', () => {
    const { game } = setUp();
    game.tick(30);
    const { days } = game.clock;
    game.addRoute(line);
    expect(game.clock.days).toBe(days);
    expect(game.state.isPaused).toBe(false);
  });
});

describe('comparison', () => {
  it('stays put through every change until the next one starts', () => {
    const { game } = setUp();
    const start = game.state.simulation;
    const id = game.addRoute(line)!;
    game.updateRoute(id, { busCount: 5 });
    expect(game.state.comparedTo.simulation).toBe(start);

    game.startComparison();
    expect(game.state.comparedTo.simulation).toBe(game.state.simulation);
    const { simulation } = game.state;
    game.updateRoute(id, { busCount: 6 });
    expect(game.state.comparedTo.simulation).toBe(simulation);
    expect(game.state.simulation).not.toBe(simulation);
  });

  it('starts over when the player goes between a line and the fare', () => {
    const { game } = setUp();
    const id = game.addRoute(line)!;
    const withLine = game.state.simulation;
    game.setFare(3);
    game.setFare(4);
    expect(game.state.comparedTo.simulation).toBe(withLine);

    const withFare = game.state.simulation;
    game.updateRoute(id, { busCount: 5 });
    game.updateRoute(id, { busCount: 6 });
    expect(game.state.comparedTo.simulation).toBe(withFare);
  });
});
