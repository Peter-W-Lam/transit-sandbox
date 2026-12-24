import type { Lot } from '../../city/types';

export const HIGHLIGHT_COLOR = '#1f5fd6';
export const HIGHLIGHT_CASING = '#ffffff';

/** Outlines a lot at the same thickness on screen however far the map is zoomed. */
export function outlineLot(ctx: CanvasRenderingContext2D, { rect }: Lot, zoom: number): void {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = HIGHLIGHT_CASING;
  ctx.lineWidth = 5 / zoom;
  ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
  ctx.strokeStyle = HIGHLIGHT_COLOR;
  ctx.lineWidth = 2.5 / zoom;
  ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
}
