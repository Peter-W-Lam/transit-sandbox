import type { Rect } from '../../city/types';
import { palette } from '../palette';
import { pick } from '../variation';
import type { CarMotion } from './carMotion';

const CAR = { length: 4.4, width: 1.9 };

/** Below this zoom, windows are too small to see. */
const DETAIL_MIN_ZOOM = 5;

export function drawCars(
  ctx: CanvasRenderingContext2D,
  motion: CarMotion,
  view: Rect,
  zoom: number,
): void {
  const isDetailed = zoom >= DETAIL_MIN_ZOOM;

  motion.visitCars((car, x, y, headingX, headingY) => {
    if (!isNear(view, x, y)) return;
    ctx.globalAlpha = car.opacity;
    ctx.fillStyle = pick(palette.car, car.id, 0);

    // Most cars are far away and driving straight, so they can skip the slower drawing below.
    const isStraight = headingX === 0 || headingY === 0;
    if (isStraight && !isDetailed) {
      const width = headingX === 0 ? CAR.width : CAR.length;
      const height = headingX === 0 ? CAR.length : CAR.width;
      ctx.fillRect(x - width / 2, y - height / 2, width, height);
      return;
    }

    ctx.save();
    // Turns the car so that it points along the x axis.
    ctx.transform(headingX, headingY, -headingY, headingX, x, y);
    if (isDetailed) {
      drawDetailedCar(ctx);
    } else {
      ctx.fillRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width);
    }
    ctx.restore();
  });
}

function drawDetailedCar(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 0.5);
  ctx.fill();
  ctx.fillStyle = palette.carWindow;
  const windowWidth = CAR.width - 0.4;
  ctx.fillRect(0.35, -windowWidth / 2, 0.75, windowWidth);
  ctx.fillRect(-1.5, -windowWidth / 2, 0.6, windowWidth);
}

function isNear(view: Rect, x: number, y: number): boolean {
  const margin = CAR.length;
  return (
    x > view.x - margin &&
    x < view.x + view.width + margin &&
    y > view.y - margin &&
    y < view.y + view.height + margin
  );
}
