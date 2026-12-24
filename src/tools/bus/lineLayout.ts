import type { BusRoute, City, Point, RoadSegment } from '../../city/types';
import { segmentBetween, type RoadNetwork } from './roadNetwork';

/** Where a line sits across one street, so that lines sharing it run side by side. */
export interface StreetPosition {
  segment: RoadSegment;
  /** Places from the center line. Positive is south on horizontal streets, east on vertical. */
  offset: number;
  /** How many lines share the street. */
  lineCount: number;
}

/** How far from an intersection a line starts shifting to a different place on the street. */
const SHIFT_DISTANCE = 7;

interface StreetUse {
  routeId: number;
  isForward: boolean;
}

function findStreetUse(network: RoadNetwork, routes: readonly BusRoute[]): Map<number, StreetUse[]> {
  const uses = new Map<number, StreetUse[]>();
  for (const { id: routeId, intersectionIds } of routes) {
    for (let index = 1; index < intersectionIds.length; index++) {
      const segment = segmentBetween(network, intersectionIds[index - 1], intersectionIds[index]);
      const use = { routeId, isForward: segment.to === intersectionIds[index] };
      const existing = uses.get(segment.id);
      if (existing) existing.push(use);
      else uses.set(segment.id, [use]);
    }
  }
  return uses;
}

/**
 * Whether the right-hand side is south or east (1), or north or west (-1). Lines are ordered
 * as seen from the first line on the street, so they don't cross when they turn together.
 */
function rightSide(segment: RoadSegment, isForward: boolean): 1 | -1 {
  return (segment.orientation === 'horizontal') === isForward ? 1 : -1;
}

/** Positions for every street of every route, by route id. */
export function placeLines(
  network: RoadNetwork,
  routes: readonly BusRoute[],
): Map<number, StreetPosition[]> {
  const uses = findStreetUse(network, routes);
  return new Map(
    routes.map(({ id, intersectionIds }) => [
      id,
      intersectionIds.slice(1).map((to, index) => {
        const segment = segmentBetween(network, intersectionIds[index], to);
        const sharing = uses.get(segment.id)!;
        const place = sharing.findIndex((use) => use.routeId === id);
        return {
          segment,
          offset: (place - (sharing.length - 1) / 2) * rightSide(segment, sharing[0].isForward),
          lineCount: sharing.length,
        };
      }),
    ]),
  );
}

/** Positions for a line that isn't a route yet, beside the routes already there. */
export function placeUnfinishedLine(
  network: RoadNetwork,
  routes: readonly BusRoute[],
  intersectionIds: number[],
): StreetPosition[] {
  const uses = findStreetUse(network, routes);
  return intersectionIds.slice(1).map((to, index) => {
    const segment = segmentBetween(network, intersectionIds[index], to);
    const sharing = uses.get(segment.id);
    if (!sharing) return { segment, offset: 0, lineCount: 1 };
    return {
      segment,
      offset: ((sharing.length + 1) / 2) * rightSide(segment, sharing[0].isForward),
      lineCount: sharing.length + 1,
    };
  });
}

export interface TracedLine {
  points: Point[];
  /** Where the line passes each of its intersections, in order. */
  intersectionPoints: Point[];
}

/** Turns a line into points to draw. `spacing` is the distance between neighboring lines. */
export function traceLine(
  city: City,
  intersectionIds: number[],
  positions: StreetPosition[],
  spacing: number,
): TracedLine {
  const points: Point[] = [];
  const intersectionPoints: Point[] = [];

  const shiftOn = (position: StreetPosition | undefined): Point => {
    if (!position) return { x: 0, y: 0 };
    const { segment, offset, lineCount } = position;
    // Squeezes lines together when there are too many to fit on the street.
    const shift = offset * Math.min(spacing, segment.width / lineCount);
    return segment.orientation === 'horizontal' ? { x: 0, y: shift } : { x: shift, y: 0 };
  };

  intersectionIds.forEach((id, index) => {
    const center = city.intersections[id];
    const before = positions[index - 1];
    const after = positions[index];
    const shiftBefore = shiftOn(before);
    const shiftAfter = shiftOn(after);

    if (before && after && before.segment.orientation === after.segment.orientation) {
      const previous = city.intersections[intersectionIds[index - 1]];
      const length = before.segment.length;
      const step = {
        x: ((center.x - previous.x) / length) * SHIFT_DISTANCE,
        y: ((center.y - previous.y) / length) * SHIFT_DISTANCE,
      };
      points.push(
        { x: center.x + shiftBefore.x - step.x, y: center.y + shiftBefore.y - step.y },
        { x: center.x + shiftAfter.x + step.x, y: center.y + shiftAfter.y + step.y },
      );
      intersectionPoints.push({
        x: center.x + (shiftBefore.x + shiftAfter.x) / 2,
        y: center.y + (shiftBefore.y + shiftAfter.y) / 2,
      });
      return;
    }

    // At a turn the two shifts are at right angles, so adding them gives the corner.
    const corner = {
      x: center.x + shiftBefore.x + shiftAfter.x,
      y: center.y + shiftBefore.y + shiftAfter.y,
    };
    points.push(corner);
    intersectionPoints.push(corner);
  });
  return { points, intersectionPoints };
}
