import type { City, Lot, RoadSegment } from '../city/types';
import type { PathStep } from './types';
import { FREE_SPEED } from './tuning';

// The streets as routing sees them. Each segment becomes two one-way lanes, because its two
// directions fill up separately. Lanes are numbered so that arrays can hold a value for each.

export interface RoadNetwork {
  laneCount: number;
  /** Meters. */
  length: number[];
  /** Meters per second when empty. */
  freeSpeed: number[];
  isHorizontal: boolean[];
  /** Where a driver at the end of each lane can go next. No U-turns. */
  exits: LaneExit[][];
}

export interface LaneExit {
  lane: number;
  isTurn: boolean;
}

/** A spot along a street. */
export interface StreetAddress {
  segmentId: number;
  /** 0 at the segment's `from` intersection, 1 at its `to`. */
  fraction: number;
}

export const forwardLane = (segmentId: number) => segmentId * 2;
export const backwardLane = (segmentId: number) => segmentId * 2 + 1;

export function laneToStep(lane: number): PathStep {
  return { segmentId: lane >> 1, direction: lane % 2 === 0 ? 'forward' : 'backward' };
}

export function createRoadNetwork(city: City): RoadNetwork {
  const lanesLeaving = city.intersections.map((): number[] => []);
  for (const { id, from, to } of city.segments) {
    lanesLeaving[from].push(forwardLane(id));
    lanesLeaving[to].push(backwardLane(id));
  }

  const exitsAt = (segment: RoadSegment, intersectionId: number): LaneExit[] =>
    lanesLeaving[intersectionId]
      .filter((lane) => lane >> 1 !== segment.id)
      .map((lane) => ({
        lane,
        isTurn: city.segments[lane >> 1].orientation !== segment.orientation,
      }));

  return {
    laneCount: city.segments.length * 2,
    length: perLane(city, (segment) => segment.length),
    freeSpeed: perLane(city, ({ carLanes }) =>
      carLanes > 2 ? FREE_SPEED.arterial : FREE_SPEED.local,
    ),
    isHorizontal: perLane(city, ({ orientation }) => orientation === 'horizontal'),
    exits: city.segments.flatMap((segment) => [
      exitsAt(segment, segment.to),
      exitsAt(segment, segment.from),
    ]),
  };
}

function perLane<Value>(city: City, value: (segment: RoadSegment) => Value): Value[] {
  return city.segments.flatMap((segment) => [value(segment), value(segment)]);
}

export function lotAddress(city: City, lot: Lot): StreetAddress {
  const segment = city.segments[lot.segmentId];
  const start = city.intersections[segment.from];
  const distance =
    segment.orientation === 'horizontal'
      ? lot.rect.x + lot.rect.width / 2 - start.x
      : lot.rect.y + lot.rect.height / 2 - start.y;
  return { segmentId: segment.id, fraction: distance / segment.length };
}
