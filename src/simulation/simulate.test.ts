import { describe, expect, it } from 'vitest';
import { generateCity } from '../city/generateCity';
import { generateCommuters } from '../city/generateCommuters';
import { createPathFinder, drivingSeconds } from './drivingPaths';
import { createRoadNetwork, lotAddress } from './roadNetwork';
import { simulate } from './simulate';
import { CARS_PER_COMMUTER, PARKING_MINUTES } from './tuning';
import type { LaneTraffic } from './types';

// What the rest of the game relies on, whatever happens inside the simulation.
describe('simulate', () => {
  const city = generateCity();
  const commuters = generateCommuters(city);
  const result = simulate(city, commuters, []);

  it('returns traffic for every segment and a trip for every commuter', () => {
    expect(result.traffic).toHaveLength(city.segments.length);
    expect(result.trips).toHaveLength(commuters.length);
  });

  it('gives the same result for the same inputs', () => {
    expect(simulate(city, commuters, [])).toEqual(result);
  });

  it('never returns negative traffic or stopped cars', () => {
    for (const { cars, congestion, speed } of result.traffic.flatMap((sides) => [
      sides.forward,
      sides.backward,
    ])) {
      expect(cars).toBeGreaterThanOrEqual(0);
      expect(congestion).toBeGreaterThanOrEqual(0);
      expect(speed).toBeGreaterThan(0);
    }
  });
});

describe('congestion', () => {
  const city = generateCity();
  const commuters = generateCommuters(city);
  const { traffic, trips } = simulate(city, commuters, []);
  const lanes: LaneTraffic[] = traffic.flatMap(({ forward, backward }) => [forward, backward]);

  it('counts every car on every street it drives', () => {
    const cars = city.segments.map(() => ({ forward: 0, backward: 0 }));
    for (const { drivingPath } of trips) {
      for (const { segmentId, direction } of drivingPath) {
        cars[segmentId][direction] += CARS_PER_COMMUTER;
      }
    }
    expect(traffic.map(({ forward, backward }) => ({ forward: forward.cars, backward: backward.cars }))).toEqual(cars);
  });

  it('jams downtown, heading inward, and leaves the edges clear', () => {
    // The two job centers are in opposite corners.
    const { bounds } = city;
    const middle = bounds.x + bounds.width / 2;
    const towers = city.lots.filter(({ building }) => building?.kind === 'tower');
    const averageOf = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    const centers = [true, false].map((isWest) => {
      const rects = towers.map(({ rect }) => rect).filter(({ x }) => x < middle === isWest);
      return { x: averageOf(rects.map(({ x }) => x)), y: averageOf(rects.map(({ y }) => y)) };
    });
    const distance = (intersectionId: number) => {
      const { x, y } = city.intersections[intersectionId];
      return Math.min(...centers.map((center) => Math.hypot(x - center.x, y - center.y)));
    };
    const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const inward = city.segments.map(({ id, from, to }) => ({
      distance: (distance(from) + distance(to)) / 2,
      congestion: traffic[id][distance(to) < distance(from) ? 'forward' : 'backward'].congestion,
    }));
    const ring = (min: number, max: number) =>
      average(inward.filter((s) => s.distance >= min && s.distance < max).map((s) => s.congestion));

    expect(ring(100, 300)).toBeGreaterThan(1);
    expect(ring(550, Infinity)).toBeLessThan(0.5);
  });

  it('slows streets down as they fill', () => {
    const sameLimit = lanes.filter((_, lane) => city.segments[lane >> 1].carLanes === 2);
    const byCongestion = sameLimit.toSorted((a, b) => a.congestion - b.congestion);
    for (let index = 1; index < byCongestion.length; index++) {
      expect(byCongestion[index].speed).toBeLessThanOrEqual(byCongestion[index - 1].speed + 1e-9);
    }
    expect(byCongestion.at(-1)!.speed).toBeLessThan(byCongestion[0].speed / 3);
  });

  it('settles, so that nobody could save much time by driving another way', () => {
    const findPath = createPathFinder(createRoadNetwork(city));
    const laneSeconds = lanes.map(({ speed }, lane) => city.segments[lane >> 1].length / speed);
    commuters.forEach(({ homeLotId, workLotId }, id) => {
      const home = lotAddress(city, city.lots[homeLotId]);
      const work = lotAddress(city, city.lots[workLotId]);
      const quickest = drivingSeconds(findPath(home, work, laneSeconds)!, laneSeconds);
      // Some slack, because switching would add this commuter's own car to the new streets.
      const seconds = (trips[id].minutes - PARKING_MINUTES) * 60;
      expect(seconds).toBeLessThan(quickest * 1.15);
    });
  });
});
