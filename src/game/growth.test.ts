import { describe, expect, it, vi } from 'vitest';
import { floorArea, generateCity } from '../city/generateCity';
import { generateCommuters } from '../city/generateCommuters';
import { DAY_SECONDS } from '../simulation/tuning';
import type { Simulate, Trip } from '../simulation/types';
import { createGame } from './game';
import { buildOnParking } from './growth';

const city = generateCity();
const commuters = generateCommuters(city);
const parkingLots = city.lots.filter((lot) => lot.use === 'parking');
const [lot] = parkingLots;

describe('building on a parking lot', () => {
  const grown = buildOnParking(city, commuters, [lot.id]);
  const built = grown.city.lots[lot.id];

  it('puts up a building like the others on the block', () => {
    const neighbor = city.blocks[lot.blockId].lotIds
      .map((id) => city.lots[id])
      .find(({ building }) => building)!;
    expect(built).toMatchObject({ id: lot.id, use: 'jobs', rect: lot.rect, wasParking: true });
    expect(built.building!.kind).toBe(neighbor.building!.kind);
    const { footprint } = built.building!;
    expect(footprint.x).toBeGreaterThanOrEqual(lot.rect.x);
    expect(footprint.y).toBeGreaterThanOrEqual(lot.rect.y);
    expect(footprint.x + footprint.width).toBeLessThanOrEqual(lot.rect.x + lot.rect.width + 1e-9);
    expect(footprint.y + footprint.height).toBeLessThanOrEqual(lot.rect.y + lot.rect.height + 1e-9);
  });

  it('leaves the rest of the city as it was', () => {
    expect(grown.city.segments).toBe(city.segments);
    expect(grown.city.intersections).toBe(city.intersections);
    grown.city.lots.forEach((after, id) => {
      if (id !== lot.id) expect(after).toBe(city.lots[id]);
    });
    expect(city.lots[lot.id].use).toBe('parking');
    expect(grown.commuters.slice(0, commuters.length)).toEqual(commuters);
  });

  it('hires as many people for its size as the rest of the city does', () => {
    const jobsFloorArea = city.lots.reduce(
      (sum, each) => sum + (each.use === 'jobs' ? floorArea(each) : 0),
      0,
    );
    const expected = Math.ceil((floorArea(built) * commuters.length) / jobsFloorArea);
    expect(grown.newCommuterIds).toHaveLength(expected);
    expect(expected).toBeGreaterThan(0);
    expect(grown.commuters).toHaveLength(commuters.length + expected);
  });

  it('gives each new worker the next id and a home nobody commuted from', () => {
    const taken = new Set(commuters.map(({ homeLotId }) => homeLotId));
    grown.newCommuterIds.forEach((id, index) => {
      const worker = grown.commuters[id];
      expect(id).toBe(commuters.length + index);
      expect(worker).toMatchObject({ id, workLotId: lot.id });
      expect(grown.city.lots[worker.homeLotId].use).toBe('homes');
      expect(taken.has(worker.homeLotId)).toBe(false);
      taken.add(worker.homeLotId);
    });
  });

  it('always grows the same way', () => {
    expect(buildOnParking(city, commuters, [lot.id])).toEqual(grown);
  });

  it('builds on several lots at once', () => {
    const ids = parkingLots.slice(0, 3).map(({ id }) => id);
    const several = buildOnParking(city, commuters, ids);
    for (const id of ids) expect(several.city.lots[id].use).toBe('jobs');
    const homes = several.commuters.map(({ homeLotId }) => homeLotId);
    expect(new Set(homes).size).toBe(homes.length);
  });

  it('refuses to build on anything else', () => {
    const home = city.lots.find(({ use }) => use === 'homes')!;
    expect(() => buildOnParking(city, commuters, [home.id])).toThrow();
  });
});

describe('overnight growth', () => {
  const line = { color: '#123456', intersectionIds: [0, 1, 2], stopIds: [0, 2], busCount: 1 };

  /** Everyone rides the bus as soon as there is a line, which empties every parking lot. */
  const simulate = vi.fn<Simulate>((_city, people, routes, fare = 0) => ({
    fare,
    traffic: [],
    trips: people.map(
      () =>
        (routes.length > 0
          ? { mode: 'bus', ride: [{ routeId: routes[0].id }] }
          : { mode: 'car', ride: null }) as Partial<Trip> as Trip,
    ),
  }));
  const start = () => createGame(city, commuters, simulate, 100_000);
  const lotsLeft = (game: ReturnType<typeof start>) =>
    game.state.city.lots.filter(({ use }) => use === 'parking').length;
  const nextMorning = (game: ReturnType<typeof start>) =>
    game.tick((Math.floor(game.clock.days) + 1 - game.clock.days) * DAY_SECONDS);

  it('builds nothing while everyone drives', () => {
    const game = start();
    for (let day = 0; day < 3; day++) nextMorning(game);
    expect(game.state.city).toBe(city);
    expect(game.state.commuters).toBe(commuters);
    expect(game.state.emptySince.size).toBe(0);
    expect(game.state.overnight).toBeNull();
  });

  it('builds on one empty lot each morning, and reports who came to work there', () => {
    const game = start();
    game.addRoute(line);
    expect(game.state.emptySince.size).toBeGreaterThan(parkingLots.length / 2);
    const listener = vi.fn();
    game.subscribe(listener);

    nextMorning(game);
    const { city: grown, commuters: people, overnight, simulation } = game.state;
    expect(lotsLeft(game)).toBe(parkingLots.length - 1);
    expect(overnight!.builtLotIds).toHaveLength(1);
    expect(grown.lots[overnight!.builtLotIds[0]]).toMatchObject({ use: 'jobs', wasParking: true });
    expect(people.length - commuters.length).toBe(overnight!.newWorkers);
    expect(overnight!.newRiders).toBe(overnight!.newWorkers);
    expect(simulate).toHaveBeenLastCalledWith(grown, people, game.state.routes, game.state.fare);
    expect(simulation.trips).toHaveLength(people.length);
    expect(game.state.parking.has(overnight!.builtLotIds[0])).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);

    nextMorning(game);
    expect(lotsLeft(game)).toBe(parkingLots.length - 2);
    expect(game.state.overnight).not.toBe(overnight);
  });

  it('starts a new comparison, so the numbers only show what the player changed', () => {
    const game = start();
    game.addRoute(line);
    expect(game.state.comparedTo.simulation).not.toBe(game.state.simulation);
    nextMorning(game);
    expect(game.state.comparedTo).toEqual({
      routes: game.state.routes,
      simulation: game.state.simulation,
    });
  });

  it('waits until a lot has stood empty through an evening and a night', () => {
    const game = start();
    game.tick(DAY_SECONDS * 0.6);
    game.addRoute(line);
    nextMorning(game);
    expect(lotsLeft(game)).toBe(parkingLots.length);
    nextMorning(game);
    expect(lotsLeft(game)).toBe(parkingLots.length - 1);
  });

  it('never tears a building down, and stops building when the buses stop', () => {
    const game = start();
    const id = game.addRoute(line)!;
    nextMorning(game);
    const built = game.state.overnight!.builtLotIds[0];
    game.deleteRoute(id);
    expect(game.state.emptySince.size).toBe(0);

    nextMorning(game);
    expect(game.state.overnight).toBeNull();
    expect(game.state.city.lots[built].use).toBe('jobs');
    expect(lotsLeft(game)).toBe(parkingLots.length - 1);
    expect(game.state.commuters.length).toBeGreaterThan(commuters.length);
  });
});
