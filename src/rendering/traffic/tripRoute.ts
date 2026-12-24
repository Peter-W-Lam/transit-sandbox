import { lotSize, toWorldRect } from '../../city/lotFrame';
import { LANE_WIDTH, type City, type Lot, type Point } from '../../city/types';
import type { PathStep } from '../../simulation/types';
import { move, rightOf, type RoadSide } from './roadSides';

/**
 * The line a drive follows, from the edge of one lot to the edge of another. It stays on the
 * side of the street the car uses.
 */
export function traceRoute(
  city: City,
  sides: RoadSide[],
  home: Lot,
  work: Lot,
  path: PathStep[],
): Point[] {
  if (path.length === 0) return [];
  const driven = path.map((step) => findSide(sides, step));

  const points = [curbPoint(home), pointAlong(city, driven[0], curbPoint(home))];
  for (let index = 1; index < driven.length; index++) {
    const from = driven[index - 1];
    const to = driven[index];
    // Going straight on needs no point in between.
    if (from.heading.x !== to.heading.x || from.heading.y !== to.heading.y) {
      points.push(cornerBetween(from, to));
    }
  }
  points.push(pointAlong(city, driven[driven.length - 1], curbPoint(work)), curbPoint(work));
  return points;
}

function findSide(sides: RoadSide[], { segmentId, direction }: PathStep): RoadSide {
  const side = sides.find(
    (candidate) => candidate.segmentId === segmentId && candidate.direction === direction,
  );
  if (!side) throw new Error(`No ${direction} side on segment ${segmentId}`);
  return side;
}

/** The middle of the lot's edge along its street. */
function curbPoint(lot: Lot): Point {
  const { x, y } = toWorldRect(lot, { along: lotSize(lot).width / 2, back: 0, width: 0, depth: 0 });
  return { x, y };
}

/** The middle of the side's car lanes, where it leaves its first crossing. */
function laneMiddle({ start, heading, laneCount }: RoadSide): Point {
  return move(start, rightOf(heading), (laneCount * LANE_WIDTH) / 2);
}

/** The point on the side's lanes straight across from a lot. */
function pointAlong(city: City, side: RoadSide, lotEdge: Point): Point {
  const middle = laneMiddle(side);
  return city.segments[side.segmentId].orientation === 'horizontal'
    ? { x: lotEdge.x, y: middle.y }
    : { x: middle.x, y: lotEdge.y };
}

function cornerBetween(from: RoadSide, to: RoadSide): Point {
  const before = laneMiddle(from);
  const after = laneMiddle(to);
  return from.heading.x !== 0 ? { x: after.x, y: before.y } : { x: before.x, y: after.y };
}
