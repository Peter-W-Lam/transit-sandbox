import type { Rect } from '../../city/types';
import { showsFullDetail } from '../pixelArt/detail';
import { parseColor } from '../pixelArt/pixels';
import {
  busImage,
  createSprite,
  drawSprite,
  headingOf,
  type Heading,
  type Sprite,
} from '../pixelArt/vehicles';
import type { BusMotion } from './busMotion';

const BUS = { length: 12, width: 2.7, minPixelLength: 15, minPixelWidth: 6.5 };
const OUTLINE_PIXELS = 1.5;

export type BusPainter = (
  ctx: CanvasRenderingContext2D,
  motion: BusMotion,
  view: Rect,
  zoom: number,
) => void;

/**
 * Draws buses in their line's color: as pixel art up close, and as plain blocks from far away,
 * larger than life so they can be found.
 */
export function createBusPainter(): BusPainter {
  const sprites = new Map<string, Sprite>();
  const spriteFor = (color: string, heading: Heading): Sprite => {
    const key = `${color} ${heading}`;
    let sprite = sprites.get(key);
    if (!sprite) {
      sprite = createSprite(busImage(parseColor(color), heading));
      sprites.set(key, sprite);
    }
    return sprite;
  };

  return (ctx, motion, view, zoom) => {
    const isDetailed = showsFullDetail(zoom);
    const length = Math.max(BUS.length, BUS.minPixelLength / zoom);
    const width = Math.max(BUS.width, BUS.minPixelWidth / zoom);
    ctx.imageSmoothingQuality = 'medium';

    motion.visitBuses(({ x, y, heading }, color) => {
      const isNear =
        x > view.x - length &&
        x < view.x + view.width + length &&
        y > view.y - length &&
        y < view.y + view.height + length;
      if (!isNear) return;

      if (isDetailed) {
        drawSprite(ctx, spriteFor(color, headingOf(heading.x, heading.y)), x, y);
        return;
      }
      ctx.save();
      // Turns the bus so that it points along the x axis.
      ctx.transform(heading.x, heading.y, -heading.y, heading.x, x, y);
      ctx.lineWidth = (OUTLINE_PIXELS * 2) / zoom;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(-length / 2, -width / 2, length, width);
      ctx.fillStyle = color;
      ctx.fillRect(-length / 2, -width / 2, length, width);
      ctx.restore();
    });
  };
}
