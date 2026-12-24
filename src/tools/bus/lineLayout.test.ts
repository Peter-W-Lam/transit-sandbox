import { describe, expect, it } from 'vitest';
import { generateCity } from '../../city/generateCity';
import type { BusRoute, Point } from '../../city/types';
import { placeLines, placeUnfinishedLine, traceLine } from './lineLayout';
import { createRoadNetwork } from './roadNetwork';

const city = generateCity();
const network = createRoadNetwork(city);
const at = (column: number, row: number) => row * 11 + column;
const route = (id: number, intersectionIds: number[]): BusRoute => ({
  id,
  color: '#000000',
  intersectionIds,
  stopIds: [intersectionIds[0], intersectionIds.at(-1)!],
  busCount: 1,
});

const SPACING = 4;
function trace(routes: BusRoute[], id: number): Point[] {
  const { intersectionIds } = routes.find((candidate) => candidate.id === id)!;
  return traceLine(city, intersectionIds, placeLines(network, routes).get(id)!, SPACING).points;
}

function crossings(a: Point[], b: Point[]): number {
  const side = (p: Point, q: Point, r: Point) =>
    Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  let total = 0;
  for (let i = 1; i < a.length; i++) {
    for (let j = 1; j < b.length; j++) {
      const [p, q, r, s] = [a[i - 1], a[i], b[j - 1], b[j]];
      if (side(p, q, r) !== side(p, q, s) && side(r, s, p) !== side(r, s, q)) total++;
    }
  }
  return total;
}

describe('line layout', () => {
  it('runs a lone line down the middle of the street', () => {
    const ids = [at(1, 1), at(2, 1)];
    const { x, y } = city.intersections[ids[0]];
    expect(trace([route(1, ids)], 1)[0]).toEqual({ x, y });
  });

  it('puts lines that share a street side by side, whichever way they were drawn', () => {
    const ids = [at(1, 1), at(2, 1), at(3, 1)];
    const routes = [route(1, ids), route(2, ids.toReversed())];
    const gap = trace(routes, 1)[0].y - trace(routes, 2)[0].y;
    expect(Math.abs(gap)).toBeCloseTo(SPACING);
  });

  it('keeps lines from crossing when they turn together, at every kind of corner', () => {
    const center = at(5, 5);
    const arms = [at(5, 4), at(6, 5), at(5, 6), at(4, 5)];
    for (const from of arms) {
      for (const to of arms) {
        if (from === to) continue;
        const ids = [from, center, to];
        const routes = [route(1, ids), route(2, ids.toReversed()), route(3, ids)];
        expect(crossings(trace(routes, 1), trace(routes, 2))).toBe(0);
        expect(crossings(trace(routes, 2), trace(routes, 3))).toBe(0);
      }
    }
  });

  it('squeezes lines together to stay on the street', () => {
    const ids = [at(1, 1), at(2, 1)];
    const routes = Array.from({ length: 12 }, (_, index) => route(index + 1, ids));
    const { segment } = placeLines(network, routes).get(1)![0];
    const { y } = city.intersections[ids[0]];
    for (const { id } of routes) {
      expect(Math.abs(trace(routes, id)[0].y - y)).toBeLessThan(segment.width / 2);
    }
  });

  it('puts an unfinished line beside the existing ones', () => {
    const ids = [at(1, 1), at(2, 1)];
    expect(placeUnfinishedLine(network, [], ids)[0].offset).toBe(0);
    expect(placeUnfinishedLine(network, [route(1, ids)], ids)[0].offset).toBe(1);
  });
});
