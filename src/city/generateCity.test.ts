import { describe, expect, it } from 'vitest';
import { generateCity } from './generateCity';

describe('generateCity', () => {
  const city = generateCity();

  it('gives the same city every time', () => {
    expect(generateCity()).toEqual(city);
  });

  it('uses array positions as ids', () => {
    for (const items of [city.intersections, city.segments, city.blocks, city.lots]) {
      expect(items.map((item) => item.id)).toEqual(items.map((_, index) => index));
    }
  });

  it('connects every intersection by road', () => {
    const neighbors = city.intersections.map((): number[] => []);
    for (const { from, to } of city.segments) {
      neighbors[from].push(to);
      neighbors[to].push(from);
    }
    const reached = new Set([0]);
    const queue = [0];
    for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
      for (const neighbor of neighbors[next]) {
        if (reached.has(neighbor)) continue;
        reached.add(neighbor);
        queue.push(neighbor);
      }
    }
    expect(reached.size).toBe(city.intersections.length);
  });

  it('puts every lot right beside the street it opens onto', () => {
    for (const lot of city.lots) {
      const { rect } = lot;
      const segment = city.segments[lot.segmentId];
      const start = city.intersections[segment.from];
      const halfStreet = segment.width / 2;
      const gap = {
        north: rect.y - (start.y + halfStreet),
        south: start.y - halfStreet - (rect.y + rect.height),
        west: rect.x - (start.x + halfStreet),
        east: start.x - halfStreet - (rect.x + rect.width),
      }[lot.frontage];
      expect(gap).toBeCloseTo(0);
    }
  });
});
