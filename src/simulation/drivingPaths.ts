import { backwardLane, forwardLane, type RoadNetwork, type StreetAddress } from './roadNetwork';
import { TURN_SECONDS } from './tuning';

export interface DrivingPath {
  lanes: number[];
  /** How much of each lane is driven. 1 for every lane except the first and last. */
  shares: number[];
  /** Travel time at the speeds the path was chosen for. */
  seconds: number;
}

export type FindDrivingPath = (
  from: StreetAddress,
  to: StreetAddress,
  /** Seconds to drive the whole of each lane. */
  laneSeconds: ArrayLike<number>,
) => DrivingPath;

/** Dijkstra's algorithm over lanes instead of intersections, so that turns can cost time. */
export function createPathFinder({ laneCount, exits }: RoadNetwork): FindDrivingPath {
  // Reused by every search, because the simulation runs thousands of them.
  const secondsToEnd = new Float64Array(laneCount);
  const previous = new Int32Array(laneCount);
  const queue = createQueue();

  return (from, to, laneSeconds) => {
    if (from.segmentId === to.segmentId) return driveDownTheStreet(from, to, laneSeconds);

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
    let best = Infinity;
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
    if (arrivalLane === -1) throw new Error('The two addresses are not connected by road');

    const lanes = [arrivalLane];
    for (let lane = laneBeforeArriving; lane !== -1; lane = previous[lane]) lanes.push(lane);
    lanes.reverse();

    const shares = lanes.map(() => 1);
    shares[0] = lanes[0] === startForward ? 1 - from.fraction : from.fraction;
    shares[shares.length - 1] = arrivalLane === arriveForward ? to.fraction : 1 - to.fraction;
    return { lanes, shares, seconds: best };
  };
}

function driveDownTheStreet(
  from: StreetAddress,
  to: StreetAddress,
  laneSeconds: ArrayLike<number>,
): DrivingPath {
  const isForward = to.fraction >= from.fraction;
  const lane = isForward ? forwardLane(from.segmentId) : backwardLane(from.segmentId);
  const share = Math.abs(to.fraction - from.fraction);
  return { lanes: [lane], shares: [share], seconds: laneSeconds[lane] * share };
}

/** A binary heap of lanes, smallest priority first. */
function createQueue() {
  const lanes: number[] = [];
  const priorities: number[] = [];

  function swap(a: number, b: number): void {
    [lanes[a], lanes[b]] = [lanes[b], lanes[a]];
    [priorities[a], priorities[b]] = [priorities[b], priorities[a]];
  }

  return {
    size: () => lanes.length,
    smallest: () => priorities[0],
    clear(): void {
      lanes.length = 0;
      priorities.length = 0;
    },
    push(lane: number, priority: number): void {
      let index = lanes.push(lane) - 1;
      priorities.push(priority);
      while (index > 0) {
        const parent = (index - 1) >> 1;
        if (priorities[parent] <= priorities[index]) break;
        swap(parent, index);
        index = parent;
      }
    },
    /** Only call this when the queue has something in it. */
    pop(): number {
      swap(0, lanes.length - 1);
      const lane = lanes.pop()!;
      priorities.pop();
      let index = 0;
      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < lanes.length && priorities[left] < priorities[smallest]) smallest = left;
        if (right < lanes.length && priorities[right] < priorities[smallest]) smallest = right;
        if (smallest === index) return lane;
        swap(smallest, index);
        index = smallest;
      }
    },
  };
}
