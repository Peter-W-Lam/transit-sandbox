import { describe, expect, it } from 'vitest';
import { generateCity } from '../city/generateCity';
import { generateCommuters } from '../city/generateCommuters';
import type { BusRoute, Commuter, FactorScores } from '../city/types';
import { simulate } from './simulate';
import { CARS_PER_COMMUTER } from './tuning';
import type { SimulationResult } from './types';

const city = generateCity();
const commuters = generateCommuters(city);
const withoutBuses = simulate(city, commuters, []);

/** A line along a whole east-west street, stopping at every other intersection. */
function lineAlongRow(row: number, changes: Partial<BusRoute> = {}): BusRoute {
  const intersectionIds = Array.from({ length: 11 }, (_, column) => row * 11 + column);
  return {
    id: row,
    color: '#000000',
    intersectionIds,
    stopIds: intersectionIds.filter((_, index) => index % 2 === 0),
    busCount: 4,
    ...changes,
  };
}

const downtownLine = lineAlongRow(5);
const withDowntownLine = simulate(city, commuters, [downtownLine]);

const riders = ({ trips }: SimulationResult) => trips.filter(({ mode }) => mode === 'bus').length;
const total = ({ time, cost, comfort, reliability }: FactorScores) =>
  time + cost + comfort + reliability;
const countCars = ({ traffic }: SimulationResult, segmentIds: number[]) =>
  segmentIds.reduce((sum, id) => sum + traffic[id].forward.cars + traffic[id].backward.cars, 0);

describe('mode choice', () => {
  it('has everyone drive when there are no buses', () => {
    expect(riders(withoutBuses)).toBe(0);
    expect(withoutBuses.trips.every(({ busScore }) => busScore === null)).toBe(true);
  });

  it('thins traffic downtown when a line runs through it', () => {
    const { bounds } = city;
    const downtown = city.segments
      .filter(({ from, to }) =>
        [from, to].every((id) => {
          const { x, y } = city.intersections[id];
          return Math.hypot(x - bounds.width / 2, y - bounds.height / 2) < 300;
        }),
      )
      .map(({ id }) => id);

    expect(riders(withDowntownLine)).toBeGreaterThan(commuters.length * 0.08);
    expect(countCars(withDowntownLine, downtown)).toBeLessThan(
      countCars(withoutBuses, downtown) * 0.9,
    );
  });

  it('leaves traffic exactly as it was when a line is no use to anyone', () => {
    expect(simulate(city, commuters, [lineAlongRow(0)]).traffic).toEqual(withoutBuses.traffic);
  });

  it('goes back to the same traffic once the line is deleted', () => {
    simulate(city, commuters, [downtownLine]);
    expect(simulate(city, commuters, [])).toEqual(withoutBuses);
    expect(simulate(generateCity(), generateCommuters(city), [])).toEqual(withoutBuses);
  });

  it('gives everyone the option with the lower total', () => {
    for (const { mode, carScore, busScore } of withDowntownLine.trips) {
      const car = total(carScore!);
      const bus = busScore ? total(busScore) : Infinity;
      // Nobody switches to save less than 1%.
      if (mode === 'car') expect(car).toBeLessThan(bus * 1.011);
      else expect(bus).toBeLessThan(car * 1.011);
    }
  });

  it('takes bus riders off the road, but remembers the drive they avoided', () => {
    const driven = withDowntownLine.trips
      .filter(({ mode }) => mode === 'car')
      .reduce((sum, { drivingPath }) => sum + drivingPath.length, 0);
    const everySegment = city.segments.map(({ id }) => id);
    expect(countCars(withDowntownLine, everySegment)).toBe(driven * CARS_PER_COMMUTER);
    expect(withDowntownLine.trips.every(({ drivingPath }) => drivingPath.length > 0)).toBe(true);
  });

  it('attracts more riders with more buses', () => {
    const ridersWith = (busCount: number) =>
      riders(simulate(city, commuters, [{ ...downtownLine, busCount }]));
    expect(ridersWith(1)).toBeLessThan(ridersWith(4));
    expect(ridersWith(4)).toBeLessThan(ridersWith(12));
  });

  it.each([
    ['cost', 'more'],
    ['time', 'fewer'],
    ['comfort', 'fewer'],
    ['reliability', 'fewer'],
  ] as const)('caring more about %s means %s bus riders', (factor, expected) => {
    const fussier = commuters.map(
      (commuter): Commuter => ({
        ...commuter,
        weights: { ...commuter.weights, [factor]: commuter.weights[factor] * 2 },
      }),
    );
    const change = riders(simulate(city, fussier, [downtownLine])) - riders(withDowntownLine);
    expect(Math.sign(change)).toBe(expected === 'more' ? 1 : -1);
  });

  it('ignores lines that cannot carry anyone yet', () => {
    const unfinished = [
      { ...downtownLine, stopIds: downtownLine.stopIds.slice(0, 1) },
      { ...downtownLine, busCount: 0 },
      { ...downtownLine, intersectionIds: [], stopIds: [] },
    ];
    expect(simulate(city, commuters, unfinished)).toEqual(withoutBuses);
  });

  it('refuses a line that leaves the streets', () => {
    const jump = { ...downtownLine, intersectionIds: [0, 60], stopIds: [0, 60] };
    expect(() => simulate(city, commuters, [jump])).toThrow('No street joins');
  });
});
