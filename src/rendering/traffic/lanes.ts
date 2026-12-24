import { LANE_WIDTH, type Point } from '../../city/types';
import { move, rightOf, type RoadSide } from './roadSides';

/** A single file of cars, running from one crossing to the next. */
export interface Lane {
  side: RoadSide;
  /** Counts outward from the center line, starting at 0. */
  index: number;
  start: Point;
  end: Point;
  length: number;
  /** The ways a car can leave this lane at the crossing ahead. */
  turns: Turn[];
}

export interface Turn {
  to: Lane;
  isStraight: boolean;
  /** Where the two lanes' paths would meet. Cars curve from one lane to the other around it. */
  corner: Point;
  length: number;
}

/** Splits every side of every street into lanes, and connects them through the crossings. */
export function buildLanes(sides: RoadSide[]): Lane[] {
  const lanesOfSide = sides.map((side) =>
    Array.from({ length: side.laneCount }, (_, index): Lane => {
      const offset = (index + 0.5) * LANE_WIDTH;
      const start = move(side.start, rightOf(side.heading), offset);
      const end = move(start, side.heading, side.length);
      return { side, index, start, end, length: side.length, turns: [] };
    }),
  );

  const leaving = new Map<number, Lane[][]>();
  for (const lanes of lanesOfSide) {
    const { fromIntersectionId } = lanes[0].side;
    leaving.set(fromIntersectionId, [...(leaving.get(fromIntersectionId) ?? []), lanes]);
  }
  for (const lanes of lanesOfSide) {
    for (const lane of lanes) {
      lane.turns = findTurns(lane, leaving.get(lane.side.toIntersectionId) ?? []);
    }
  }
  return lanesOfSide.flat();
}

/** Left turns use the lanes nearest the center line and right turns the ones by the curb. */
function findTurns(lane: Lane, exits: Lane[][]): Turn[] {
  const { index } = lane;
  const { laneCount, heading, segmentId } = lane.side;
  const right = rightOf(heading);
  const turns: Turn[] = [];
  for (const exit of exits) {
    const { side } = exit[0];
    if (side.segmentId === segmentId) continue; // No U-turns.

    const rightward = right.x * side.heading.x + right.y * side.heading.y;
    const innermost = 0;
    const outermost = exit.length - 1;
    if (rightward === 0) {
      turns.push(createTurn(lane, exit[Math.min(index, outermost)], true));
    } else if (rightward > 0 && index === laneCount - 1) {
      turns.push(createTurn(lane, exit[outermost], false));
    } else if (rightward < 0 && index === 0) {
      turns.push(createTurn(lane, exit[innermost], false));
    }
  }
  return turns;
}

function createTurn(from: Lane, to: Lane, isStraight: boolean): Turn {
  const corner =
    from.side.heading.x !== 0
      ? { x: to.start.x, y: from.end.y }
      : { x: from.end.x, y: to.start.y };
  const direct = Math.hypot(to.start.x - from.end.x, to.start.y - from.end.y);
  const viaCorner =
    Math.hypot(corner.x - from.end.x, corner.y - from.end.y) +
    Math.hypot(to.start.x - corner.x, to.start.y - corner.y);
  // A curve that hugs its corner is about halfway between the shortcut and the long way round.
  return { to, isStraight, corner, length: (direct + viaCorner) / 2 };
}
