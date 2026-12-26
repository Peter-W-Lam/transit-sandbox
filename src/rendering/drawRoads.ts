import {
  LANE_WIDTH,
  type City,
  type Intersection,
  type RoadSegment,
  type Side,
} from '../city/types';
import { palette } from './palette';
import type { Detail } from './pixelArt/detail';
import {
  fillRect,
  parseColor,
  toPixels,
  type PixelImage,
  type PixelRect,
} from './pixelArt/pixels';

const SIDEWALK = parseColor(palette.sidewalk);
const CURB = parseColor(palette.curb);
const ASPHALT = parseColor(palette.asphalt);
const ROAD_PAINT = parseColor(palette.roadPaint);
const CENTER_LINE = parseColor(palette.centerLine);

/** All in art pixels. */
const CORNER_RADIUS = 4;
const DASH = { length: 5, cycle: 12 };
/** How far lane markings stay away from a crossing. */
const MARKING_SETBACK = 9;

/** How wide the streets meeting at an intersection are, in meters. */
interface Crossing {
  at: Intersection;
  roadwayWidth: number;
  roadwayHeight: number;
  streetWidth: number;
  streetHeight: number;
  /** Which sides have a street. Crossings at the edge of the city are missing one or two. */
  arms: Set<Side>;
}

const roadwayOf = (segment: RoadSegment) => segment.carLanes * LANE_WIDTH;

export function drawRoads(image: PixelImage, city: City, detail: Detail): void {
  const crossings = measureCrossings(city);
  for (const segment of city.segments) {
    fillRect(image, strip(city, segment, segment.width), SIDEWALK);
  }
  for (const { at, streetWidth, streetHeight } of crossings) {
    fillRect(image, around(at, streetWidth, streetHeight), SIDEWALK);
  }
  for (const segment of city.segments) {
    fillRect(image, grow(strip(city, segment, roadwayOf(segment)), 1), CURB);
  }
  for (const crossing of crossings) drawCorners(image, crossing);
  for (const segment of city.segments) {
    fillRect(image, strip(city, segment, roadwayOf(segment)), ASPHALT);
  }
  for (const { at, roadwayWidth, roadwayHeight } of crossings) {
    fillRect(image, around(at, roadwayWidth, roadwayHeight), ASPHALT);
  }
  if (detail === 'full') {
    for (const segment of city.segments) drawMarkings(image, segment, crossings);
  }
}

function measureCrossings(city: City): Crossing[] {
  const crossings = city.intersections.map(
    (at): Crossing => ({
      at,
      roadwayWidth: 0,
      roadwayHeight: 0,
      streetWidth: 0,
      streetHeight: 0,
      arms: new Set(),
    }),
  );
  for (const segment of city.segments) {
    const isHorizontal = segment.orientation === 'horizontal';
    crossings[segment.from].arms.add(isHorizontal ? 'east' : 'south');
    crossings[segment.to].arms.add(isHorizontal ? 'west' : 'north');
    for (const id of [segment.from, segment.to]) {
      const crossing = crossings[id];
      if (isHorizontal) {
        crossing.roadwayHeight = Math.max(crossing.roadwayHeight, roadwayOf(segment));
        crossing.streetHeight = Math.max(crossing.streetHeight, segment.width);
      } else {
        crossing.roadwayWidth = Math.max(crossing.roadwayWidth, roadwayOf(segment));
        crossing.streetWidth = Math.max(crossing.streetWidth, segment.width);
      }
    }
  }
  return crossings;
}

/** A band along the middle of a street, from one intersection's center to the other's. */
function strip(city: City, segment: RoadSegment, width: number): PixelRect {
  const from = city.intersections[segment.from];
  const to = city.intersections[segment.to];
  return segment.orientation === 'horizontal'
    ? {
        left: toPixels(from.x),
        right: toPixels(to.x),
        top: toPixels(from.y - width / 2),
        bottom: toPixels(from.y + width / 2),
      }
    : {
        left: toPixels(from.x - width / 2),
        right: toPixels(from.x + width / 2),
        top: toPixels(from.y),
        bottom: toPixels(to.y),
      };
}

function around({ x, y }: Intersection, width: number, height: number): PixelRect {
  return {
    left: toPixels(x - width / 2),
    right: toPixels(x + width / 2),
    top: toPixels(y - height / 2),
    bottom: toPixels(y + height / 2),
  };
}

function grow({ left, top, right, bottom }: PixelRect, amount: number): PixelRect {
  return {
    left: left - amount,
    top: top - amount,
    right: right + amount,
    bottom: bottom + amount,
  };
}

/** Rounds off the curb where two streets meet. */
function drawCorners(image: PixelImage, crossing: Crossing): void {
  const { arms } = crossing;
  const box = around(crossing.at, crossing.roadwayWidth, crossing.roadwayHeight);
  fillRect(image, grow(box, CORNER_RADIUS + 1), (x, y) => {
    const outsideX = Math.max(box.left - x - 1, x - box.right);
    const outsideY = Math.max(box.top - y - 1, y - box.bottom);
    if (outsideX < 0 || outsideY < 0) return null;
    if (!arms.has(x < box.left ? 'west' : 'east')) return null;
    if (!arms.has(y < box.top ? 'north' : 'south')) return null;
    // Measured from the middle of the circle that the curb curves around.
    const reach = Math.hypot(CORNER_RADIUS - outsideX, CORNER_RADIUS - outsideY);
    if (reach > CORNER_RADIUS + 0.5) return ASPHALT;
    return reach > CORNER_RADIUS - 0.7 ? CURB : null;
  });
}

function drawMarkings(image: PixelImage, segment: RoadSegment, crossings: Crossing[]): void {
  const from = crossings[segment.from];
  const to = crossings[segment.to];
  const isHorizontal = segment.orientation === 'horizontal';
  const box = (crossing: Crossing) =>
    around(crossing.at, crossing.roadwayWidth, crossing.roadwayHeight);
  const start = (isHorizontal ? box(from).right : box(from).bottom) + MARKING_SETBACK;
  const end = (isHorizontal ? box(to).left : box(to).top) - MARKING_SETBACK;
  const middle = toPixels(isHorizontal ? from.at.y : from.at.x);
  const lane = toPixels(LANE_WIDTH);

  /** Two pixels wide, `offset` away from the middle of the street. */
  const drawLine = (offset: number, color: number, isDashed: boolean) => {
    const across = middle + offset;
    const rect = isHorizontal
      ? { left: start, right: end, top: across - 1, bottom: across + 1 }
      : { left: across - 1, right: across + 1, top: start, bottom: end };
    fillRect(image, rect, (x, y) =>
      isDashed && ((isHorizontal ? x : y) - start) % DASH.cycle >= DASH.length ? null : color,
    );
  };

  const isArterial = segment.carLanes > 2;
  drawLine(0, isArterial ? CENTER_LINE : ROAD_PAINT, !isArterial);
  for (let index = 1; index < segment.carLanes / 2; index++) {
    drawLine(index * lane, ROAD_PAINT, true);
    drawLine(-index * lane, ROAD_PAINT, true);
  }
}
