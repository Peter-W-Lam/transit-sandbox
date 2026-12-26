import { lotSize, toWorldRect, type LotFrameRect } from '../city/lotFrame';
import { FLOOR_HEIGHT, type Building, type Lot, type Rect } from '../city/types';
import type { DrawingContext } from './drawingContext';
import { palette } from './palette';
import { pick, variation } from './variation';

const CAR = { length: 4.4, width: 1.9 };
const STALL = { width: 2.7, depth: 5.2, aisle: 6 };

/** Below this zoom, windows on parked cars are too small to see. */
const CAR_DETAIL_MIN_ZOOM = 5;

/** Even a full parking lot has a few free stalls. */
const FULL_LOT_SHARE = 0.86;

/** `parkedShare` is how much of a parking lot's room is taken, from 0 to 1. */
export function drawLots(
  ctx: DrawingContext,
  lots: Lot[],
  zoom: number,
  parkedShare: (lot: Lot) => number,
): void {
  for (const lot of lots) drawGround(ctx, lot);
  for (const lot of lots) drawParkedCars(ctx, lot, zoom, parkedShare);
  drawTrees(ctx, lots);
  // Shadows go under every roof, so they only ever fall on the ground.
  drawBuildingShadows(ctx, lots);
  for (const lot of lots) {
    if (lot.building) drawBuilding(ctx, lot.building, lot);
  }
}

function fillRect(ctx: DrawingContext, rect: Rect): void {
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
}

function fillOnLot(ctx: DrawingContext, lot: Lot, local: LotFrameRect): void {
  fillRect(ctx, toWorldRect(lot, local));
}

function inset(rect: Rect, amount: number): Rect {
  return {
    x: rect.x + amount,
    y: rect.y + amount,
    width: rect.width - amount * 2,
    height: rect.height - amount * 2,
  };
}

// Ground

function drawGround(ctx: DrawingContext, lot: Lot): void {
  switch (lot.use) {
    case 'homes':
      ctx.fillStyle = pick(palette.grass, lot.id, 0);
      fillRect(ctx, lot.rect);
      if (lot.building?.kind === 'house') {
        ctx.fillStyle = palette.driveway;
        fillOnLot(ctx, lot, drivewayOf(lot));
      }
      break;
    case 'jobs':
      ctx.fillStyle = palette.paving;
      fillRect(ctx, lot.rect);
      break;
    case 'parking':
      drawParkingLot(ctx, lot);
      break;
    case 'park':
      drawPark(ctx, lot.rect);
      break;
  }
}

function drivewayOf(lot: Lot): LotFrameRect {
  return { along: lotSize(lot).width - 3.7, back: 0, width: 2.9, depth: 15 };
}

function drawParkingLot(ctx: DrawingContext, lot: Lot): void {
  ctx.fillStyle = palette.paving;
  fillRect(ctx, lot.rect);
  ctx.fillStyle = palette.parkingAsphalt;
  fillRect(ctx, inset(lot.rect, 0.8));

  ctx.fillStyle = palette.laneMarking;
  for (const stall of parkingStalls(lot)) {
    fillOnLot(ctx, lot, { ...stall, along: stall.along - 0.07, width: 0.14 });
  }
}

function drawPark(ctx: DrawingContext, rect: Rect): void {
  const { x, y, width, height } = rect;
  ctx.fillStyle = palette.park;
  fillRect(ctx, rect);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.strokeStyle = palette.parkPath;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + width, y + height);
  ctx.moveTo(x + width, y);
  ctx.lineTo(x, y + height);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = palette.parkPath;
  ctx.beginPath();
  ctx.arc(x + width / 2, y + height / 2, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.park;
  ctx.beginPath();
  ctx.arc(x + width / 2, y + height / 2, 6, 0, Math.PI * 2);
  ctx.fill();
}

// Parked cars

/** Pairs of stall rows facing a shared aisle, repeated toward the back of the lot. */
function parkingStalls(lot: Lot): LotFrameRect[] {
  const { width, depth } = lotSize(lot);
  const margin = 1.6;
  const perRow = Math.floor((width - margin * 2) / STALL.width);
  const moduleDepth = STALL.depth * 2 + STALL.aisle;
  const firstAlong = (width - perRow * STALL.width) / 2;
  const stalls: LotFrameRect[] = [];
  for (let back = margin; back + moduleDepth <= depth; back += moduleDepth) {
    for (const rowBack of [back, back + STALL.depth + STALL.aisle]) {
      for (let index = 0; index < perRow; index++) {
        stalls.push({
          along: firstAlong + index * STALL.width,
          back: rowBack,
          width: STALL.width,
          depth: STALL.depth,
        });
      }
    }
  }
  return stalls;
}

function drawParkedCars(
  ctx: DrawingContext,
  lot: Lot,
  zoom: number,
  parkedShare: (lot: Lot) => number,
): void {
  if (lot.use === 'parking') {
    // Each stall has its own cutoff, so cars leave one by one as the lot empties.
    const share = FULL_LOT_SHARE * parkedShare(lot);
    parkingStalls(lot).forEach((stall, index) => {
      if (variation(lot.id, index) < share) drawCarIn(ctx, lot, stall, index, zoom);
    });
  } else if (lot.building?.kind === 'house' && variation(lot.id, 1) < 0.75) {
    const driveway = drivewayOf(lot);
    drawCarIn(ctx, lot, { ...driveway, back: 1.5, depth: 6 }, 2, zoom);
  }
}

function drawCarIn(
  ctx: DrawingContext,
  lot: Lot,
  space: LotFrameRect,
  salt: number,
  zoom: number,
): void {
  const along = space.along + (space.width - CAR.width) / 2;
  const back = space.back + (space.depth - CAR.length) / 2;
  const body = toWorldRect(lot, { along, back, width: CAR.width, depth: CAR.length });
  ctx.fillStyle = pick(palette.car, lot.id, salt + 1000);

  if (zoom < CAR_DETAIL_MIN_ZOOM) {
    fillRect(ctx, body);
    return;
  }
  ctx.beginPath();
  ctx.roundRect(body.x, body.y, body.width, body.height, 0.5);
  ctx.fill();
  ctx.fillStyle = palette.carWindow;
  for (const [offset, depth] of [[1.1, 0.75], [3.1, 0.6]]) {
    fillOnLot(ctx, lot, { along: along + 0.2, back: back + offset, width: CAR.width - 0.4, depth });
  }
}

// Trees

function drawTrees(ctx: DrawingContext, lots: Lot[]): void {
  const shadows = new Path2D();
  const canopies = palette.tree.map((color) => ({ color, path: new Path2D() }));
  const addCircle = (path: Path2D, x: number, y: number, radius: number) => {
    path.moveTo(x + radius, y);
    path.arc(x, y, radius, 0, Math.PI * 2);
  };

  for (const lot of lots) {
    lot.trees.forEach((tree, index) => {
      addCircle(shadows, tree.x + 1.3, tree.y + 1.3, tree.radius);
      addCircle(pick(canopies, lot.id, index).path, tree.x, tree.y, tree.radius);
    });
  }

  ctx.fillStyle = palette.shadow;
  ctx.fill(shadows);
  for (const { color, path } of canopies) {
    ctx.fillStyle = color;
    ctx.fill(path);
  }
}

// Buildings

/** Towers rise from a wider base. This is the part that keeps going up. */
function towerShaft(footprint: Rect): Rect {
  return inset(footprint, Math.min(footprint.width, footprint.height) * 0.17);
}

/** Grows slower than real height, so towers read as tall without darkening whole blocks. */
function shadowLength(floors: number): number {
  return 1.4 * Math.sqrt(floors * FLOOR_HEIGHT);
}

const TOWER_BASE_FLOORS = 4;

function drawBuildingShadows(ctx: DrawingContext, lots: Lot[]): void {
  // One path for all of them, so overlapping shadows don't get darker.
  ctx.beginPath();
  for (const { building } of lots) {
    if (!building) continue;
    const { footprint, floors, kind } = building;
    if (kind === 'tower') {
      addShadow(ctx, footprint, shadowLength(TOWER_BASE_FLOORS));
      addShadow(ctx, towerShaft(footprint), shadowLength(floors));
    } else {
      addShadow(ctx, footprint, shadowLength(floors));
    }
  }
  ctx.fillStyle = palette.shadow;
  ctx.fill();
}

/** The area a box sweeps as its roof is offset to the southeast. */
function addShadow(ctx: DrawingContext, rect: Rect, length: number): void {
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  ctx.moveTo(rect.x, rect.y);
  ctx.lineTo(right, rect.y);
  ctx.lineTo(right + length, rect.y + length);
  ctx.lineTo(right + length, bottom + length);
  ctx.lineTo(rect.x + length, bottom + length);
  ctx.lineTo(rect.x, bottom);
  ctx.closePath();
}

function drawBuilding(
  ctx: DrawingContext,
  building: Building,
  lot: Lot,
): void {
  const { footprint } = building;
  switch (building.kind) {
    case 'house':
      ctx.fillStyle = pick(palette.houseRoof, lot.id, 3);
      fillRect(ctx, footprint);
      drawPitchedRoofShade(ctx, footprint);
      break;
    case 'townhouse':
      drawFlatRoof(ctx, footprint, pick(palette.townhouseRoof, lot.id, 3));
      drawRoofUnits(ctx, footprint, lot.id, 1, 1.4);
      break;
    case 'midrise':
      drawFlatRoof(ctx, footprint, pick(palette.midriseRoof, lot.id, 3));
      drawRoofUnits(ctx, footprint, lot.id, 4, 3);
      break;
    case 'tower': {
      const shaft = towerShaft(footprint);
      const color = pick(palette.towerRoof, lot.id, 3);
      drawFlatRoof(ctx, footprint, palette.midriseRoof[1]);
      ctx.save();
      ctx.beginPath();
      ctx.rect(footprint.x, footprint.y, footprint.width, footprint.height);
      ctx.clip();
      ctx.beginPath();
      addShadow(ctx, shaft, shadowLength(building.floors - TOWER_BASE_FLOORS));
      ctx.fillStyle = palette.shadow;
      ctx.fill();
      ctx.restore();
      drawFlatRoof(ctx, shaft, color);
      drawRoofUnits(ctx, shaft, lot.id, 3, 5);
      break;
    }
  }
}

/** Darkens the half of the roof facing away from the light, which leaves a ridge line. */
function drawPitchedRoofShade(ctx: DrawingContext, rect: Rect): void {
  ctx.fillStyle = palette.roofShade;
  if (rect.width >= rect.height) {
    ctx.fillRect(rect.x, rect.y + rect.height / 2, rect.width, rect.height / 2);
  } else {
    ctx.fillRect(rect.x + rect.width / 2, rect.y, rect.width / 2, rect.height);
  }
}

function drawFlatRoof(
  ctx: DrawingContext,
  rect: Rect,
  color: string,
): void {
  ctx.fillStyle = color;
  fillRect(ctx, rect);
  const edge = inset(rect, 0.35);
  ctx.strokeStyle = palette.roofEdge;
  ctx.lineWidth = 0.5;
  ctx.strokeRect(edge.x, edge.y, edge.width, edge.height);
}

function drawRoofUnits(
  ctx: DrawingContext,
  roof: Rect,
  id: number,
  count: number,
  size: number,
): void {
  const area = inset(roof, 1.5);
  // Each unit gets its own slice of the roof's longer side, so they never overlap.
  const isWide = area.width >= area.height;
  const cellWidth = isWide ? area.width / count : area.width;
  const cellHeight = isWide ? area.height : area.height / count;
  for (let index = 0; index < count; index++) {
    const cellX = area.x + (isWide ? index * cellWidth : 0);
    const cellY = area.y + (isWide ? 0 : index * cellHeight);
    const width = size * (0.8 + variation(id, index + 10) * 0.6);
    const height = size * (0.8 + variation(id, index + 20) * 0.6);
    const x = cellX + variation(id, index + 30) * (cellWidth - width);
    const y = cellY + variation(id, index + 40) * (cellHeight - height);
    ctx.fillStyle = palette.roofShade;
    ctx.fillRect(x + 0.6, y + 0.6, width, height);
    ctx.fillStyle = palette.roofUnit;
    ctx.fillRect(x, y, width, height);
  }
}
