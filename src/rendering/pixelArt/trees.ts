import { palette } from '../palette';
import { variation } from '../variation';
import type { Detail } from './detail';
import {
  darken,
  fillRect,
  lighten,
  parseColor,
  shade,
  type PixelImage,
  type PixelRect,
} from './pixels';

const LEAVES = palette.leaves.map(parseColor);
const TRUNK = parseColor(palette.trunk);
const TRUNK_HEIGHT = 5;
const RADII = [7, 8, 7];

export interface TreePlace {
  /** The foot of the trunk, in art pixels. */
  x: number;
  y: number;
  seed: number;
}

/** Everything a tree could cover, whichever kind it is. */
export function treeBounds({ x, y }: { x: number; y: number }): PixelRect {
  const radius = Math.max(...RADII);
  return { left: x - radius, right: x + radius + 1, top: y - TRUNK_HEIGHT - radius * 2, bottom: y };
}

export function drawTreeShadow(image: PixelImage, { x, y }: TreePlace): void {
  const area = { left: x - 5, right: x + 9, top: y - 3, bottom: y + 3 };
  shade(
    image,
    area,
    0.18,
    (pixelX, pixelY) => Math.hypot((pixelX - x - 2) / 7, (pixelY - y + 0.5) / 3) <= 1,
  );
}

export function drawTree(image: PixelImage, { x, y, seed }: TreePlace, detail: Detail): void {
  const kind = Math.floor(variation(seed, 7) * RADII.length);
  const radius = RADII[kind];
  const color = LEAVES[kind];
  const lit = lighten(color, 0.22);
  if (detail === 'full') {
    const trunk = { left: x - 1, right: x + 1, top: y - TRUNK_HEIGHT - 2, bottom: y };
    fillRect(image, trunk, (pixelX) => (pixelX < x ? TRUNK : darken(TRUNK, 0.3)));
  }
  const middle = y - TRUNK_HEIGHT - radius;
  const leaves = {
    left: x - radius,
    right: x + radius + 1,
    top: middle - radius,
    bottom: middle + radius + 1,
  };
  fillRect(image, leaves, (pixelX, pixelY) => {
    const acrossX = pixelX - x;
    const acrossY = pixelY - middle;
    if (Math.hypot(acrossX, acrossY) > radius) return null;
    // Lit from the northwest.
    return acrossX + acrossY * 1.3 < -radius * 0.5 ? lit : color;
  });
}
