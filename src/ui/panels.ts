import type { Game } from '../game/game';
import type { Tools } from '../tools/tools';
import { mountBusPanel } from './busPanel';
import { mountCityPanel } from './cityPanel';

/**
 * Adds every panel to the page, in this order. A new panel goes in this list. Returns a function
 * to call every frame, which keeps them all up to date.
 */
export function mountPanels(container: HTMLElement, game: Game, tools: Tools): () => void {
  const updates = [
    mountBusPanel(container, game, tools.bus),
    mountCityPanel(container, game),
  ];
  return () => {
    for (const update of updates) update();
  };
}
