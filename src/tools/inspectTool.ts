import type { Commuter, Point, Rect } from '../city/types';
import type { Game, GameState } from '../game/game';
import { outlineLot } from '../rendering/traffic/lotOutline';
import type { Tool } from './tool';

/** Not every home has a commuter. Clicking one without picks a neighbor up to this far away. */
const NEIGHBOR_REACH = 30;

/** Clicking a home selects its commuter. Clicking anything else, or Escape, clears it. */
export function createInspectTool(game: Game): Tool {
  let hovered: Commuter | null = null;

  return {
    click(pointer) {
      game.selectCommuter(findCommuterAt(game.state, pointer)?.id ?? null);
    },
    hover(pointer) {
      hovered = pointer && findCommuterAt(game.state, pointer);
    },
    key(event) {
      if (event.key === 'Escape') game.selectCommuter(null);
    },
    deactivate() {
      hovered = null;
    },
    draw(ctx, { city, selectedCommuterId }, { zoom }) {
      // The selected home already has an outline.
      if (hovered && hovered.id !== selectedCommuterId) {
        outlineLot(ctx, city.lots[hovered.homeLotId], zoom);
      }
    },
  };
}

/** The commuter whose home is at this point, or else the nearest neighbor who commutes. */
export function findCommuterAt({ city, commuters }: GameState, point: Point): Commuter | null {
  const isOnHome = city.lots.some(
    ({ use, rect }) => use === 'homes' && distanceToRect(point, rect) === 0,
  );
  if (!isOnHome) return null;

  let nearest: Commuter | null = null;
  let nearestDistance = NEIGHBOR_REACH;
  for (const commuter of commuters) {
    const distance = distanceToRect(point, city.lots[commuter.homeLotId].rect);
    if (distance < nearestDistance) {
      nearest = commuter;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function distanceToRect({ x, y }: Point, rect: Rect): number {
  const dx = Math.max(rect.x - x, 0, x - (rect.x + rect.width));
  const dy = Math.max(rect.y - y, 0, y - (rect.y + rect.height));
  return Math.hypot(dx, dy);
}
