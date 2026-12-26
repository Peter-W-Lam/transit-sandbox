import { lotSize, toWorldRect, type LotFrameRect } from '../city/lotFrame';
import type { Lot, Rect } from '../city/types';
import { palette } from './palette';
import { drawBuilding, drawBuildingShadow, ROOF_LIFT } from './pixelArt/buildings';
import type { Detail } from './pixelArt/detail';
import {
  fillRect,
  parseColor,
  stamp,
  toPixelRect,
  toPixels,
  type Color,
  type PixelImage,
  type PixelRect,
} from './pixelArt/pixels';
import { drawTree, drawTreeShadow, treeBounds, type TreePlace } from './pixelArt/trees';
import { carImage } from './pixelArt/vehicles';
import { pick, variation } from './variation';

const GRASS = parseColor(palette.grass);
const PAVING = parseColor(palette.paving);
const PATH = parseColor(palette.path);
const WATER = parseColor(palette.water);
const WATER_EDGE = parseColor(palette.waterEdge);
const PARKING = parseColor(palette.parkingAsphalt);
const STALL_LINE = parseColor(palette.roadPaint);
const CARS = palette.car.map(parseColor);

/** In meters. Roomier than real stalls, so that a full lot stays easy to look at. */
const STALL = { width: 4.3, depth: 6.5, aisle: 6 };

/** Even a full parking lot has a few free stalls. */
const FULL_LOT_SHARE = 0.86;

/** Something that stands up, and so can cover whatever is north of it. */
interface Standing {
  /** Where it meets the ground, in art pixels. */
  base: number;
  draw(): void;
}

/** `parkedShare` is how much of a parking lot's room is taken, from 0 to 1. */
export function drawLots(
  image: PixelImage,
  lots: Lot[],
  detail: Detail,
  parkedShare: (lot: Lot) => number,
): void {
  const standing: Standing[] = [];
  const trees: TreePlace[] = [];
  for (const lot of lots) {
    drawGround(image, lot, detail);
    trees.push(...(lot.use === 'park' ? parkTrees(lot) : yardTrees(lot)));
    for (const car of parkedCars(lot, parkedShare)) {
      standing.push({ base: car.y + 3, draw: () => drawParkedCar(image, car, detail) });
    }
  }
  // Shadows go under everything that stands, so they only ever fall on the ground.
  for (const tree of trees) drawTreeShadow(image, tree);
  for (const lot of lots) {
    const { building } = lot;
    if (!building) continue;
    drawBuildingShadow(image, building);
    standing.push({
      base: toPixelRect(building.footprint).bottom,
      draw: () => drawBuilding(image, building, lot, detail),
    });
  }
  for (const tree of trees) {
    standing.push({ base: tree.y, draw: () => drawTree(image, tree, detail) });
  }
  standing.sort((a, b) => a.base - b.base);
  for (const { draw } of standing) draw();
}

// Ground

function drawGround(image: PixelImage, lot: Lot, detail: Detail): void {
  const rect = toPixelRect(lot.rect);
  switch (lot.use) {
    case 'homes':
      fillRect(image, rect, GRASS);
      if (hasDriveway(lot)) fillRect(image, toPixelRect(toWorldRect(lot, drivewayOf(lot))), PATH);
      break;
    case 'jobs':
      fillRect(image, rect, PAVING);
      break;
    case 'parking':
      fillRect(image, rect, PARKING);
      if (detail === 'full') drawStallLines(image, lot);
      break;
    case 'park':
      drawPark(image, lot.rect);
      break;
  }
}

/** Houses side by side along a street. Where they are stacked, the next roof would cover it. */
function hasDriveway({ building, frontage }: Lot): boolean {
  return building?.kind === 'house' && (frontage === 'north' || frontage === 'south');
}

function drivewayOf(lot: Lot): LotFrameRect {
  return { along: lotSize(lot).width - 3.7, back: 0, width: 3, depth: 13 };
}

/** All in art pixels. */
const POND_RADIUS = 24;
const POND_PATH = 9;
const PATH_WIDTH = 8;

/** A pond in the middle, with a path around it and one to each street. */
function drawPark(image: PixelImage, rect: Rect): void {
  const area = toPixelRect(rect);
  const middle = middleOf(area);
  fillRect(image, area, (x, y) => {
    const acrossX = x + 0.5 - middle.x;
    const acrossY = y + 0.5 - middle.y;
    const reach = Math.hypot(acrossX, acrossY);
    if (reach < POND_RADIUS - 2) return WATER;
    if (reach < POND_RADIUS) return WATER_EDGE;
    if (reach < POND_RADIUS + POND_PATH) return PATH;
    const isPath = Math.min(Math.abs(acrossX), Math.abs(acrossY)) < PATH_WIDTH / 2;
    return isPath ? PATH : GRASS;
  });
}

function middleOf({ left, top, right, bottom }: PixelRect): { x: number; y: number } {
  return { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) };
}

// Trees

/** Moved south where needed, so that no tree reaches over the street to the north. */
function treeSpots({ rect, trees }: Lot): { x: number; y: number }[] {
  const highest = toPixels(rect.y) - ROOF_LIFT;
  return trees.map((tree) => {
    const spot = { x: toPixels(tree.x), y: toPixels(tree.y) };
    return { x: spot.x, y: spot.y + Math.max(0, highest - treeBounds(spot).top) };
  });
}

/** At most two for each yard, and none that would hide a building's front. */
function yardTrees(lot: Lot): TreePlace[] {
  const { building } = lot;
  if (!building || lot.trees.length === 0) return [];
  const front = toPixelRect(building.footprint);
  const most = building.kind === 'house' && variation(lot.id, 8) < 0.35 ? 2 : 1;
  if (building.kind === 'townhouse' && variation(lot.id, 8) < 0.45) return [];
  return spread(
    treeSpots(lot).filter((spot) => !overlaps(treeBounds(spot), front)),
    18,
    most,
    lot.id,
  );
}

function parkTrees(lot: Lot): TreePlace[] {
  const area = toPixelRect(lot.rect);
  const middle = middleOf(area);
  const clear = treeSpots(lot).filter((spot) => {
    const bounds = treeBounds(spot);
    const foot = Math.hypot(spot.x - middle.x, spot.y - middle.y);
    const crown = Math.hypot(spot.x - middle.x, bounds.top - middle.y);
    const pondReach = POND_RADIUS + POND_PATH + 6;
    return (
      Math.min(foot, crown) > pondReach &&
      Math.abs(spot.x - middle.x) > PATH_WIDTH + 6 &&
      (spot.y < middle.y - PATH_WIDTH || bounds.top > middle.y + PATH_WIDTH / 2)
    );
  });
  return spread(clear, 21, 18, lot.id);
}

/** Picks spots in order, skipping any that are too close to one already picked. */
function spread(
  spots: { x: number; y: number }[],
  gap: number,
  most: number,
  seed: number,
): TreePlace[] {
  const picked: TreePlace[] = [];
  for (const { x, y } of spots) {
    if (picked.length === most) break;
    if (picked.some((other) => Math.hypot(other.x - x, other.y - y) < gap)) continue;
    picked.push({ x, y, seed: seed * 31 + picked.length });
  }
  return picked;
}

function overlaps(a: PixelRect, b: PixelRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

// Parked cars

interface ParkedCar {
  /** The middle of the car, in art pixels. */
  x: number;
  y: number;
  color: Color;
}

function parkedCars(lot: Lot, parkedShare: (lot: Lot) => number): ParkedCar[] {
  const park = (space: Rect, salt: number): ParkedCar => ({
    ...middleOf(toPixelRect(space)),
    color: pick(CARS, lot.id, salt + 1000),
  });

  if (lot.use === 'parking') {
    // Each stall has its own cutoff, so cars leave one by one as the lot empties.
    const share = FULL_LOT_SHARE * parkedShare(lot);
    return parkingStalls(lot.rect).flatMap((stall, index) =>
      variation(lot.id, index) < share ? [park(stall, index)] : [],
    );
  }
  if (hasDriveway(lot) && variation(lot.id, 1) < 0.35) {
    return [park(toWorldRect(lot, { ...drivewayOf(lot), back: 3, depth: 6 }), 2)];
  }
  return [];
}

/**
 * Pairs of stall rows with an aisle between them. Cars always park facing the viewer, whichever
 * street the lot opens onto, because side by side they hide the least of each other.
 */
function parkingStalls({ x, y, width, height }: Rect): Rect[] {
  const margin = 2;
  const pairDepth = STALL.depth * 2 + STALL.aisle;
  const perRow = Math.floor((width - margin * 2) / STALL.width);
  const pairs = Math.floor((height - margin * 2) / pairDepth);
  const left = x + (width - perRow * STALL.width) / 2;
  const top = y + (height - pairs * pairDepth) / 2;
  const stalls: Rect[] = [];
  for (let pair = 0; pair < pairs; pair++) {
    for (const offset of [0, STALL.depth + STALL.aisle]) {
      for (let index = 0; index < perRow; index++) {
        stalls.push({
          x: left + index * STALL.width,
          y: top + pair * pairDepth + offset,
          width: STALL.width,
          height: STALL.depth,
        });
      }
    }
  }
  return stalls;
}

function drawStallLines(image: PixelImage, lot: Lot): void {
  for (const stall of parkingStalls(lot.rect)) {
    const rect = toPixelRect(stall);
    fillRect(image, { ...rect, right: rect.left + 1 }, STALL_LINE);
  }
}

function drawParkedCar(image: PixelImage, { x, y, color }: ParkedCar, detail: Detail): void {
  if (detail === 'full') stamp(image, carImage(color, 'south'), x, y);
  else fillRect(image, { left: x - 2, right: x + 2, top: y - 5, bottom: y + 5 }, color);
}
