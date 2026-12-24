import { describe, expect, it } from 'vitest';
import { generateCity } from '../city/generateCity';
import { generateCommuters } from '../city/generateCommuters';
import { simulate } from './simulate';

// What the rest of the game relies on, whatever happens inside the simulation.
describe('simulate', () => {
  const city = generateCity();
  const commuters = generateCommuters(city);
  const result = simulate(city, commuters, []);

  it('returns traffic for every segment and a trip for every commuter', () => {
    expect(result.traffic).toHaveLength(city.segments.length);
    expect(result.trips).toHaveLength(commuters.length);
  });

  it('gives the same result for the same inputs', () => {
    expect(simulate(city, commuters, [])).toEqual(result);
  });

  it('never returns negative traffic or stopped cars', () => {
    for (const { cars, congestion, speed } of result.traffic.flatMap((sides) => [
      sides.forward,
      sides.backward,
    ])) {
      expect(cars).toBeGreaterThanOrEqual(0);
      expect(congestion).toBeGreaterThanOrEqual(0);
      expect(speed).toBeGreaterThan(0);
    }
  });
});
