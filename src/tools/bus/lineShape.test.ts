import { describe, expect, it } from 'vitest';
import { generateCity } from '../../city/generateCity';
import {
  changeFinishedLine,
  compareShapes,
  EMPTY_LINE,
  extendLine,
  rerouteLine,
  shortenLine,
  toggleStop,
  type LineShape,
} from './lineShape';
import { createRoadNetwork, segmentBetween } from './roadNetwork';

const network = createRoadNetwork(generateCity());
const at = (column: number, row: number) => row * 11 + column;
const row = (from: number, to: number, y: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => at(from + index, y));

/** Runs east along row 5 from column 2 to 8, stopping at every other intersection. */
const straight: LineShape = {
  intersectionIds: row(2, 8, 5),
  stopIds: [at(2, 5), at(4, 5), at(6, 5), at(8, 5)],
};

function expectValid({ intersectionIds, stopIds }: LineShape): void {
  expect(new Set(intersectionIds).size).toBe(intersectionIds.length);
  for (let index = 1; index < intersectionIds.length; index++) {
    expect(() =>
      segmentBetween(network, intersectionIds[index - 1], intersectionIds[index]),
    ).not.toThrow();
  }
  expect(stopIds).toEqual(intersectionIds.filter((id) => stopIds.includes(id)));
  expect(stopIds[0]).toBe(intersectionIds[0]);
  expect(stopIds.at(-1)).toBe(intersectionIds.at(-1));
}

describe('extendLine', () => {
  it('starts, then runs along the streets with a stop every other block', () => {
    const start = extendLine(network, EMPTY_LINE, at(2, 5))!;
    expect(start).toEqual({ intersectionIds: [at(2, 5)], stopIds: [at(2, 5)] });
    expect(extendLine(network, start, at(8, 5))).toEqual(straight);
  });

  it('does not put a stop one block before the end', () => {
    const start = extendLine(network, EMPTY_LINE, at(2, 5))!;
    expect(extendLine(network, start, at(5, 5))!.stopIds).toEqual([at(2, 5), at(5, 5)]);
  });

  it('never crosses itself', () => {
    const next = extendLine(network, straight, at(1, 5))!;
    expectValid(next);
    expect(extendLine(network, straight, at(4, 5))).toBeNull();
  });
});

describe('toggleStop', () => {
  it('adds and removes stops partway, but never at the ends', () => {
    const added = toggleStop(straight, at(3, 5))!;
    expect(added.stopIds).toEqual([at(2, 5), at(3, 5), at(4, 5), at(6, 5), at(8, 5)]);
    expect(toggleStop(added, at(3, 5))).toEqual(straight);
    expect(toggleStop(straight, at(2, 5))).toBeNull();
    expect(toggleStop(straight, at(0, 0))).toBeNull();
  });
});

describe('shortenLine', () => {
  it('cuts either end back to the next stop', () => {
    expect(shortenLine(straight, at(8, 5))!.intersectionIds).toEqual(row(2, 6, 5));
    expect(shortenLine(straight, at(2, 5))!.intersectionIds).toEqual(row(4, 8, 5));
  });

  it('always leaves two stops', () => {
    const short: LineShape = { intersectionIds: row(2, 4, 5), stopIds: [at(2, 5), at(4, 5)] };
    expect(shortenLine(short, at(4, 5))).toBeNull();
  });
});

describe('rerouteLine', () => {
  it('extends whichever end is closest', () => {
    const east = rerouteLine(network, straight, at(10, 5))!;
    expect(east.intersectionIds).toEqual(row(2, 10, 5));
    const west = rerouteLine(network, straight, at(0, 5))!;
    expect(west.intersectionIds).toEqual(row(0, 8, 5));
  });

  it('moves the closest stretch over to the target', () => {
    const next = rerouteLine(network, straight, at(5, 4))!;
    expect(next.intersectionIds).toEqual([
      ...row(2, 4, 5),
      ...row(4, 6, 4),
      ...row(6, 8, 5),
    ]);
    expect(next.stopIds).toContain(at(5, 4));
    expectValid(next);
  });

  it('gives a valid line for every intersection in the city, on straight and bent lines', () => {
    const start = extendLine(network, EMPTY_LINE, at(1, 1))!;
    const bent = extendLine(network, extendLine(network, start, at(6, 7))!, at(2, 9))!;
    for (const line of [straight, bent]) {
      for (let target = 0; target < 121; target++) {
        const next = changeFinishedLine(network, line, target);
        expect(next, `target ${target}`).not.toBeNull();
        expectValid(next!);
        const alreadyOnLine = line.intersectionIds.includes(target);
        if (!alreadyOnLine) expect(next!.stopIds).toContain(target);
      }
    }
  });
});

describe('compareShapes', () => {
  it('finds the stretch that moved', () => {
    const next = rerouteLine(network, straight, at(5, 4))!;
    expect(compareShapes(straight, next)).toEqual({
      removed: row(4, 6, 5),
      added: [at(4, 5), ...row(4, 6, 4), at(6, 5)],
    });
  });

  it('handles changes at either end', () => {
    expect(compareShapes(straight, shortenLine(straight, at(8, 5))!)).toEqual({
      removed: row(6, 8, 5),
      added: [],
    });
    expect(compareShapes(straight, rerouteLine(network, straight, at(0, 5))!)).toEqual({
      removed: [],
      added: row(0, 2, 5),
    });
  });

  it('finds nothing when only stops change', () => {
    expect(compareShapes(straight, toggleStop(straight, at(3, 5))!)).toEqual({
      removed: [],
      added: [],
    });
  });
});
