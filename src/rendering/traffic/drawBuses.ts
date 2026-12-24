import type { Rect } from '../../city/types';
import { palette } from '../palette';
import type { BusMotion } from './busMotion';

const BUS = { length: 12, width: 2.7, minPixelLength: 15, minPixelWidth: 6.5 };
const OUTLINE_PIXELS = 1.5;

/** Below this zoom, windows are too small to see. */
const DETAIL_MIN_ZOOM = 5;

/** Draws buses in their line's color, larger than life when zoomed out so they can be found. */
export function drawBuses(
  ctx: CanvasRenderingContext2D,
  motion: BusMotion,
  view: Rect,
  zoom: number,
): void {
  const length = Math.max(BUS.length, BUS.minPixelLength / zoom);
  const width = Math.max(BUS.width, BUS.minPixelWidth / zoom);

  motion.visitBuses(({ x, y, heading }, color) => {
    const isNear =
      x > view.x - length &&
      x < view.x + view.width + length &&
      y > view.y - length &&
      y < view.y + view.height + length;
    if (!isNear) return;

    ctx.save();
    // Turns the bus so that it points along the x axis.
    ctx.transform(heading.x, heading.y, -heading.y, heading.x, x, y);
    ctx.beginPath();
    ctx.roundRect(-length / 2, -width / 2, length, width, width * 0.22);
    ctx.lineWidth = (OUTLINE_PIXELS * 2) / zoom;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
    if (zoom >= DETAIL_MIN_ZOOM) drawDetails(ctx);
    ctx.restore();
  });
}

/** A windshield, and the two units on the roof. */
function drawDetails(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = palette.carWindow;
  ctx.fillRect(BUS.length / 2 - 1.1, -BUS.width / 2 + 0.25, 0.8, BUS.width - 0.5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(-4.2, -0.75, 2.6, 1.5);
  ctx.fillRect(0.6, -0.75, 2.6, 1.5);
}
