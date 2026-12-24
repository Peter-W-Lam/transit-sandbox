import { describe, expect, it, vi } from 'vitest';
import { generateCity } from '../city/generateCity';
import type { Simulate } from '../simulation/types';
import { createGame } from './game';

const city = generateCity();
const line = { color: '#123456', intersectionIds: [0, 1, 2], stopIds: [0, 2], busCount: 2 };

function setUp() {
  const simulate = vi.fn<Simulate>(() => ({ traffic: [], trips: [] }));
  const game = createGame(city, [], simulate);
  const listener = vi.fn();
  game.subscribe(listener);
  simulate.mockClear();
  return { game, simulate, listener };
}

describe('game', () => {
  it('reruns the simulation with the new routes on every route change', () => {
    const { game, simulate, listener } = setUp();

    const id = game.addRoute(line);
    expect(simulate).toHaveBeenLastCalledWith(city, [], [{ ...line, id }]);

    game.updateRoute(id, { busCount: 5 });
    expect(simulate).toHaveBeenLastCalledWith(city, [], [{ ...line, id, busCount: 5 }]);

    game.deleteRoute(id);
    expect(simulate).toHaveBeenLastCalledWith(city, [], []);

    expect(simulate).toHaveBeenCalledTimes(3);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('never reuses the id of a deleted route', () => {
    const { game } = setUp();
    const first = game.addRoute(line);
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
