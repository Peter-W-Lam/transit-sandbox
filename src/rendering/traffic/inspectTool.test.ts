import { describe, expect, it } from 'vitest';
import { generateCity } from '../../city/generateCity';
import { generateCommuters } from '../../city/generateCommuters';
import type { Lot } from '../../city/types';
import { createGame } from '../../game/game';
import type { Trip } from '../../simulation/types';
import { createInspectTool } from '../../tools/inspectTool';

const city = generateCity();
const commuters = generateCommuters(city);
const everyoneDrives = commuters.map(() => ({ mode: 'car' }) as Partial<Trip> as Trip);

function setUp() {
  const game = createGame(city, commuters, () => ({ fare: 2, traffic: [], trips: everyoneDrives }));
  const tool = createInspectTool(game);
  const click = ({ rect }: Lot) =>
    tool.click?.({
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      metersPerPixel: 1,
    });
  return { game, tool, click };
}

describe('inspect tool', () => {
  it('selects the commuter who lives in the clicked home', () => {
    const { game, click } = setUp();
    for (const commuter of commuters) {
      click(city.lots[commuter.homeLotId]);
      expect(game.state.selectedCommuterId).toBe(commuter.id);
    }
  });

  it('finds a neighbor for nearly every home without a commuter', () => {
    const { game, click } = setUp();
    const occupied = new Set(commuters.map((commuter) => commuter.homeLotId));
    const others = city.lots.filter((lot) => lot.use === 'homes' && !occupied.has(lot.id));
    const found = others.filter((lot) => {
      game.selectCommuter(null);
      click(lot);
      return game.state.selectedCommuterId !== null;
    });
    expect(found.length / others.length).toBeGreaterThan(0.95);
  });

  it('clears the selection when something else is clicked, or on Escape', () => {
    const { game, tool, click } = setUp();
    const home = city.lots[commuters[0].homeLotId];
    click(home);
    click(city.lots.find((lot) => lot.use === 'jobs')!);
    expect(game.state.selectedCommuterId).toBeNull();

    click(home);
    tool.key?.({ key: 'Escape' } as KeyboardEvent);
    expect(game.state.selectedCommuterId).toBeNull();
  });
});
