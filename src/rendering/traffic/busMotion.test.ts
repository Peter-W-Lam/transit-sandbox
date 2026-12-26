import { describe, expect, it } from 'vitest';
import { generateCity } from '../../city/generateCity';
import type { BusRoute, Point } from '../../city/types';
import { createBusLine, createBusTimes } from '../../simulation/busLines';
import { createRoadNetwork } from '../../simulation/roadNetwork';
import { createStreets } from '../../simulation/streets';
import type { SimulationResult } from '../../simulation/types';
import { createBusMotion, type BusMotion } from './busMotion';
import { createTimetable } from './busTimetable';
import { findRoadSides } from './roadSides';

const city = generateCity();
const sides = findRoadSides(city);
const FRAME = 1 / 60;

const trafficAt = (speed: number): SimulationResult['traffic'] =>
  city.segments.map(() => {
    const side = { cars: 0, congestion: 0, speed };
    return { forward: side, backward: side };
  });

// East along the middle of the city, then south, so that it includes a turn.
const route: BusRoute = {
  id: 1,
  color: '#123456',
  intersectionIds: [55, 56, 57, 58, 69, 80],
  stopIds: [55, 57, 80],
  busCount: 4,
};

function positions(motion: BusMotion): Point[] {
  const found: Point[] = [];
  motion.visitBuses(({ x, y }) => found.push({ x, y }));
  return found;
}

function furthestMove(before: Point[], after: Point[]): number {
  return Math.max(...before.map((bus, i) => Math.hypot(after[i].x - bus.x, after[i].y - bus.y)));
}

function start(changes: Partial<BusRoute> = {}): BusMotion {
  const motion = createBusMotion(sides);
  motion.update([{ ...route, ...changes }], trafficAt(8));
  return motion;
}

describe('bus motion', () => {
  it('shows as many buses as the line has, spread out', () => {
    const buses = positions(start());
    expect(buses).toHaveLength(4);
    expect(new Set(buses.map(({ x, y }) => `${x} ${y}`)).size).toBe(4);
  });

  it('moves smoothly for whole round trips, through turns and both ends', () => {
    const motion = start();
    let before = positions(motion);
    let furthest = 0;
    for (let frame = 0; frame < 60 * 400; frame++) {
      motion.step(FRAME);
      const after = positions(motion);
      furthest = Math.max(furthest, furthestMove(before, after));
      before = after;
    }
    expect(furthest).toBeGreaterThan(0.1);
    expect(furthest).toBeLessThan(8 * FRAME * 1.05);
  });

  it('keeps buses in place when traffic, stops or the number of buses change', () => {
    const motion = start();
    for (let frame = 0; frame < 500; frame++) motion.step(FRAME);
    const before = positions(motion);
    motion.update([{ ...route, busCount: 6, stopIds: [55, 58, 80] }], trafficAt(3));
    const after = positions(motion);
    expect(after).toHaveLength(6);
    expect(furthestMove(before, after)).toBeLessThan(0.01);
  });

  it('takes as long to go around when traffic keeps changing slightly', () => {
    const arrivalsIn = (updateEvery: number) => {
      const motion = start();
      let arrivals = 0;
      for (let frame = 0; frame < 60 * 300; frame++) {
        if (frame % updateEvery === 0) motion.update([route], trafficAt(8 + (frame % 7) / 1000));
        motion.step(FRAME, () => arrivals++);
      }
      return arrivals;
    };
    const steady = arrivalsIn(Infinity);
    expect(steady).toBeGreaterThan(10);
    // Buses wait 10 seconds at each stop, so starting over every update would strand them there.
    expect(Math.abs(arrivalsIn(12) - steady)).toBeLessThanOrEqual(1);
  });

  it('removes the buses of a deleted line', () => {
    const motion = start();
    motion.update([], trafficAt(8));
    expect(positions(motion)).toHaveLength(0);
  });

  it('runs about as often as the simulation says', () => {
    const network = createRoadNetwork(city);
    const streets = createStreets(city, network);
    const traffic = city.segments.map(({ id }) => ({
      forward: streets.traffic(id * 2),
      backward: streets.traffic(id * 2 + 1),
    }));
    const headway = createBusTimes(network, streets).headway(createBusLine(city, route)!);
    const shown = createTimetable(route, sides, traffic).roundTripSeconds / route.busCount;
    expect(shown / headway).toBeGreaterThan(0.95);
    expect(shown / headway).toBeLessThan(1.05);
  });
});
