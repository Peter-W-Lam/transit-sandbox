import { describe, expect, it } from 'vitest';
import { generateCity } from '../../city/generateCity';
import { LANE_WIDTH } from '../../city/types';
import { findRoadSides, move, rightOf } from './roadSides';

const city = generateCity();
const sides = findRoadSides(city);

describe('findRoadSides', () => {
  it('gives every street one side per direction', () => {
    expect(sides).toHaveLength(city.segments.length * 2);
    const keys = new Set(sides.map((side) => `${side.segmentId} ${side.direction}`));
    expect(keys.size).toBe(sides.length);
  });

  it('points each side from its first intersection toward its second', () => {
    for (const side of sides) {
      const from = city.intersections[side.fromIntersectionId];
      const to = city.intersections[side.toIntersectionId];
      const distance = Math.hypot(to.x - from.x, to.y - from.y);
      expect(side.heading.x).toBeCloseTo((to.x - from.x) / distance);
      expect(side.heading.y).toBeCloseTo((to.y - from.y) / distance);
    }
  });

  it('stops at the edge of the crossing street', () => {
    for (const side of sides) {
      const end = move(side.start, side.heading, side.length);
      const to = city.intersections[side.toIntersectionId];
      const crossing = city.segments.filter(
        (segment) =>
          (segment.from === to.id || segment.to === to.id) &&
          segment.orientation !== city.segments[side.segmentId].orientation,
      );
      const widest = Math.max(...crossing.map((segment) => segment.carLanes * LANE_WIDTH));
      expect(Math.hypot(to.x - end.x, to.y - end.y)).toBeCloseTo(widest / 2);
    }
  });
});

describe('rightOf', () => {
  it('puts eastbound traffic south of center and southbound traffic west of it', () => {
    expect(rightOf({ x: 1, y: 0 }).y).toBe(1);
    expect(rightOf({ x: 0, y: 1 }).x).toBe(-1);
  });
});
