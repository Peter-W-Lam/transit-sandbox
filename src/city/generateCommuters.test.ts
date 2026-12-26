import { describe, expect, it } from 'vitest';
import { generateCity } from './generateCity';
import { generateCommuters } from './generateCommuters';

describe('generateCommuters', () => {
  const city = generateCity();
  const commuters = generateCommuters(city);

  it('gives the same commuters every time', () => {
    expect(generateCommuters(city)).toEqual(commuters);
  });

  it('creates 600 commuters whose ids are their positions', () => {
    expect(commuters.map(({ id }) => id)).toEqual(Array.from({ length: 600 }, (_, id) => id));
  });

  it('sends everyone from a home of their own to a workplace', () => {
    for (const { homeLotId, workLotId } of commuters) {
      expect(city.lots[homeLotId].use).toBe('homes');
      expect(city.lots[workLotId].use).toBe('jobs');
    }
    expect(new Set(commuters.map(({ homeLotId }) => homeLotId)).size).toBe(commuters.length);
  });

  it('sends more people to towers than to mid-rises', () => {
    const towerJobs = commuters.filter(
      ({ workLotId }) => city.lots[workLotId].building?.kind === 'tower',
    );
    expect(towerJobs.length).toBeGreaterThan(commuters.length / 2);
  });

  it('gives commuters different, positive weights', () => {
    const weights = commuters.flatMap((commuter) => Object.values(commuter.weights));
    expect(Math.min(...weights)).toBeGreaterThan(0);
    expect(new Set(weights).size).toBeGreaterThan(commuters.length);
  });
});
