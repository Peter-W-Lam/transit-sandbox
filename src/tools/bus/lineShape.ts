import type { BusRoute } from '../../city/types';
import { findPath, segmentBetween, type RoadNetwork } from './roadNetwork';

/**
 * Where a line runs and stops. A line never passes the same intersection twice, and both of
 * its ends are always stops. Every function here returns a new shape, or null when the change
 * isn't possible.
 */
export type LineShape = Readonly<Pick<BusRoute, 'intersectionIds' | 'stopIds'>>;

export const EMPTY_LINE: LineShape = { intersectionIds: [], stopIds: [] };

/** New stretches get a stop this often. The player can add or remove stops afterward. */
const BLOCKS_BETWEEN_STOPS = 2;

/** A line needs two ends before buses can run on it. */
export function isComplete(line: LineShape): boolean {
  return line.intersectionIds.length >= 2;
}

export function lastIntersection(line: LineShape): number | undefined {
  return line.intersectionIds.at(-1);
}

function isEnd(line: LineShape, intersectionId: number): boolean {
  return intersectionId === line.intersectionIds[0] || intersectionId === lastIntersection(line);
}

/** Puts stops in the order the line passes them, and drops any it no longer passes. */
function createShape(intersectionIds: number[], stops: Iterable<number>): LineShape {
  const isStop = new Set(stops);
  isStop.add(intersectionIds[0]);
  isStop.add(intersectionIds[intersectionIds.length - 1]);
  return { intersectionIds, stopIds: intersectionIds.filter((id) => isStop.has(id)) };
}

function reverse({ intersectionIds, stopIds }: LineShape): LineShape {
  return { intersectionIds: intersectionIds.toReversed(), stopIds: stopIds.toReversed() };
}

/** Continues the line from its last intersection. An empty line starts at the target. */
export function extendLine(
  network: RoadNetwork,
  line: LineShape,
  target: number,
): LineShape | null {
  const { intersectionIds, stopIds } = line;
  const end = lastIntersection(line);
  if (end === undefined) return createShape([target], []);
  if (intersectionIds.includes(target)) return null;

  const beforeEnd = intersectionIds.at(-2);
  const path = findPath(network, end, target, {
    avoid: intersectionIds,
    heading:
      beforeEnd === undefined ? undefined : segmentBetween(network, beforeEnd, end).orientation,
  });
  if (!path) return null;

  // Leaves out a stop that would land right before the target, which is a stop itself.
  const newStops = path.filter(
    (_, index) => index % BLOCKS_BETWEEN_STOPS === 0 && path.length - 1 - index >= 2,
  );
  return createShape([...intersectionIds, ...path.slice(1)], [...stopIds, ...newStops]);
}

/** Adds or removes a stop partway along the line. */
export function toggleStop(line: LineShape, intersectionId: number): LineShape | null {
  const { intersectionIds, stopIds } = line;
  if (!intersectionIds.includes(intersectionId) || isEnd(line, intersectionId)) return null;
  return createShape(
    intersectionIds,
    stopIds.includes(intersectionId)
      ? stopIds.filter((id) => id !== intersectionId)
      : [...stopIds, intersectionId],
  );
}

/** Cuts one end back to the next stop. Null once only two stops are left. */
export function shortenLine(line: LineShape, end: number): LineShape | null {
  const { intersectionIds, stopIds } = line;
  if (!isEnd(line, end) || stopIds.length < 3) return null;
  if (end === intersectionIds[0]) {
    return createShape(intersectionIds.slice(intersectionIds.indexOf(stopIds[1])), stopIds);
  }
  const newEnd = intersectionIds.indexOf(stopIds[stopIds.length - 2]);
  return createShape(intersectionIds.slice(0, newEnd + 1), stopIds);
}

/**
 * Changes the line to pass through the target. If an end of the line is closest, that end is
 * extended. Otherwise the closest stretch is moved over.
 */
export function rerouteLine(
  network: RoadNetwork,
  line: LineShape,
  target: number,
): LineShape | null {
  const { intersectionIds, stopIds } = line;
  if (intersectionIds.includes(target)) return null;

  const lastIndex = intersectionIds.length - 1;
  const closest = closestIndex(network, intersectionIds, target);
  if (closest === lastIndex) return extendLine(network, line, target);
  if (closest === 0) {
    const extended = extendLine(network, reverse(line), target);
    return extended && reverse(extended);
  }

  // Replaces as little of the line as possible, and widens that stretch until a path fits.
  for (let reach = 1; reach <= lastIndex; reach++) {
    const start = Math.max(0, closest - reach);
    const end = Math.min(lastIndex, closest + reach);
    const before = intersectionIds.slice(0, start + 1);
    const after = intersectionIds.slice(end);
    // Reusing part of the replaced stretch is a last resort, since it leaves a lopsided kink.
    for (const avoid of [intersectionIds, [...before, ...after]]) {
      const detour = findDetour(network, intersectionIds[start], target, intersectionIds[end], avoid);
      if (!detour) continue;
      return createShape([...before, ...detour, ...after], [...stopIds, target]);
    }
  }
  return null;
}

/** The intersections between `from` and `to` on a path through `via`. */
function findDetour(
  network: RoadNetwork,
  from: number,
  via: number,
  to: number,
  avoid: number[],
): number[] | null {
  const there = findPath(network, from, via, { avoid });
  if (!there) return null;
  const blocked = new Set([...avoid, ...there]);
  blocked.delete(to);
  const back = findPath(network, via, to, { avoid: blocked });
  return back && [...there.slice(1), ...back.slice(1, -1)];
}

/** Which of the line's intersections is the shortest trip from the target. Ends win ties. */
function closestIndex(network: RoadNetwork, intersectionIds: number[], target: number): number {
  const { intersections } = network.city;
  // Streets form a grid, so the trip is as long as the distance east plus the distance south.
  const distances = intersectionIds.map(
    (id) =>
      Math.abs(intersections[id].x - intersections[target].x) +
      Math.abs(intersections[id].y - intersections[target].y),
  );
  const nearest = Math.min(...distances);
  if (distances[distances.length - 1] === nearest) return distances.length - 1;
  return distances.indexOf(nearest);
}

/** What clicking an intersection does to an unfinished line. */
export function changeDraft(
  network: RoadNetwork,
  line: LineShape,
  clicked: number,
): LineShape | null {
  return toggleStop(line, clicked) ?? extendLine(network, line, clicked);
}

/** What clicking an intersection does to a finished line. */
export function changeFinishedLine(
  network: RoadNetwork,
  line: LineShape,
  clicked: number,
): LineShape | null {
  return (
    toggleStop(line, clicked) ?? shortenLine(line, clicked) ?? rerouteLine(network, line, clicked)
  );
}

/**
 * The stretches that differ between two shapes of a line. Each includes the intersections where
 * it meets the rest of the line, and is empty when there is nothing to show.
 */
export function compareShapes(
  before: LineShape,
  after: LineShape,
): { removed: number[]; added: number[] } {
  const old = before.intersectionIds;
  const current = after.intersectionIds;
  const shorter = Math.min(old.length, current.length);
  let same = 0;
  while (same < shorter && old[same] === current[same]) same++;
  let sameAtEnd = 0;
  while (sameAtEnd < shorter - same && old.at(-1 - sameAtEnd) === current.at(-1 - sameAtEnd)) {
    sameAtEnd++;
  }
  const changedPart = (ids: number[]) => {
    const part = ids.slice(Math.max(0, same - 1), ids.length - sameAtEnd + 1);
    return part.length > 1 ? part : [];
  };
  return { removed: changedPart(old), added: changedPart(current) };
}
