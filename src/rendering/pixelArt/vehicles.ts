import type { Point } from '../../city/types';
import { palette } from '../palette';
import {
  createImage,
  darken,
  fillRect,
  lighten,
  parseColor,
  PIXELS_PER_METER,
  toImageData,
  type Color,
  type PixelImage,
} from './pixels';

export type Heading = 'north' | 'east' | 'south' | 'west';

const INK = parseColor(palette.ink);
const GLASS = parseColor(palette.window);
const HEADLIGHT = parseColor(palette.headlight);
const TAILLIGHT = parseColor(palette.taillight);

/** The way it mostly points. Vehicles are only drawn from four sides, even mid-turn. */
export function headingOf(x: number, y: number): Heading {
  if (Math.abs(x) >= Math.abs(y)) return x >= 0 ? 'east' : 'west';
  return y >= 0 ? 'south' : 'north';
}

/** Measured from the middle of the car, 10 by 6 art pixels on the ground. */
export function carImage(color: Color, heading: Heading): PixelImage {
  return heading === 'east' || heading === 'west'
    ? carFromTheSide(color, heading === 'east')
    : carFromTheEnd(color, heading === 'south');
}

/** Painted row by row, from the wheels up. */
function carFromTheSide(color: Color, facesEast: boolean): PixelImage {
  const image = createImage({ left: -5, right: 5, top: -5, bottom: 3 });
  const isWheel = (x: number) => (x >= 1 && x <= 2) || (x >= 7 && x <= 8);
  fillRect(image, { left: -5, right: 5, top: -5, bottom: 3 }, (x, y) => {
    const up = 2 - y;
    const fromBack = facesEast ? x + 5 : 4 - x;
    if (up === 0) return isWheel(fromBack) ? INK : null;
    if (up === 1) return isWheel(fromBack) ? INK : darken(color, 0.4);
    if (up === 2) {
      if (fromBack === 9) return HEADLIGHT;
      return fromBack === 0 ? TAILLIGHT : darken(color, 0.12);
    }
    if (up === 3) return color;
    // The cabin sits toward the back.
    if (up <= 5) return fromBack < 1 || fromBack > 7 ? null : fromBack === 4 ? color : GLASS;
    return fromBack < 2 || fromBack > 6 ? null : lighten(color, up === 7 ? 0.45 : 0.2);
  });
  return image;
}

function carFromTheEnd(color: Color, facesViewer: boolean): PixelImage {
  const image = createImage({ left: -3, right: 3, top: -8, bottom: 5 });
  const lamp = facesViewer ? HEADLIGHT : TAILLIGHT;
  fillRect(image, { left: -3, right: 3, top: -8, bottom: 2 }, lighten(color, 0.18));
  fillRect(image, { left: -3, right: 3, top: 2, bottom: 5 }, (x, y) => {
    if (y === 4) return x === -3 || x === 2 ? INK : darken(color, 0.45);
    return y === 3 && (x === -3 || x === 2) ? lamp : darken(color, 0.12);
  });
  const cabin = facesViewer ? -7 : -5;
  fillRect(image, { left: -2, right: 2, top: cabin, bottom: cabin + 7 }, (_x, y) =>
    y === cabin || y >= cabin + 5 ? darken(GLASS, 0.15) : lighten(color, 0.45),
  );
  return image;
}

const BUS_LENGTH = 22;

/** In the color of its line, with a pale roof and a dark outline so that it stands out on it. */
export function busImage(color: Color, heading: Heading): PixelImage {
  const roof = lighten(color, 0.78);
  const stripe = lighten(color, 0.45);
  const glass = lighten(GLASS, 0.3);
  const half = BUS_LENGTH / 2;

  if (heading === 'east' || heading === 'west') {
    const image = createImage({ left: -half - 1, right: half + 1, top: -13, bottom: 5 });
    fillRect(image, { left: -half, right: half, top: -12, bottom: -5 }, (x) =>
      (x + half) % 7 === 3 ? stripe : roof,
    );
    fillRect(image, { left: -half, right: half, top: -5, bottom: 4 }, (x, y) => {
      const fromBack = heading === 'east' ? x + half : half - 1 - x;
      if (y === 3) {
        const isWheel = (fromBack > 2 && fromBack < 6) || (fromBack > 15 && fromBack < 19);
        return isWheel ? INK : darken(color, 0.45);
      }
      if (y === 2 && fromBack === BUS_LENGTH - 1) return HEADLIGHT;
      if (y === 2 && fromBack === 0) return TAILLIGHT;
      return y >= -3 && y < 1 && fromBack % 5 !== 0 ? glass : color;
    });
    return outlined(image);
  }

  const image = createImage({ left: -5, right: 4, top: -half - 9, bottom: half + 1 });
  const front = half - 8;
  fillRect(image, { left: -4, right: 3, top: -half - 8, bottom: front }, (_x, y) =>
    (y + half + 8) % 7 === 3 ? stripe : roof,
  );
  fillRect(image, { left: -4, right: 3, top: front, bottom: half }, (x, y) => {
    if (y === half - 1) return x < -2 || x > 0 ? INK : darken(color, 0.45);
    if (y === half - 2 && (x === -4 || x === 2)) {
      return heading === 'south' ? HEADLIGHT : TAILLIGHT;
    }
    return y > front && y < front + 5 && x > -4 && x < 2 ? glass : color;
  });
  return outlined(image);
}

/** Traces the shape on the transparent pixels around it. */
function outlined(image: PixelImage): PixelImage {
  const { left, top, width, height, pixels } = image;
  const isSolid = (x: number, y: number) =>
    x >= left &&
    x < left + width &&
    y >= top &&
    y < top + height &&
    pixels[(y - top) * width + x - left] !== 0;
  const result = { ...image, pixels: pixels.slice() };
  fillRect(result, { left, top, right: left + width, bottom: top + height }, (x, y) => {
    if (isSolid(x, y)) return null;
    return isSolid(x - 1, y) || isSolid(x + 1, y) || isSolid(x, y - 1) || isSolid(x, y + 1)
      ? INK
      : null;
  });
  return result;
}

/** A picture of a vehicle that can be drawn at any zoom, and where it goes in meters. */
export interface Sprite {
  canvas: OffscreenCanvas;
  offset: Point;
  width: number;
  height: number;
}

/** Enlarged in advance, so that scaling it to fit the zoom only softens the pixels' edges. */
const ENLARGEMENT = 8;

export function createSprite(image: PixelImage): Sprite {
  const small = new OffscreenCanvas(image.width, image.height);
  small.getContext('2d')!.putImageData(toImageData(image), 0, 0);
  const canvas = new OffscreenCanvas(image.width * ENLARGEMENT, image.height * ENLARGEMENT);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  return {
    canvas,
    offset: { x: image.left / PIXELS_PER_METER, y: image.top / PIXELS_PER_METER },
    width: image.width / PIXELS_PER_METER,
    height: image.height / PIXELS_PER_METER,
  };
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  { canvas, offset, width, height }: Sprite,
  x: number,
  y: number,
): void {
  ctx.drawImage(canvas, x + offset.x, y + offset.y, width, height);
}
