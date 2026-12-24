import type { Game } from '../game/game';
import type { Tool } from './tool';

/** Track B can add to this whatever the bus panel needs, such as finishing a line. */
export interface BusTool extends Tool {}

/** Stub: Track B makes clicks lay out a bus line here. */
export function createBusTool(_game: Game): BusTool {
  return { cursor: 'crosshair' };
}
