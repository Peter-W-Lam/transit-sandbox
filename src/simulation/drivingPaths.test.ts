import { describe, expect, it } from 'vitest';
import { generateCity } from '../city/generateCity';
import { generateCommuters } from '../city/generateCommuters';
import { createPathFinder, drivingSeconds, type DrivingPath, type FindDrivingPath } from './drivingPaths';
import { backwardLane, createRoadNetwork, forwardLane, laneToStep, lotAddress } from './roadNetwork';
import { TURN_SECONDS } from './tuning';

const city = generateCity();
const network = createRoadNetwork(city);
const findPathWithin = createPathFinder(network);
const findPath = (...search: Parameters<FindDrivingPath>): DrivingPath => {
  const path = findPathWithin(...search);
  if (!path) throw new Error('No path');
  return path;
};
const emptyStreets = network.length.map((length, lane) => length / network.freeSpeed[lane]);

/** The intersections at the start and end of a lane. */
function ends(lane: number): [start: number, end: number] {
  const { segmentId, direction } = laneToStep(lane);
  const { from, to } = city.segments[segmentId];
  return direction === 'forward' ? [from, to] : [to, from];
}

describe('driving paths', () => {
  it('run unbroken from every home to every workplace', () => {
    for (const { homeLotId, workLotId } of generateCommuters(city)) {
      const home = city.lots[homeLotId];
      const work = city.lots[workLotId];
      const { lanes } = findPath(lotAddress(city, home), lotAddress(city, work), emptyStreets);

      expect(lanes[0] >> 1).toBe(home.segmentId);
      expect(lanes[lanes.length - 1] >> 1).toBe(work.segmentId);
      for (let index = 1; index < lanes.length; index++) {
        expect(ends(lanes[index])[0]).toBe(ends(lanes[index - 1])[1]);
      }
    }
  });

  it('go straight when nothing is in the way', () => {
    const path = findPath({ segmentId: 0, fraction: 0.5 }, { segmentId: 3, fraction: 0.5 }, emptyStreets);
    expect(path.lanes).toEqual([0, 1, 2, 3].map(forwardLane));
    expect(path.shares).toEqual([0.5, 1, 1, 0.5]);
  });

  it('stay on the street when home and work share one', () => {
    const path = findPath({ segmentId: 4, fraction: 0.8 }, { segmentId: 4, fraction: 0.2 }, emptyStreets);
    expect(path.lanes).toEqual([backwardLane(4)]);
    expect(path.shares[0]).toBeCloseTo(0.6);
  });

  it('go around a jammed street', () => {
    const jammed = [...emptyStreets];
    jammed[forwardLane(1)] = 1000;
    const path = findPath({ segmentId: 0, fraction: 0.5 }, { segmentId: 3, fraction: 0.5 }, jammed);
    expect(path.lanes).not.toContain(forwardLane(1));
    expect(drivingSeconds(path, jammed)).toBeLessThan(1000);
  });

  it('are only found if quicker than the limit', () => {
    const farApart = [{ segmentId: 0, fraction: 0.5 }, { segmentId: 3, fraction: 0.5 }] as const;
    const sameStreet = [{ segmentId: 4, fraction: 0.1 }, { segmentId: 4, fraction: 0.9 }] as const;
    for (const [from, to] of [farApart, sameStreet]) {
      const seconds = drivingSeconds(findPath(from, to, emptyStreets), emptyStreets);
      expect(findPathWithin(from, to, emptyStreets, seconds * 1.01)).not.toBeNull();
      expect(findPathWithin(from, to, emptyStreets, seconds * 0.99)).toBeNull();
    }
  });

  it('match a slow but simple search', () => {
    // Relaxes every lane over and over until nothing improves.
    const uneven = emptyStreets.map((seconds, lane) => seconds * (1 + ((lane * 37) % 11)));
    const from = { segmentId: 12, fraction: 0.3 };
    const to = { segmentId: 187, fraction: 0.6 };
    const reached = uneven.map(() => Infinity);
    reached[forwardLane(from.segmentId)] = uneven[forwardLane(from.segmentId)] * 0.7;
    reached[backwardLane(from.segmentId)] = uneven[backwardLane(from.segmentId)] * 0.3;
    let best = Infinity;
    for (let improved = true; improved; ) {
      improved = false;
      reached.forEach((seconds, lane) => {
        for (const exit of network.exits[lane]) {
          const entered = seconds + (exit.isTurn ? TURN_SECONDS : 0);
          if (exit.lane === forwardLane(to.segmentId)) best = Math.min(best, entered + uneven[exit.lane] * 0.6);
          if (exit.lane === backwardLane(to.segmentId)) best = Math.min(best, entered + uneven[exit.lane] * 0.4);
          if (entered + uneven[exit.lane] < reached[exit.lane]) {
            reached[exit.lane] = entered + uneven[exit.lane];
            improved = true;
          }
        }
      });
    }
    expect(drivingSeconds(findPath(from, to, uneven), uneven)).toBeCloseTo(best);
  });
});
