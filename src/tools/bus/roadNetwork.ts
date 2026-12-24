import type { City, Point, RoadSegment } from '../../city/types';

export interface RoadNetwork {
  city: City;
  /** Indexed by intersection id: the streets leaving it and where each one leads. */
  linksFrom: RoadLink[][];
}

interface RoadLink {
  to: number;
  segment: RoadSegment;
}

type Orientation = RoadSegment['orientation'];

/**
 * Extra meters a turn is worth when choosing a path. On a grid many paths are equally long, so
 * without this a line would zigzag.
 */
const TURN_PENALTY = 30;

export function createRoadNetwork(city: City): RoadNetwork {
  const linksFrom = city.intersections.map((): RoadLink[] => []);
  for (const segment of city.segments) {
    linksFrom[segment.from].push({ to: segment.to, segment });
    linksFrom[segment.to].push({ to: segment.from, segment });
  }
  return { city, linksFrom };
}

/** The street joining two neighboring intersections. */
export function segmentBetween(network: RoadNetwork, from: number, to: number): RoadSegment {
  const link = network.linksFrom[from].find((candidate) => candidate.to === to);
  if (!link) throw new Error(`Intersections ${from} and ${to} are not neighbors`);
  return link.segment;
}

/** Null when the nearest intersection is further away than `reach`. */
export function nearestIntersection(city: City, point: Point, reach: number): number | null {
  let nearest: number | null = null;
  let nearestDistance = reach;
  for (const { id, x, y } of city.intersections) {
    const distance = Math.hypot(x - point.x, y - point.y);
    if (distance <= nearestDistance) {
      nearest = id;
      nearestDistance = distance;
    }
  }
  return nearest;
}

interface PathOptions {
  /** Intersections the path can't pass through. */
  avoid?: Iterable<number>;
  /** The way the line is already running at the start, so that carrying on beats turning. */
  heading?: Orientation;
}

/** The shortest path along streets, both ends included. Null when everything is blocked. */
export function findPath(
  network: RoadNetwork,
  from: number,
  to: number,
  { avoid = [], heading }: PathOptions = {},
): number[] | null {
  const blocked = new Set(avoid);
  // Dijkstra's algorithm, where each state is an intersection and the way it was entered.
  const stateOf = (intersectionId: number, orientation: Orientation) =>
    intersectionId * 2 + (orientation === 'horizontal' ? 0 : 1);
  const stateCount = network.linksFrom.length * 2;
  const costs = new Array<number>(stateCount).fill(Infinity);
  const cameFrom = new Array<number>(stateCount).fill(-1);
  const settled = new Array<boolean>(stateCount).fill(false);

  if (heading !== 'vertical') costs[stateOf(from, 'horizontal')] = 0;
  if (heading !== 'horizontal') costs[stateOf(from, 'vertical')] = 0;

  while (true) {
    let current = -1;
    for (let state = 0; state < stateCount; state++) {
      if (settled[state] || costs[state] === Infinity) continue;
      if (current === -1 || costs[state] < costs[current]) current = state;
    }
    if (current === -1) return null;
    settled[current] = true;

    const intersectionId = current >> 1;
    if (intersectionId === to) {
      const path: number[] = [];
      for (let state = current; state !== -1; state = cameFrom[state]) path.unshift(state >> 1);
      return path;
    }

    for (const { to: neighbor, segment } of network.linksFrom[intersectionId]) {
      if (blocked.has(neighbor)) continue;
      const next = stateOf(neighbor, segment.orientation);
      const isTurn = stateOf(intersectionId, segment.orientation) !== current;
      const cost = costs[current] + segment.length + (isTurn ? TURN_PENALTY : 0);
      if (cost < costs[next]) {
        costs[next] = cost;
        cameFrom[next] = current;
      }
    }
  }
}
