import type { Rect } from '../../city/types';

// The city is painted one pixel at a time, in "art pixels" of half a meter each. Positions are in
// art pixels from the world's origin, so the same spot has the same position in every image.

export const PIXELS_PER_METER = 2;

/** Packed the way image data stores it, so a whole pixel can be written at once. */
export type Color = number;

/** A color, or a function that picks one by position. Null leaves the pixel as it was. */
export type Paint = Color | ((x: number, y: number) => Color | null);

/** The part of the world an image covers, and its pixels. 0 is transparent. */
export interface PixelImage {
  left: number;
  top: number;
  width: number;
  height: number;
  pixels: Uint32Array<ArrayBuffer>;
}

export interface PixelRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function createImage({ left, top, right, bottom }: PixelRect): PixelImage {
  const width = right - left;
  const height = bottom - top;
  return { left, top, width, height, pixels: new Uint32Array(width * height) };
}

export function toImageData({ pixels, width, height }: PixelImage): ImageData {
  return new ImageData(new Uint8ClampedArray(pixels.buffer), width, height);
}

export function toPixels(meters: number): number {
  return Math.round(meters * PIXELS_PER_METER);
}

export function toPixelRect({ x, y, width, height }: Rect): PixelRect {
  return {
    left: toPixels(x),
    top: toPixels(y),
    right: toPixels(x + width),
    bottom: toPixels(y + height),
  };
}

/** From a CSS color like #aabbcc. */
export function parseColor(hex: string): Color {
  const value = parseInt(hex.slice(1), 16);
  return pack(value >> 16, (value >> 8) & 255, value & 255);
}

function pack(red: number, green: number, blue: number): Color {
  return ((255 << 24) | (blue << 16) | (green << 8) | red) >>> 0;
}

export function mix(from: Color, to: Color, share: number): Color {
  const channel = (shift: number) => {
    const start = (from >> shift) & 255;
    return Math.round(start + (((to >> shift) & 255) - start) * share);
  };
  return pack(channel(0), channel(8), channel(16));
}

const INK = parseColor('#2b2438');
const WHITE = parseColor('#ffffff');

export const darken = (color: Color, share: number) => mix(color, INK, share);
export const lighten = (color: Color, share: number) => mix(color, WHITE, share);

/** Anything outside the image is skipped. */
export function fillRect(image: PixelImage, rect: PixelRect, paint: Paint): void {
  const left = Math.max(rect.left, image.left);
  const right = Math.min(rect.right, image.left + image.width);
  const top = Math.max(rect.top, image.top);
  const bottom = Math.min(rect.bottom, image.top + image.height);
  for (let y = top; y < bottom; y++) {
    const row = (y - image.top) * image.width - image.left;
    for (let x = left; x < right; x++) {
      const color = typeof paint === 'function' ? paint(x, y) : paint;
      if (color !== null) image.pixels[row + x] = color;
    }
  }
}

/** Darkens what is already there, wherever `isInside` says so. */
export function shade(
  image: PixelImage,
  rect: PixelRect,
  share: number,
  isInside: (x: number, y: number) => boolean,
): void {
  fillRect(image, rect, (x, y) => {
    if (!isInside(x, y)) return null;
    return darken(image.pixels[(y - image.top) * image.width + x - image.left], share);
  });
}

/** Copies an image onto another one with its origin at `x`, `y`. */
export function stamp(image: PixelImage, from: PixelImage, x: number, y: number): void {
  const rect = {
    left: x + from.left,
    top: y + from.top,
    right: x + from.left + from.width,
    bottom: y + from.top + from.height,
  };
  fillRect(image, rect, (pixelX, pixelY) => {
    const color = from.pixels[(pixelY - rect.top) * from.width + pixelX - rect.left];
    return color === 0 ? null : color;
  });
}
