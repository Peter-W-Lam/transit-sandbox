import { LANE_WIDTH, type City, type Point, type RoadSegment } from '../../city/types';
import type { Direction } from '../../simulation/types';

/** One direction of travel along a street, between the crossings at either end. */
export interface RoadSide {
  segmentId: number;
  direction: Direction;
  fromIntersectionId: number;
  toIntersectionId: number;
  /** Which way cars travel, as a unit vector. */
  heading: Point;
  /** Where the street leaves the first crossing, on the street's center line. */
  start: Point;
  /** Distance to the edge of the next crossing. */
  length: number;
  laneCount: number;
}

/** Both sides of every street. */
export function findRoadSides(city: City): RoadSide[] {
  const crossingSize = measureCrossings(city);

  return city.segments.flatMap((segment) => {
    const horizontal = segment.orientation === 'horizontal';
    const from = city.intersections[segment.from];
    const to = city.intersections[segment.to];
    const fromInset = crossingSize[segment.from][horizontal ? 'x' : 'y'] / 2;
    const toInset = crossingSize[segment.to][horizontal ? 'x' : 'y'] / 2;
    const forward = horizontal ? { x: 1, y: 0 } : { x: 0, y: 1 };
    const backward = horizontal ? { x: -1, y: 0 } : { x: 0, y: -1 };
    const shared = {
      segmentId: segment.id,
      length: segment.length - fromInset - toInset,
      laneCount: segment.carLanes / 2,
    };

    return [
      {
        ...shared,
        direction: 'forward' as const,
        fromIntersectionId: segment.from,
        toIntersectionId: segment.to,
        heading: forward,
        start: move(from, forward, fromInset),
      },
      {
        ...shared,
        direction: 'backward' as const,
        fromIntersectionId: segment.to,
        toIntersectionId: segment.from,
        heading: backward,
        start: move(to, backward, toInset),
      },
    ];
  });
}

/** The size of the asphalt box where streets cross, set by the widest street each way. */
function measureCrossings(city: City): Point[] {
  const sizes = city.intersections.map((): Point => ({ x: 0, y: 0 }));
  for (const segment of city.segments) {
    const axis = segment.orientation === 'horizontal' ? 'y' : 'x';
    for (const id of [segment.from, segment.to]) {
      sizes[id][axis] = Math.max(sizes[id][axis], roadwayWidth(segment));
    }
  }
  return sizes;
}

function roadwayWidth(segment: RoadSegment): number {
  return segment.carLanes * LANE_WIDTH;
}

/** Traffic keeps right. With y pointing south, this is a quarter turn clockwise on screen. */
export function rightOf(heading: Point): Point {
  return { x: -heading.y, y: heading.x };
}

export function move(point: Point, direction: Point, distance: number): Point {
  return { x: point.x + direction.x * distance, y: point.y + direction.y * distance };
}
