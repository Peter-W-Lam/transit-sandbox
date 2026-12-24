import { describe, expect, it } from 'vitest';
import { generateCity } from '../../city/generateCity';
import { generateCommuters } from '../../city/generateCommuters';
import { createRandom } from '../../city/random';
import { simulate } from '../../simulation/simulate';
import type { LaneTraffic, SimulationResult } from '../../simulation/types';
import { createCarMotion, MIN_SPACING, type CarMotion } from './carMotion';
import { buildLanes } from './lanes';
import { findRoadSides } from './roadSides';

const city = generateCity();
const { traffic: simulatedTraffic } = simulate(city, generateCommuters(city), []);
const lanes = buildLanes(findRoadSides(city));
const FRAME = 1 / 60;

function uniformTraffic(side: LaneTraffic): SimulationResult['traffic'] {
  return city.segments.map(() => ({ forward: side, backward: side }));
}

function start(traffic: SimulationResult['traffic']): CarMotion {
  const motion = createCarMotion(lanes, createRandom(1));
  motion.setTraffic(traffic);
  return motion;
}

function run(motion: CarMotion, seconds: number): void {
  for (let time = 0; time < seconds; time += FRAME) motion.step(FRAME);
}

function positions(motion: CarMotion): Map<number, { x: number; y: number }> {
  const found = new Map<number, { x: number; y: number }>();
  motion.visitCars((car, x, y) => found.set(car.id, { x, y }));
  return found;
}

const countCars = (motion: CarMotion) => positions(motion).size;

describe('buildLanes', () => {
  it('gives every lane somewhere to go', () => {
    for (const lane of lanes) expect(lane.turns.length).toBeGreaterThan(0);
  });

  it('only connects lanes that meet at the same intersection', () => {
    for (const { side, turns } of lanes) {
      for (const { to } of turns) {
        expect(to.side.fromIntersectionId).toBe(side.toIntersectionId);
        expect(to.side.segmentId).not.toBe(side.segmentId);
      }
    }
  });
});

describe('createCarMotion', () => {
  it('is tested on streets that have cars', () => {
    expect(countCars(start(simulatedTraffic))).toBeGreaterThan(100);
  });

  const light = { cars: 4, congestion: 0.3, speed: 10 };

  it('starts with the number of cars the simulation asks for', () => {
    expect(countCars(start(uniformTraffic(light)))).toBe(city.segments.length * 2 * 4);
  });

  it('stays close to the simulated traffic as cars drive around', () => {
    const motion = start(simulatedTraffic);
    const initial = countCars(motion);
    run(motion, 60);
    expect(countCars(motion)).toBeGreaterThan(initial * 0.85);
    expect(countCars(motion)).toBeLessThan(initial * 1.15);
  });

  it('thins out and fills up when the simulation changes', () => {
    const motion = start(uniformTraffic({ cars: 8, congestion: 0.8, speed: 5 }));
    const busy = countCars(motion);
    motion.setTraffic(uniformTraffic({ cars: 2, congestion: 0.2, speed: 12 }));
    run(motion, 10);
    expect(countCars(motion)).toBeLessThan(busy * 0.55);
    motion.setTraffic(uniformTraffic({ cars: 8, congestion: 0.8, speed: 5 }));
    run(motion, 10);
    expect(countCars(motion)).toBeGreaterThan(busy * 0.85);
  });

  it('empties the streets when there is no traffic', () => {
    const motion = start(uniformTraffic(light));
    motion.setTraffic(uniformTraffic({ cars: 0, congestion: 0, speed: 13 }));
    run(motion, 60);
    expect(countCars(motion)).toBe(0);
  });

  it('never makes a car jump', () => {
    const motion = start(simulatedTraffic);
    let before = positions(motion);
    let furthest = 0;
    for (let frame = 0; frame < 60 * 20; frame++) {
      motion.step(FRAME);
      const after = positions(motion);
      for (const [id, now] of after) {
        const last = before.get(id);
        if (last) furthest = Math.max(furthest, Math.hypot(now.x - last.x, now.y - last.y));
      }
      before = after;
    }
    // The fastest driver covers 13 m/s * 1.15 / 60 = 0.25 m a frame.
    expect(furthest).toBeLessThan(0.3);
  });

  it('keeps cars in the same lane apart', () => {
    const motion = start(simulatedTraffic);
    run(motion, 20);
    const byLane = new Map<string, number[]>();
    motion.visitCars((car, x, y, headingX, headingY) => {
      if (car.opacity < 1 || car.position < 0) return;
      const across = headingX !== 0 ? y : x;
      const key = `${headingX} ${headingY} ${across.toFixed(1)}`;
      byLane.set(key, [...(byLane.get(key) ?? []), headingX !== 0 ? x : y]);
    });
    let closest = Infinity;
    for (const along of byLane.values()) {
      along.sort((a, b) => a - b);
      for (let i = 1; i < along.length; i++) closest = Math.min(closest, along[i] - along[i - 1]);
    }
    expect(closest).toBeGreaterThan(MIN_SPACING - 0.01);
  });
});
