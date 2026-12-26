import { describe, expect, it } from 'vitest';
import { generateCity } from '../city/generateCity';
import { generateCommuters } from '../city/generateCommuters';
import { LANE_WIDTH, type City, type Lot } from '../city/types';
import { buildOnParking } from '../game/growth';
import { BLOCK_REACH } from './drawCity';
import { drawLots } from './drawLots';
import { drawRoads } from './drawRoads';
import { createImage, toPixelRect, type PixelImage, type PixelRect } from './pixelArt/pixels';

function paint(city: City, parkedShare: (lot: Lot) => number = () => 1): PixelImage {
  const image = createImage(toPixelRect(city.bounds));
  drawRoads(image, city, 'full');
  drawLots(image, city.lots, 'full', parkedShare);
  return image;
}

/** How many pixels differ between two pictures of the same city, counting only some of them. */
function countDifferences(
  a: PixelImage,
  b: PixelImage,
  isCounted: (x: number, y: number) => boolean = () => true,
): number {
  let count = 0;
  a.pixels.forEach((color, index) => {
    if (color === b.pixels[index]) return;
    if (isCounted(a.left + (index % a.width), a.top + Math.floor(index / a.width))) count++;
  });
  return count;
}

const isOutside = (rect: PixelRect) => (x: number, y: number) =>
  x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom;

describe('drawLots', () => {
  // Cars and bus lines are drawn on top of the map, so they would drive over anything that did.
  it.each([1, 7, 23])('never covers a street, in city %i', (seed) => {
    const city = generateCity(seed);
    const streets = createImage(toPixelRect(city.bounds));
    drawRoads(streets, city, 'full');
    const roadways = city.segments.map((segment) => {
      const { x, y } = city.intersections[segment.from];
      const half = (segment.carLanes * LANE_WIDTH) / 2;
      return toPixelRect(
        segment.orientation === 'horizontal'
          ? { x, y: y - half, width: segment.length, height: half * 2 }
          : { x: x - half, y, width: half * 2, height: segment.length },
      );
    });
    const isRoadway = new Uint8Array(streets.pixels.length);
    for (const rect of roadways) {
      for (let y = rect.top; y < rect.bottom; y++) {
        isRoadway.fill(1, y * streets.width + rect.left, y * streets.width + rect.right);
      }
    }
    const painted = paint(city);
    expect(countDifferences(painted, streets)).toBeGreaterThan(0);
    const isStreet = (x: number, y: number) => isRoadway[y * streets.width + x] === 1;
    expect(countDifferences(painted, streets, isStreet)).toBe(0);
  });

  it('shows fewer cars as a parking lot empties, and only changes that lot', () => {
    const city = generateCity();
    const lot = city.lots.find(({ use }) => use === 'parking')!;
    const paintWith = (share: number) => paint(city, ({ id }) => (id === lot.id ? share : 1));
    const [empty, half, full] = [0, 0.5, 1].map(paintWith);

    expect(countDifferences(half, empty)).toBeGreaterThan(0);
    expect(countDifferences(full, empty)).toBeGreaterThan(countDifferences(half, empty));
    expect(countDifferences(full, empty, isOutside(toPixelRect(lot.rect)))).toBe(0);
  });

  it('keeps a new building within the part of the map that is painted again', () => {
    const city = generateCity();
    const before = paint(city);
    for (const lot of city.lots.filter(({ use }) => use === 'parking').slice(0, 6)) {
      const { city: grown } = buildOnParking(city, generateCommuters(city), [lot.id]);
      const { x, y, width, height } = city.blocks[lot.blockId].rect;
      const repainted = toPixelRect({
        x: x - BLOCK_REACH,
        y: y - BLOCK_REACH,
        width: width + BLOCK_REACH * 2,
        height: height + BLOCK_REACH * 2,
      });
      const after = paint(grown);
      expect(countDifferences(after, before)).toBeGreaterThan(0);
      expect(countDifferences(after, before, isOutside(repainted))).toBe(0);
    }
  });
});
