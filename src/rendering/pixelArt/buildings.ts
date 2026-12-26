import type { Building, Lot, Rect } from '../../city/types';
import { palette } from '../palette';
import { pick, variation } from '../variation';
import type { Detail } from './detail';
import {
  darken,
  fillRect,
  lighten,
  parseColor,
  shade,
  toPixelRect,
  type Color,
  type Paint,
  type PixelImage,
} from './pixels';

// Buildings are seen from the south and above: a front wall facing the viewer, with the roof
// behind it. The front stands inside the building's own footprint instead of rising above it, so
// however tall a building looks, it never covers a street.

/** How far a roof reaches north of the footprint, over the yard or sidewalk. In art pixels. */
export const ROOF_LIFT = 6;

const FLOOR = 8;
const SHOP_HEIGHT = 9;
const SHADOW_LENGTH = 6;
const SHADOW_STRENGTH = 0.18;

const WINDOW = parseColor(palette.window);
const DOOR = parseColor(palette.door);
const HOUSE_WALLS = palette.houseWall.map(parseColor);
const HOUSE_ROOFS = palette.houseRoof.map(parseColor);
const BRICKS = palette.brick.map(parseColor);
const FLAT_ROOFS = palette.flatRoof.map(parseColor);
const AWNINGS = palette.awning.map(parseColor);
const GLASS = palette.glassTower.map(parseColor);
const GLASS_ROOF = parseColor(palette.glassTowerRoof);
const STONE = palette.stoneTower.map(parseColor);
const CROWN = parseColor(palette.towerCrown);
const GARDEN = parseColor(palette.roofGarden);
const ROOF_UNIT = parseColor(palette.roofUnit);

/** Falls to the east, over whatever is on the ground. */
export function drawBuildingShadow(image: PixelImage, building: Building): void {
  const { right, top, bottom } = toPixelRect(building.footprint);
  const area = { left: right, right: right + SHADOW_LENGTH, top: top + 2, bottom };
  // Slants the far end, so it reads as a shadow and not as part of the building.
  shade(image, area, SHADOW_STRENGTH, (x, y) => y - area.top >= x - area.left);
}

export function drawBuilding(
  image: PixelImage,
  building: Building,
  lot: Lot,
  detail: Detail,
): void {
  switch (building.kind) {
    case 'house':
      drawHouse(image, building, lot, detail);
      break;
    case 'townhouse':
      drawTownhouse(image, building, lot, detail);
      break;
    case 'midrise':
      drawMidrise(image, building, lot, detail);
      break;
    case 'tower':
      drawTower(image, building, lot, detail);
      break;
  }
}

/** How tall the front wall of a building looks, in art pixels. Far fewer floors than it has. */
function frontHeight({ kind, floors, footprint }: Building): number {
  const total = totalHeight(footprint);
  switch (kind) {
    case 'house':
      return floors === 1 ? 9 : 12;
    case 'townhouse':
      // Where they are stacked up a side street, each hides the bottom of the one behind it. This
      // is just tall enough to keep a row of windows in sight.
      if (total < 30) return 16;
      return floors <= 2 ? 12 : 18;
    case 'midrise':
      return Math.min(SHOP_HEIGHT + FLOOR * Math.round(floors / 2), total - 16);
    case 'tower':
      return Math.min(FLOOR * Math.round(3 + floors / 8), total - 24);
  }
}

/** From the bottom of the front wall to the back of the roof. */
function totalHeight(footprint: Rect): number {
  const { top, bottom } = toPixelRect(footprint);
  return bottom - top + ROOF_LIFT;
}

/** The front wall, counting up from the ground and across from its left end. */
type WallPaint = (across: number, up: number) => Color;

interface Box {
  left: number;
  right: number;
  /** Where the front wall meets the ground, or the roof it stands on. */
  base: number;
  front: number;
  roof: number;
}

/** A block with a flat roof. */
function drawBox(image: PixelImage, box: Box, roof: Paint, wall: WallPaint): void {
  const { left, right, base } = box;
  const wallTop = base - box.front;
  fillRect(image, { left, right, top: wallTop - box.roof, bottom: wallTop }, roof);
  fillRect(image, { left, right, top: wallTop, bottom: base }, (x, y) =>
    wall(x - left, base - 1 - y),
  );
}

/** A flat roof with a light rim. */
function rimmedRoof({ left, right, base, front, roof }: Box, color: Color): Paint {
  const rim = lighten(color, 0.45);
  const bottom = base - front;
  const top = bottom - roof;
  return (x, y) => (x === left || x === right - 1 || y === top || y === bottom - 1 ? rim : color);
}

/** Whether each column of a wall is part of a window. Windows are spread evenly. */
function windowColumns(width: number, windowWidth = 4, spacing = 10): boolean[] {
  const count = Math.max(1, Math.floor((width - 3) / spacing));
  const step = width / count;
  const columns = new Array<boolean>(width).fill(false);
  for (let index = 0; index < count; index++) {
    const start = Math.round((index + 0.5) * step - windowWidth / 2);
    columns.fill(true, start, start + windowWidth);
  }
  return columns;
}

const isWindowRow = (up: number) => up % FLOOR >= 2 && up % FLOOR < 6;

function plainWall(color: Color): WallPaint {
  const shaded = darken(color, 0.12);
  return () => shaded;
}

function windowedWall(color: Color, width: number, height: number): WallPaint {
  const columns = windowColumns(width);
  const trim = lighten(color, 0.35);
  return (across, up) => {
    if (up >= height - 2) return trim;
    return columns[across] && isWindowRow(up) ? WINDOW : color;
  };
}

// Houses

function drawHouse(image: PixelImage, building: Building, lot: Lot, detail: Detail): void {
  const { left, right, bottom } = toPixelRect(building.footprint);
  const width = right - left;
  const front = frontHeight(building);
  const roof = totalHeight(building.footprint) - front;
  const wallColor = pick(HOUSE_WALLS, lot.id, 1);
  // Most of a block shares a roof color, which keeps whole neighborhoods calm.
  const roofColor =
    variation(lot.id, 2) < 0.7 ? pick(HOUSE_ROOFS, lot.blockId, 0) : pick(HOUSE_ROOFS, lot.id, 0);

  fillRect(
    image,
    { left, right, top: bottom - front, bottom },
    detail === 'full'
      ? houseFront(wallColor, left, bottom, width, front, lot.frontage === 'south')
      : darken(wallColor, 0.05),
  );

  // The ridge runs across. The near slope is bigger because it faces the viewer.
  const eave = bottom - front + 1;
  const top = bottom - front - roof;
  const ridge = top + Math.round((eave - top) * 0.36);
  const farSlope = lighten(roofColor, 0.16);
  const ridgeColor = lighten(roofColor, 0.42);
  const eaveColor = darken(roofColor, 0.2);
  fillRect(image, { left: left - 1, right: right + 1, top, bottom: eave }, (_x, y) => {
    if (y === ridge) return ridgeColor;
    if (y === eave - 1) return eaveColor;
    return y < ridge ? farSlope : roofColor;
  });

  if (detail === 'full' && variation(lot.id, 3) < 0.4) {
    const chimney = right - 7;
    const sides = { left: chimney, right: chimney + 4, top: ridge - 4, bottom: ridge + 4 };
    fillRect(image, sides, eaveColor);
    fillRect(image, { ...sides, bottom: ridge - 2 }, ridgeColor);
  }
}

function houseFront(
  wall: Color,
  left: number,
  bottom: number,
  width: number,
  height: number,
  hasDoor: boolean,
): Paint {
  const columns = windowColumns(width, 4, 8);
  const doorLeft = Math.round(width / 2) - 2;
  const windowTop = height - 3;
  return (x, y) => {
    const across = x - left;
    const up = bottom - 1 - y;
    if (hasDoor && across >= doorLeft - 2 && across < doorLeft + 6) {
      return across >= doorLeft && across < doorLeft + 4 && up < 6 ? DOOR : wall;
    }
    return columns[across] && up >= windowTop - 4 && up < windowTop ? WINDOW : wall;
  };
}

function drawTownhouse(image: PixelImage, building: Building, lot: Lot, detail: Detail): void {
  const { left, right, bottom } = toPixelRect(building.footprint);
  const front = frontHeight(building);
  const box = { left, right, base: bottom, front, roof: totalHeight(building.footprint) - front };
  const color = pick(BRICKS, lot.id, 0);
  const wall =
    detail === 'full' ? windowedWall(color, right - left, front) : plainWall(color);
  drawBox(image, box, rimmedRoof(box, pick(FLAT_ROOFS, lot.blockId, 1)), wall);
  if (detail === 'full' && lot.frontage === 'south') {
    fillRect(image, { left: left + 2, right: left + 6, top: bottom - 6, bottom }, DOOR);
  }
}

// Offices and shops

function drawMidrise(image: PixelImage, building: Building, lot: Lot, detail: Detail): void {
  const { left, right, bottom } = toPixelRect(building.footprint);
  const front = frontHeight(building);
  const box = { left, right, base: bottom, front, roof: totalHeight(building.footprint) - front };
  const color = pick(BRICKS, lot.id, 0);
  const wall =
    detail === 'full' ? shopWall(color, right - left, front, lot.id) : plainWall(color);
  drawBox(image, box, rimmedRoof(box, pick(FLAT_ROOFS, lot.id, 1)), wall);
  drawRoofExtra(image, box, lot.id, detail);
}

function shopWall(color: Color, width: number, height: number, id: number): WallPaint {
  const upper = windowedWall(color, width, height - SHOP_HEIGHT);
  const awning = pick(AWNINGS, id, 2);
  const glass = lighten(WINDOW, 0.4);
  return (across, up) => {
    if (up >= SHOP_HEIGHT) return upper(across, up - SHOP_HEIGHT);
    if (up >= SHOP_HEIGHT - 3) return awning;
    return across % 12 === 0 || across === width - 1 ? color : glass;
  };
}

/** At most one thing per roof: a garden, an air conditioner, or nothing. */
function drawRoofExtra(image: PixelImage, box: Box, id: number, detail: Detail): void {
  const bottom = box.base - box.front;
  const top = bottom - box.roof;
  const chance = variation(id, 5);
  if (chance < 0.25) {
    const garden = { left: box.left + 5, right: box.right - 5, top: top + 5, bottom: bottom - 5 };
    fillRect(image, garden, GARDEN);
  } else if (chance < 0.6 && detail === 'full') {
    const unit = { left: box.right - 15, right: box.right - 6, top: top + 5, bottom: top + 14 };
    fillRect(image, unit, darken(ROOF_UNIT, 0.22));
    fillRect(image, { ...unit, bottom: top + 11 }, ROOF_UNIT);
  }
}

// Towers

/** The lower floors take up the whole footprint, and the rest is narrower. */
const PODIUM_FRONT = FLOOR * 2;
const SHAFT_INSET = 6;

function drawTower(image: PixelImage, building: Building, lot: Lot, detail: Detail): void {
  const { left, right, bottom } = toPixelRect(building.footprint);
  const total = totalHeight(building.footprint);
  const shaftFront = frontHeight(building) - PODIUM_FRONT;
  const podium: Box = {
    left,
    right,
    base: bottom,
    front: PODIUM_FRONT,
    roof: total - PODIUM_FRONT - 8,
  };
  const shaft: Box = {
    left: left + SHAFT_INSET,
    right: right - SHAFT_INSET,
    base: bottom - PODIUM_FRONT - SHAFT_INSET,
    front: shaftFront,
    roof: Math.min(total - PODIUM_FRONT - SHAFT_INSET - shaftFront, 32),
  };

  if (variation(lot.id, 6) < 0.6) {
    const color = pick(GLASS, lot.id, 0);
    const wall = (box: Box) => glassWall(color, box.front, detail);
    drawBox(image, podium, rimmedRoof(podium, darken(GLASS_ROOF, 0.12)), wall(podium));
    drawBox(image, shaft, rimmedRoof(shaft, GLASS_ROOF), wall(shaft));
    return;
  }

  const color = pick(STONE, lot.id, 0);
  const wall = (box: Box) =>
    detail === 'full' ? windowedWall(color, box.right - box.left, box.front) : plainWall(color);
  drawBox(image, podium, rimmedRoof(podium, darken(color, 0.08)), wall(podium));
  drawBox(image, shaft, rimmedRoof(shaft, lighten(color, 0.2)), wall(shaft));

  const middle = Math.round((left + right) / 2);
  const crown: Box = {
    left: middle - 7,
    right: middle + 7,
    base: shaft.base - shaft.front - Math.round(shaft.roof / 2) + 6,
    front: 5,
    roof: 8,
  };
  drawBox(image, crown, lighten(CROWN, 0.35), () => CROWN);
}

/** Bands of glass, with a darker line at each floor. */
function glassWall(color: Color, height: number, detail: Detail): WallPaint {
  if (detail === 'simple') return () => color;
  const rim = lighten(color, 0.6);
  const line = darken(color, 0.15);
  return (_across, up) => (up === height - 1 ? rim : up % FLOOR < 2 ? line : color);
}
