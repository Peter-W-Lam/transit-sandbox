import { describe, expect, it } from 'vitest';
import { generateCity } from '../../city/generateCity';
import { createRoadNetwork, findPath, nearestIntersection, segmentBetween } from './roadNetwork';

const city = generateCity();
const network = createRoadNetwork(city);
/** The city has 11 streets each way, and ids run west to east, then north to south. */
const at = (column: number, row: number) => row * 11 + column;

describe('findPath', () => {
  it('goes straight when it can', () => {
    expect(findPath(network, at(1, 1), at(4, 1))).toEqual([at(1, 1), at(2, 1), at(3, 1), at(4, 1)]);
  });

  it('turns only once between two corners', () => {
    const path = findPath(network, at(1, 1), at(4, 5))!;
    const orientations = path
      .slice(1)
      .map((id, index) => segmentBetween(network, path[index], id).orientation);
    const turns = orientations.filter((value, index) => index > 0 && value !== orientations[index - 1]);
    expect(path).toHaveLength(8);
    expect(turns).toHaveLength(1);
  });

  it('carries on in the direction it is already heading', () => {
    expect(findPath(network, at(1, 1), at(3, 3), { heading: 'horizontal' })).toContain(at(3, 1));
    expect(findPath(network, at(1, 1), at(3, 3), { heading: 'vertical' })).toContain(at(1, 3));
  });

  it('goes around intersections it must avoid', () => {
    const path = findPath(network, at(1, 1), at(3, 1), { avoid: [at(2, 1)] })!;
    expect(path).not.toContain(at(2, 1));
    expect(path).toHaveLength(5);
  });

  it('gives up when it is boxed in', () => {
    const avoid = [at(1, 0), at(0, 1)];
    expect(findPath(network, at(0, 0), at(5, 5), { avoid })).toBeNull();
  });
});

describe('nearestIntersection', () => {
  it('finds the closest intersection within reach', () => {
    const { x, y } = city.intersections[at(3, 4)];
    expect(nearestIntersection(city, { x: x + 20, y: y - 10 }, 45)).toBe(at(3, 4));
    expect(nearestIntersection(city, { x: x + 20, y: y - 10 }, 15)).toBeNull();
  });
});
