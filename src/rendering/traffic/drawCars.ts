import type { Rect } from '../../city/types';
import { palette } from '../palette';
import { showsFullDetail } from '../pixelArt/detail';
import { parseColor } from '../pixelArt/pixels';
import {
  carImage,
  createSprite,
  drawSprite,
  headingOf,
  type Heading,
  type Sprite,
} from '../pixelArt/vehicles';
import { variation } from '../variation';
import type { CarMotion } from './carMotion';

const CAR = { length: 4.4, width: 2.2 };

export type CarPainter = (
  ctx: CanvasRenderingContext2D,
  motion: CarMotion,
  view: Rect,
  zoom: number,
) => void;

interface VisibleCar {
  sprite: Sprite;
  x: number;
  y: number;
  opacity: number;
}

/** Draws cars as pixel art up close, and as plain blocks from far away. */
export function createCarPainter(): CarPainter {
  const sprites = palette.car.map((color): Record<Heading, Sprite> => {
    const sprite = (heading: Heading) => createSprite(carImage(parseColor(color), heading));
    return {
      north: sprite('north'),
      east: sprite('east'),
      south: sprite('south'),
      west: sprite('west'),
    };
  });
  const paintOf = (id: number) => Math.floor(variation(id, 0) * palette.car.length);

  return (ctx, motion, view, zoom) => {
    if (!showsFullDetail(zoom)) {
      motion.visitCars((car, x, y, headingX, headingY) => {
        if (!isNear(view, x, y)) return;
        ctx.globalAlpha = car.opacity;
        ctx.fillStyle = palette.car[paintOf(car.id)];
        const isSideways = Math.abs(headingX) >= Math.abs(headingY);
        const width = isSideways ? CAR.length : CAR.width;
        const height = isSideways ? CAR.width : CAR.length;
        ctx.fillRect(x - width / 2, y - height / 2, width, height);
      });
      return;
    }

    const visible: VisibleCar[] = [];
    motion.visitCars((car, x, y, headingX, headingY) => {
      if (!isNear(view, x, y)) return;
      const sprite = sprites[paintOf(car.id)][headingOf(headingX, headingY)];
      visible.push({ sprite, x, y, opacity: car.opacity });
    });
    // Cars stand up from the road, so the ones in front go on top.
    visible.sort((a, b) => a.y - b.y);
    ctx.imageSmoothingQuality = 'medium';
    for (const { sprite, x, y, opacity } of visible) {
      ctx.globalAlpha = opacity;
      drawSprite(ctx, sprite, x, y);
    }
  };
}

function isNear(view: Rect, x: number, y: number): boolean {
  const margin = CAR.length * 2;
  return (
    x > view.x - margin &&
    x < view.x + view.width + margin &&
    y > view.y - margin &&
    y < view.y + view.height + margin
  );
}
