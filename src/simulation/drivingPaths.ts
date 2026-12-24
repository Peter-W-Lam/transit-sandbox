import { backwardLane, forwardLane, type RoadNetwork, type StreetAddress } from './roadNetwork';
import { TURN_SECONDS } from './tuning';

export interface DrivingPath {
  lanes: number[];
  /** How much of each lane is driven. 1 for every lane except the first and last. */
  shares: number[];
  turns: number;
}

/** The quickest path, or null if there is none within the limit. */
export type FindDrivingPath = (
  from: StreetAddress,
  to: StreetAddress,
  /** Seconds to drive the whole of each lane. */
  laneSeconds: ArrayLike<number>,
  /** Only finds paths quicker than this. A tight limit makes the search much faster. */
  limitSeconds?: number,
) => DrivingPath | null;

export function drivingSeconds(path: DrivingPath, laneSeconds: ArrayLike<number>): number {
  return sumAlong(path, laneSeconds) + path.turns * TURN_SECONDS;
}

/** Adds up a per-lane amount, counting only the driven part of the first and last lanes. */
export function sumAlong({ lanes, shares }: DrivingPath, perLane: ArrayLike<number>): number {
  let total = 0;
  for (let index = 0; index < lanes.length; index++) total += perLane[lanes[index]] * shares[index];
  return total;
}

/** Dijkstra's algorithm over lanes instead of intersections, so that turns can cost time. */
export function createPathFinder({ laneCount, exits, isHorizontal }: RoadNetwork): FindDrivingPath {
  // Reused by every search, because the simulation runs thousands of them.
  const secondsToEnd = new Float64Array(laneCount);
  const previous = new Int32Array(laneCount);
  const queue = createQueue();

  return (from, to, laneSeconds, limitSeconds = Infinity) => {
    if (from.segmentId === to.segmentId) {
      const path = driveDownTheStreet(from, to);
      return drivingSeconds(path, laneSeconds) < limitSeconds ? path : null;
    }

    secondsToEnd.fill(Infinity);
    queue.clear();

    const start = (lane: number, share: number) => {
      secondsToEnd[lane] = laneSeconds[lane] * share;
      previous[lane] = -1;
      queue.push(lane, secondsToEnd[lane]);
    };
    const startForward = forwardLane(from.segmentId);
    const startBackward = backwardLane(from.segmentId);
    start(startForward, 1 - from.fraction);
    start(startBackward, from.fraction);

    const arriveForward = forwardLane(to.segmentId);
    let best = limitSeconds;
    let laneBeforeArriving = -1;
    let arrivalLane = -1;

    while (queue.size() > 0) {
      const reachedAt = queue.smallest();
      const lane = queue.pop();
      if (reachedAt >= best) break;
      if (reachedAt > secondsToEnd[lane]) continue;

      for (const exit of exits[lane]) {
        const entered = reachedAt + (exit.isTurn ? TURN_SECONDS : 0);
        if (exit.lane >> 1 === to.segmentId) {
          const share = exit.lane === arriveForward ? to.fraction : 1 - to.fraction;
          const arrived = entered + laneSeconds[exit.lane] * share;
          if (arrived < best) {
            best = arrived;
            laneBeforeArriving = lane;
            arrivalLane = exit.lane;
          }
          continue;
        }
        const reached = entered + laneSeconds[exit.lane];
        if (reached < secondsToEnd[exit.lane]) {
          secondsToEnd[exit.lane] = reached;
          previous[exit.lane] = lane;
          queue.push(exit.lane, reached);
        }
      }
    }
    if (arrivalLane === -1) return null;

    const lanes = [arrivalLane];
    for (let lane = laneBeforeArriving; lane !== -1; lane = previous[lane]) lanes.push(lane);
    lanes.reverse();

    const shares = lanes.map(() => 1);
    shares[0] = lanes[0] === startForward ? 1 - from.fraction : from.fraction;
    shares[shares.length - 1] = arrivalLane === arriveForward ? to.fraction : 1 - to.fraction;
    const turns = lanes.filter(
      (lane, index) => index > 0 && isHorizontal[lane] !== isHorizontal[lanes[index - 1]],
    ).length;
    return { lanes, shares, turns };
  };
}

function driveDownTheStreet(from: StreetAddress, to: StreetAddress): DrivingPath {
  const isForward = to.fraction >= from.fraction;
  const lane = isForward ? forwardLane(from.segmentId) : backwardLane(from.segmentId);
  return { lanes: [lane], shares: [Math.abs(to.fraction - from.fraction)], turns: 0 };
}

/** A binary heap of lanes, smallest priority first. */
function createQueue() {
  const lanes: number[] = [];
  const priorities: number[] = [];

  return {
    size: () => lanes.length,
    smallest: () => priorities[0],
    clear(): void {
      lanes.length = 0;
      priorities.length = 0;
    },
    push(lane: number, priority: number): void {
      let index = lanes.length;
      while (index > 0) {
        const parent = (index - 1) >> 1;
        if (priorities[parent] <= priority) break;
        lanes[index] = lanes[parent];
        priorities[index] = priorities[parent];
        index = parent;
      }
      lanes[index] = lane;
      priorities[index] = priority;
    },
    /** Only call this when the queue has something in it. */
    pop(): number {
      const smallestLane = lanes[0];
      const lane = lanes.pop()!;
      const priority = priorities.pop()!;
      const count = lanes.length;
      if (count === 0) return smallestLane;

      let index = 0;
      while (true) {
        let child = index * 2 + 1;
        if (child + 1 < count && priorities[child + 1] < priorities[child]) child++;
        if (child >= count || priorities[child] >= priority) break;
        lanes[index] = lanes[child];
        priorities[index] = priorities[child];
        index = child;
      }
      lanes[index] = lane;
      priorities[index] = priority;
      return smallestLane;
    },
  };
}
