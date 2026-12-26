import type { Lot } from '../../city/types';

/** White with a dark edge, because bus lines and traffic use up the other colors. */
export const HIGHLIGHT_COLOR = '#ffffff';
export const HIGHLIGHT_CASING = '#1c1f26';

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
