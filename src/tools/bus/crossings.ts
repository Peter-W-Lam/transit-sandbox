import type { BusRoute } from '../../city/types';
import type { StopChanges } from '../../game/game';
import type { LineShape } from './lineShape';

// Riders change buses where two lines stop at the same intersection. New stretches of a line get
// a stop wherever they meet another line, so that lines that cross on the map always connect.

/**
 * Whether two lines meet at an intersection. They don't when they share the street on both sides
 * of it, since otherwise lines running together would have to stop at every corner.
 */
function meetAt(a: readonly number[], b: readonly number[], intersectionId: number): boolean {
  const neighborsOnA = neighbors(a, intersectionId);
  const neighborsOnB = neighbors(b, intersectionId);
  if (!neighborsOnA || !neighborsOnB) return false;
  return neighborsOnA.filter((id) => neighborsOnB.includes(id)).length < 2;
}

/** Null when the line doesn't pass the intersection. */
function neighbors(line: readonly number[], intersectionId: number): number[] | null {
  const index = line.indexOf(intersectionId);
  if (index === -1) return null;
  return [line[index - 1], line[index + 1]].filter((id) => id !== undefined);
}

/** The intersections a change adds to a line. */
function addedBy(before: LineShape, after: LineShape): number[] {
  return after.intersectionIds.filter((id) => !before.intersectionIds.includes(id));
}

/** Adds stops where the new part of a line meets others. Leaves alone what was there before. */
export function stopAtCrossings(
  before: LineShape,
  after: LineShape,
  others: readonly BusRoute[],
): LineShape {
  const stops = new Set(after.stopIds);
  for (const id of addedBy(before, after)) {
    if (others.some(({ intersectionIds }) => meetAt(after.intersectionIds, intersectionIds, id))) {
      stops.add(id);
    }
  }
  const { intersectionIds } = after;
  return { intersectionIds, stopIds: intersectionIds.filter((id) => stops.has(id)) };
}

/** The stops that other lines need so that riders can change at the new part of a line. */
export function stopsToShare(
  before: LineShape,
  after: LineShape,
  others: readonly BusRoute[],
): StopChanges {
  const added = addedBy(before, after).filter((id) => after.stopIds.includes(id));
  const changes = new Map<number, number[]>();
  for (const { id: routeId, intersectionIds, stopIds } of others) {
    const missing = added.filter(
      (id) => !stopIds.includes(id) && meetAt(after.intersectionIds, intersectionIds, id),
    );
    if (missing.length === 0) continue;
    changes.set(
      routeId,
      intersectionIds.filter((id) => stopIds.includes(id) || missing.includes(id)),
    );
  }
  return changes;
}
