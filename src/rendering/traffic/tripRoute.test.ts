import { describe, expect, it } from 'vitest';
import { generateCity } from '../../city/generateCity';
import { generateCommuters } from '../../city/generateCommuters';
import { simulate } from '../../simulation/simulate';
import { findRoadSides } from './roadSides';
import { traceRoute } from './tripRoute';

const city = generateCity();
const sides = findRoadSides(city);
const commuters = generateCommuters(city);
const { trips } = simulate(city, commuters, []);
const routes = commuters.map(({ homeLotId, workLotId }, id) => {
  const home = city.lots[homeLotId];
  const work = city.lots[workLotId];
  return { home, work, points: traceRoute(city, sides, home, work, trips[id].drivingPath) };
});

describe('traceRoute', () => {
  it('runs from the edge of the home to the edge of the workplace', () => {
    const isOnEdge = ({ rect }: (typeof city.lots)[number], { x, y }: { x: number; y: number }) =>
      x >= rect.x - 0.01 &&
      x <= rect.x + rect.width + 0.01 &&
      y >= rect.y - 0.01 &&
      y <= rect.y + rect.height + 0.01;
    for (const { home, work, points } of routes) {
      expect(isOnEdge(home, points[0])).toBe(true);
      expect(isOnEdge(work, points[points.length - 1])).toBe(true);
    }
  });

  it('only ever runs along streets, never diagonally across a block', () => {
    for (const { points } of routes) {
      for (let index = 1; index < points.length; index++) {
        const dx = Math.abs(points[index].x - points[index - 1].x);
        const dy = Math.abs(points[index].y - points[index - 1].y);
        expect(Math.min(dx, dy)).toBeLessThan(0.01);
      }
    }
  });

  it('is empty when there is no path', () => {
    expect(traceRoute(city, sides, routes[0].home, routes[0].work, [])).toEqual([]);
  });
});
