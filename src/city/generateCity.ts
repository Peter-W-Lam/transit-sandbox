import { lotSize, toWorldRect } from './lotFrame';
import { createRandom, type Random } from './random';
import {
  LANE_WIDTH,
  type Block,
  type Building,
  type BuildingKind,
  type City,
  type Intersection,
  type Lot,
  type Rect,
  type RoadSegment,
  type Side,
  type Tree,
} from './types';

const DEFAULT_SEED = 7;

/** Blocks per side. There is one more street line than there are blocks. */
const GRID_SIZE = 10;
const BLOCK_SIZE = { min: 84, max: 100 };

const LOCAL_STREET = { carLanes: 2, sidewalk: 3.5 };
const ARTERIAL_STREET = { carLanes: 4, sidewalk: 4 };
const ARTERIAL_LINES = new Set([2, 5, 8]);

/**
 * Where the jobs are, in blocks from the northwest corner: downtown, and a smaller center across
 * town. The numbers after that are how far each ring of buildings reaches from the middle.
 * Houses fill the rest.
 */
const JOB_CENTERS = [
  { column: 2.9, row: 3.1, towers: 1.5, midrises: 2.35, townhouses: 3.4 },
  { column: 7.3, row: 7.2, towers: 1, midrises: 1.75, townhouses: 2.7 },
];

const PARK_CHANCE = 0.07;
const PARKING_CHANCE = 0.28;

/** Distance from the street where every home's backyard is clear of the building. */
const BACKYARD_START = 25;

/** Roughly how much street edge each building kind takes up. */
const LOT_WIDTH: Record<BuildingKind, number> = {
  house: 15.5,
  townhouse: 9.5,
  midrise: 30,
  tower: 46,
};

interface StreetLine {
  center: number;
  width: number;
  carLanes: number;
}

export function generateCity(seed = DEFAULT_SEED): City {
  const random = createRandom(seed);
  const columnLines = layOutStreetLines(random);
  const rowLines = layOutStreetLines(random);

  const { blocks, lots } = createBlocks(columnLines, rowLines, random);
  return {
    bounds: rectBetween(outerEdges(columnLines), outerEdges(rowLines)),
    intersections: createIntersections(columnLines, rowLines),
    segments: createSegments(columnLines, rowLines),
    blocks,
    lots,
  };
}

function layOutStreetLines(random: Random): StreetLine[] {
  const lines: StreetLine[] = [];
  let edge = 0;
  for (let index = 0; index <= GRID_SIZE; index++) {
    const { carLanes, sidewalk } = ARTERIAL_LINES.has(index) ? ARTERIAL_STREET : LOCAL_STREET;
    const width = carLanes * LANE_WIDTH + sidewalk * 2;
    lines.push({ center: edge + width / 2, width, carLanes });
    edge += width + Math.round(random.range(BLOCK_SIZE.min, BLOCK_SIZE.max));
  }
  return lines;
}

// Ids follow from grid position, so blocks can find the streets around them.

const LINES = GRID_SIZE + 1;
const HORIZONTAL_SEGMENT_COUNT = LINES * GRID_SIZE;

const intersectionId = (column: number, row: number) => row * LINES + column;
const horizontalSegmentId = (column: number, row: number) => row * GRID_SIZE + column;
const verticalSegmentId = (column: number, row: number) =>
  HORIZONTAL_SEGMENT_COUNT + row * LINES + column;

function createIntersections(columnLines: StreetLine[], rowLines: StreetLine[]): Intersection[] {
  return rowLines.flatMap((rowLine, row) =>
    columnLines.map((columnLine, column) => ({
      id: intersectionId(column, row),
      x: columnLine.center,
      y: rowLine.center,
    })),
  );
}

function createSegments(columnLines: StreetLine[], rowLines: StreetLine[]): RoadSegment[] {
  const segments: RoadSegment[] = [];
  rowLines.forEach((line, row) => {
    for (let column = 0; column < GRID_SIZE; column++) {
      segments.push({
        id: horizontalSegmentId(column, row),
        from: intersectionId(column, row),
        to: intersectionId(column + 1, row),
        orientation: 'horizontal',
        length: columnLines[column + 1].center - columnLines[column].center,
        width: line.width,
        carLanes: line.carLanes,
      });
    }
  });
  for (let row = 0; row < GRID_SIZE; row++) {
    columnLines.forEach((line, column) => {
      segments.push({
        id: verticalSegmentId(column, row),
        from: intersectionId(column, row),
        to: intersectionId(column, row + 1),
        orientation: 'vertical',
        length: rowLines[row + 1].center - rowLines[row].center,
        width: line.width,
        carLanes: line.carLanes,
      });
    });
  }
  return segments;
}

function createBlocks(
  columnLines: StreetLine[],
  rowLines: StreetLine[],
  random: Random,
): { blocks: Block[]; lots: Lot[] } {
  const blocks: Block[] = [];
  const lots: Lot[] = [];

  for (let row = 0; row < GRID_SIZE; row++) {
    for (let column = 0; column < GRID_SIZE; column++) {
      const id = blocks.length;
      const rect = rectBetween(innerEdges(columnLines, column), innerEdges(rowLines, row));
      const kind = pickBuildingKind(column, row, random);
      const isHomes = kind === 'house' || kind === 'townhouse';
      const use = !isHomes ? 'jobs' : random.chance(PARK_CHANCE) ? 'park' : 'homes';

      const parcels =
        use === 'park'
          ? [{ rect, frontage: 'north' as Side }]
          : splitIntoParcels(rect, LOT_WIDTH[kind], random.chance(0.5));

      const blockLots = parcels.map((parcel, index): Lot => {
        const base = {
          ...parcel,
          id: lots.length + index,
          blockId: id,
          segmentId: segmentOnSide(column, row, parcel.frontage),
        };
        if (use === 'park') {
          return { ...base, use, building: null, trees: plantPark(rect, random) };
        }
        if (use === 'jobs' && random.chance(PARKING_CHANCE)) {
          return { ...base, use: 'parking', building: null, trees: [] };
        }
        const building = createBuilding(kind, parcel, random);
        return { ...base, use, building, trees: plantBackyard(kind, parcel, random) };
      });

      lots.push(...blockLots);
      blocks.push({ id, column, row, use, rect, lotIds: blockLots.map((lot) => lot.id) });
    }
  }
  return { blocks, lots };
}

function pickBuildingKind(column: number, row: number, random: Random): BuildingKind {
  // The jitter keeps the rings from looking like perfect circles.
  const jitter = random.range(-0.3, 0.3);
  const isWithin = (ring: 'towers' | 'midrises' | 'townhouses') =>
    JOB_CENTERS.some(
      (center) => Math.hypot(column - center.column, row - center.row) + jitter < center[ring],
    );
  if (isWithin('towers')) return 'tower';
  if (isWithin('midrises')) return 'midrise';
  if (isWithin('townhouses')) return 'townhouse';
  return 'house';
}

function segmentOnSide(column: number, row: number, side: Side): number {
  switch (side) {
    case 'north':
      return horizontalSegmentId(column, row);
    case 'south':
      return horizontalSegmentId(column, row + 1);
    case 'west':
      return verticalSegmentId(column, row);
    case 'east':
      return verticalSegmentId(column + 1, row);
  }
}

export interface Parcel {
  rect: Rect;
  frontage: Side;
}

/** Splits a block into two back-to-back rows of parcels facing opposite streets. */
function splitIntoParcels(block: Rect, targetWidth: number, facesNorthSouth: boolean): Parcel[] {
  const streetEdge = facesNorthSouth ? block.width : block.height;
  const count = Math.max(1, Math.round(streetEdge / targetWidth));
  const size = streetEdge / count;
  const parcels: Parcel[] = [];

  for (const frontage of facesNorthSouth ? (['north', 'south'] as const) : (['west', 'east'] as const)) {
    for (let index = 0; index < count; index++) {
      const depth = (facesNorthSouth ? block.height : block.width) / 2;
      const local = { along: index * size, back: 0, width: size, depth };
      parcels.push({ frontage, rect: toWorldRect({ rect: block, frontage }, local) });
    }
  }
  return parcels;
}

export function createBuilding(kind: BuildingKind, parcel: Parcel, random: Random): Building {
  const lot = lotSize(parcel);
  const place = (along: number, back: number, width: number, depth: number) =>
    toWorldRect(parcel, { along, back, width, depth });

  switch (kind) {
    case 'house': {
      // Leaves room for a driveway on one side.
      const width = Math.min(random.range(9.5, 11.5), lot.width - 5.2);
      return {
        kind,
        footprint: place(1.2, random.range(6.5, 9), width, random.range(11, 16)),
        floors: random.integer(1, 2),
      };
    }
    case 'townhouse':
      return {
        kind,
        footprint: place(0, 3, lot.width, random.range(12.5, 15)),
        floors: random.integer(2, 4),
      };
    case 'midrise':
      return {
        kind,
        footprint: place(2, 2, lot.width - 4, lot.depth * random.range(0.6, 0.88)),
        floors: random.integer(4, 9),
      };
    case 'tower':
      return {
        kind,
        footprint: place(3, 3, lot.width - 6, lot.depth - 6),
        floors: random.integer(14, 40),
      };
  }
}

/** Every floor added up, in square meters. Bigger buildings hold more jobs. */
export function floorArea({ building }: Lot): number {
  return building ? building.footprint.width * building.footprint.height * building.floors : 0;
}

function plantBackyard(kind: BuildingKind, parcel: Parcel, random: Random): Tree[] {
  if (kind !== 'house' && kind !== 'townhouse') return [];
  const lot = lotSize(parcel);
  const count = kind === 'house' ? random.integer(3, 6) : random.integer(1, 3);
  return Array.from({ length: count }, () => {
    const radius = random.range(1.6, 3);
    const spot = toWorldRect(parcel, {
      along: random.range(radius, lot.width - radius),
      back: random.range(BACKYARD_START + radius, lot.depth - radius),
      width: 0,
      depth: 0,
    });
    return { x: spot.x, y: spot.y, radius };
  });
}

function plantPark(rect: Rect, random: Random): Tree[] {
  const trees: Tree[] = [];
  for (let attempt = 0; attempt < 110; attempt++) {
    const radius = random.range(2, 4.2);
    const u = random.range(radius / rect.width, 1 - radius / rect.width);
    const v = random.range(radius / rect.height, 1 - radius / rect.height);
    // Keeps the two diagonal paths and the plaza in the middle clear.
    const nearPath = Math.min(Math.abs(u - v), Math.abs(u + v - 1)) < 0.09;
    const nearPlaza = Math.hypot(u - 0.5, v - 0.5) < 0.2;
    if (nearPath || nearPlaza) continue;
    trees.push({ x: rect.x + u * rect.width, y: rect.y + v * rect.height, radius });
  }
  return trees;
}

type Span = [start: number, end: number];

function innerEdges(lines: StreetLine[], index: number): Span {
  const before = lines[index];
  const after = lines[index + 1];
  return [before.center + before.width / 2, after.center - after.width / 2];
}

function outerEdges(lines: StreetLine[]): Span {
  const first = lines[0];
  const last = lines[lines.length - 1];
  return [first.center - first.width / 2, last.center + last.width / 2];
}

function rectBetween([left, right]: Span, [top, bottom]: Span): Rect {
  return { x: left, y: top, width: right - left, height: bottom - top };
}
