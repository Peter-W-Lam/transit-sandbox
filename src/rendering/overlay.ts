import type { Rect } from '../city/types';
import type { GameState } from '../game/game';
import type { SimulationResult } from '../simulation/types';

export interface OverlayFrame {
  /** Milliseconds, always increasing. Use it to animate. */
  time: number;
  /** Days since the game started. Stands still while the game is paused. */
  days: number;
  /** Traffic at this time of day. A new object whenever it changes. */
  traffic: SimulationResult['traffic'];
  /** Screen pixels per meter. Divide by it to get a fixed size on screen. */
  zoom: number;
  /** The part of the world on screen. Skip drawing anything outside it. */
  view: Rect;
}

/**
 * Draws one layer on top of the map, every frame. The context is already set up so that
 * everything is in world meters, and its settings are restored after each layer.
 */
export type OverlayLayer = (
  ctx: CanvasRenderingContext2D,
  state: GameState,
  frame: OverlayFrame,
) => void;
