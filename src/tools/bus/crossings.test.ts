import { describe, expect, it } from 'vitest';
import type { BusRoute } from '../../city/types';
import { stopAtCrossings, stopsToShare } from './crossings';
import { EMPTY_LINE, type LineShape } from './lineShape';

const at = (column: number, row: number) => row * 11 + column;
const acrossRow = (row: number, from = 0, to = 10) =>
  Array.from({ length: to - from + 1 }, (_, index) => at(from + index, row));
const downColumn = (column: number) => Array.from({ length: 11 }, (_, row) => at(column, row));

function shape(intersectionIds: number[]): LineShape {
  const last = intersectionIds.length - 1;
  const stopIds = intersectionIds.filter((_, index) => index % 2 === 0 || index === last);
  return { intersectionIds, stopIds };
}

function route(id: number, intersectionIds: number[]): BusRoute {
  const { stopIds } = shape(intersectionIds);
  return { id, color: '#000000', intersectionIds, stopIds, busCount: 4 };
}

describe('stops where lines meet', () => {
  // Both lines stop at even places, so neither stops at column 5, row 5.
  const across = route(1, acrossRow(5));
  const down = shape(downColumn(5));

  it('are added to the new line and to the one it crosses', () => {
    const connected = stopAtCrossings(EMPTY_LINE, down, [across]);
    expect(connected.stopIds).toEqual([...down.stopIds, at(5, 5)].toSorted((a, b) => a - b));
    expect(stopsToShare(EMPTY_LINE, connected, [across])).toEqual(
      new Map([[1, [...across.stopIds, at(5, 5)].toSorted((a, b) => a - b)]]),
    );
  });

  it('change nothing where both lines already stop, or where lines never meet', () => {
    const connected = stopAtCrossings(EMPTY_LINE, shape(downColumn(4)), [route(1, acrossRow(4))]);
    expect(connected).toEqual(shape(downColumn(4)));
    expect(stopsToShare(EMPTY_LINE, connected, [route(1, acrossRow(4))]).size).toBe(0);
    expect(stopAtCrossings(EMPTY_LINE, down, [route(1, acrossRow(5, 6, 10))])).toEqual(down);
  });

  it('are only added at both ends of a street that lines share', () => {
    const connected = stopAtCrossings(EMPTY_LINE, shape(acrossRow(5)), [
      route(1, [at(3, 4), ...acrossRow(5, 3, 7), at(7, 6)]),
    ]);
    const added = connected.stopIds.filter((id) => !shape(acrossRow(5)).stopIds.includes(id));
    expect(added).toEqual([at(3, 5), at(7, 5)]);
  });

  it('stay removed once the player removes them', () => {
    const shorter = shape(downColumn(5).slice(0, 9));
    expect(stopAtCrossings(shorter, down, [across]).stopIds).not.toContain(at(5, 5));
    expect(stopsToShare(EMPTY_LINE, down, [across]).size).toBe(0);
  });
});
