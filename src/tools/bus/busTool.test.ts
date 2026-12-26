import { describe, expect, it, vi } from 'vitest';
import { generateCity } from '../../city/generateCity';
import { createGame } from '../../game/game';
import { BUS_DOLLARS, STOP_DOLLARS } from '../../simulation/tuning';
import type { Simulate } from '../../simulation/types';
import { BUS_COUNT, createBusTool } from '../busTool';

const city = generateCity();
const at = (column: number, row: number) => row * 11 + column;

function setUp(startingDollars = 100_000) {
  const simulate = vi.fn<Simulate>(() => ({ fare: 2, traffic: [], trips: [] }));
  const game = createGame(city, [], simulate, startingDollars);
  const tool = createBusTool(game);
  const click = (column: number, row: number) => {
    const { x, y } = city.intersections[at(column, row)];
    tool.click!({ x: x + 5, y: y - 5, metersPerPixel: 0.5 });
  };
  const press = (key: string, modifiers = {}) =>
    tool.key!({ key, preventDefault() {}, ...modifiers } as KeyboardEvent);
  return { game, tool, simulate, click, press };
}

function setUpWithLine() {
  const context = setUp();
  context.tool.startLine();
  context.click(2, 5);
  context.click(8, 5);
  context.tool.finishLine();
  const routeId = context.game.state.routes[0].id;
  return { ...context, routeId, route: () => context.game.state.routes[0] };
}

describe('drawing a line', () => {
  it('adds a route only once it is finished', () => {
    const { game, tool, simulate, click } = setUp();
    simulate.mockClear();
    tool.startLine();
    expect(game.state.activeTool).toBe('bus');
    click(2, 5);
    click(6, 5);
    expect(game.state.routes).toEqual([]);
    expect(simulate).not.toHaveBeenCalled();

    tool.finishLine();
    expect(game.state.routes).toHaveLength(1);
    expect(game.state.routes[0]).toMatchObject({
      intersectionIds: [at(2, 5), at(3, 5), at(4, 5), at(5, 5), at(6, 5)],
      stopIds: [at(2, 5), at(4, 5), at(6, 5)],
      busCount: BUS_COUNT.default,
    });
    expect(simulate).toHaveBeenCalledTimes(1);
    expect(game.state.activeTool).toBe('inspect');
  });

  it('finishes on a double-click, or Enter', () => {
    const { game, tool, click, press } = setUp();
    tool.startLine();
    click(2, 5);
    click(6, 5);
    click(6, 5);
    expect(game.state.routes).toHaveLength(1);

    tool.startLine();
    click(2, 6);
    click(6, 6);
    press('Enter');
    expect(game.state.routes).toHaveLength(2);
    expect(game.state.routes[0].color).not.toBe(game.state.routes[1].color);
  });

  it('will not finish a line with one end', () => {
    const { game, tool, click } = setUp();
    tool.startLine();
    click(2, 5);
    click(2, 5);
    tool.finishLine();
    expect(game.state.routes).toEqual([]);
    expect(game.state.activeTool).toBe('bus');
  });

  it('undoes one click at a time, and cancels on Escape', () => {
    const { game, tool, click, press } = setUp();
    tool.startLine();
    click(2, 5);
    click(6, 5);
    press('z', { metaKey: true });
    expect(tool.work).toMatchObject({ kind: 'draft', line: { intersectionIds: [at(2, 5)] } });
    press('Backspace');
    expect(tool.work).toMatchObject({ kind: 'draft', line: { intersectionIds: [] } });
    expect(tool.canUndo).toBe(false);

    click(2, 5);
    click(6, 5);
    press('Escape');
    expect(game.state).toMatchObject({ routes: [], activeTool: 'inspect' });
    expect(tool.work).toMatchObject({ kind: 'draft', line: { intersectionIds: [] } });
  });
});

describe('editing a line', () => {
  it('changes the path and stops right away, and can undo them', () => {
    const { tool, click, route, routeId } = setUpWithLine();
    const original = route();
    tool.editLine(routeId);

    click(10, 5);
    expect(route().intersectionIds.at(-1)).toBe(at(10, 5));
    click(3, 5);
    expect(route().stopIds).toContain(at(3, 5));
    click(2, 5);
    expect(route().intersectionIds[0]).toBe(at(3, 5));

    tool.undo();
    tool.undo();
    tool.undo();
    expect(route()).toEqual(original);
    expect(tool.canUndo).toBe(false);
  });

  it('keeps the number of buses in range, and leaves it alone when undoing', () => {
    const { tool, click, route, routeId } = setUpWithLine();
    tool.editLine(routeId);
    click(10, 5);
    tool.setBusCount(99);
    expect(route().busCount).toBe(BUS_COUNT.max);
    tool.setBusCount(0);
    expect(route().busCount).toBe(BUS_COUNT.min);
    tool.undo();
    expect(route().busCount).toBe(BUS_COUNT.min);
  });

  it('deletes the line and goes back to the default tool', () => {
    const { game, tool, routeId } = setUpWithLine();
    tool.editLine(routeId);
    tool.deleteLine();
    expect(game.state).toMatchObject({ routes: [], activeTool: 'inspect' });
  });

  it('starts a separate line after editing one', () => {
    const { game, tool, click, routeId } = setUpWithLine();
    tool.editLine(routeId);
    tool.startLine();
    click(2, 2);
    click(4, 2);
    tool.finishLine();
    expect(game.state.routes).toHaveLength(2);
    expect(game.state.routes[0].intersectionIds).toHaveLength(7);
  });
});

describe('lines that cross', () => {
  it('both get a stop at the crossing, in one change', () => {
    const { game, tool, simulate, click } = setUp();
    const draw = (...ends: [number, number][]) => {
      tool.startLine();
      for (const [column, row] of ends) click(column, row);
      tool.finishLine();
    };
    draw([0, 5], [10, 5]);
    expect(game.state.routes[0].stopIds).not.toContain(at(5, 5));

    simulate.mockClear();
    draw([5, 0], [5, 10]);
    expect(simulate).toHaveBeenCalledTimes(1);
    for (const { stopIds } of game.state.routes) expect(stopIds).toContain(at(5, 5));
  });

  it('connect when an edit makes them cross', () => {
    const { game, tool, click, routeId } = setUpWithLine();
    tool.startLine();
    click(9, 2);
    click(9, 9);
    tool.finishLine();
    tool.editLine(routeId);
    click(10, 5);
    for (const { stopIds } of game.state.routes) expect(stopIds).toContain(at(9, 5));
  });
});

describe('paying for lines', () => {
  // Three stops and the buses a new line starts with.
  const PRICE = 3 * STOP_DOLLARS + BUS_COUNT.default * BUS_DOLLARS;

  it('keeps an unaffordable draft open instead of finishing it', () => {
    const { game, tool, click } = setUp(PRICE - 1);
    tool.startLine();
    click(2, 5);
    click(6, 5);
    tool.finishLine();
    expect(game.state.routes).toEqual([]);
    expect(tool.work).toMatchObject({ kind: 'draft', line: { stopIds: [at(2, 5), at(4, 5), at(6, 5)] } });
  });

  it('charges for edits, refuses ones that cost too much, and refunds undone ones', () => {
    const { game, tool, click } = setUp(PRICE + STOP_DOLLARS);
    tool.startLine();
    click(2, 5);
    click(6, 5);
    tool.finishLine();
    expect(game.clock.balance).toBe(STOP_DOLLARS);

    tool.editLine(game.state.routes[0].id);
    click(3, 5);
    expect(game.clock.balance).toBe(0);
    const { stopIds } = game.state.routes[0];
    click(5, 5);
    expect(game.state.routes[0].stopIds).toEqual(stopIds);

    tool.undo();
    expect(game.clock.balance).toBe(STOP_DOLLARS);
    expect(game.state.routes[0].stopIds).toEqual([at(2, 5), at(4, 5), at(6, 5)]);
    expect(tool.canUndo).toBe(false);
  });
});
