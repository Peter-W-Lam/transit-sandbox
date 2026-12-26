import type { BusRoute, City, Commuter } from '../city/types';
import { fareDays } from '../simulation/dayCycle';
import { findParking, trackEmptyLots, type Parking } from '../simulation/parking';
import { dailyFares } from '../simulation/summary';
import {
  DAY_SECONDS,
  EMPTY_DAYS_BEFORE_BUILDING,
  FARE_DOLLARS,
  FAST_FORWARD_SPEED,
  LOTS_BUILT_PER_NIGHT,
  STARTING_DOLLARS,
} from '../simulation/tuning';
import type { Simulate, SimulationResult } from '../simulation/types';
import { costOfChange, costOfLine, dailyBudget } from './budget';
import { buildOnParking, mayBuildOn } from './growth';

/** Stops for lines to have from now on, by route id. */
export type StopChanges = ReadonlyMap<number, number[]>;

export type ToolName = 'inspect' | 'bus';

/** What the city built while the player slept. */
export interface OvernightReport {
  /** Parking lots that are buildings now. */
  builtLotIds: number[];
  /** People who started working in them. */
  newWorkers: number;
  /** How many of those take the bus. */
  newRiders: number;
}

export interface GameState {
  /** Grows overnight. Lots can change, but streets and ids never do. */
  readonly city: City;
  /** New people are added to the end, so everyone keeps their id. */
  readonly commuters: readonly Commuter[];
  readonly routes: readonly BusRoute[];
  /** Dollars each rider pays, on every line. */
  readonly fare: number;
  /** Always matches the current city, routes and fare. */
  readonly simulation: SimulationResult;
  /** How full each parking lot is. Always matches the simulation. */
  readonly parking: Parking;
  /** Parking lots with no cars left, and when each one emptied in days since the game started. */
  readonly emptySince: ReadonlyMap<number, number>;
  /** Null after a night when nothing was built. */
  readonly overnight: OvernightReport | null;
  /**
   * The city before the player started on the line they last worked on, or on a new fare. Starts
   * again each time the city grows, so it only ever shows what the player changed.
   */
  readonly comparedTo: Pick<GameState, 'routes' | 'simulation'>;
  readonly activeTool: ToolName;
  readonly selectedCommuterId: number | null;
  readonly isPaused: boolean;
  readonly isFastForwarding: boolean;
}

export interface GameClock {
  /** Days since the game started at 6 am, including the part of today that has gone by. */
  readonly days: number;
  /** Dollars. Running buses can push it below zero, but buying things can't. */
  readonly balance: number;
}

/**
 * Holds everything that changes during play. Read from `state`, and change it only through
 * these functions, which rerun the simulation when needed and then tell subscribers.
 */
export interface Game {
  /** Replaced on every change, never edited in place. Read it fresh each time. */
  readonly state: GameState;
  /** Changes all the time without telling subscribers, so read it every frame. */
  readonly clock: GameClock;
  /**
   * Lets real time pass. Moves the clock, collects fares and pays for buses, unless paused. At
   * the start of each day the city builds on a parking lot that has stood empty.
   */
  tick(seconds: number): void;
  /**
   * Buys a finished route and returns its id, or null if it costs too much. `otherStops` replaces
   * the stops of the routes it lists, all in the same change and for free.
   */
  addRoute(route: Omit<BusRoute, 'id'>, otherStops?: StopChanges): number | null;
  /**
   * Pays for what the change adds, and pays back any buses it removes. Returns what it cost, or
   * null if that was too much and nothing changed.
   */
  updateRoute(
    id: number,
    changes: Partial<Omit<BusRoute, 'id'>>,
    otherStops?: StopChanges,
  ): number | null;
  /** Puts a line's path and stops back to how they were, and pays back what changing them cost. */
  undoRouteChange(
    id: number,
    shape: Pick<BusRoute, 'intersectionIds' | 'stopIds'>,
    cost: number,
  ): void;
  /** Pays back its buses, but not its stops. */
  deleteRoute(id: number): void;
  /** Things that cost nothing are always affordable, even in debt. */
  canAfford(cost: number): boolean;
  /** Keeps to the lowest and highest fares allowed. */
  setFare(fare: number): void;
  /** From now on, compares the city with how it is at this moment. */
  startComparison(): void;
  setActiveTool(tool: ToolName): void;
  selectCommuter(id: number | null): void;
  setPaused(isPaused: boolean): void;
  /** Starting to fast-forward also ends a pause. */
  setFastForwarding(isFastForwarding: boolean): void;
  /** Calls the listener after every change. Returns a function that stops it. */
  subscribe(listener: () => void): () => void;
}

export function createGame(
  city: City,
  commuters: readonly Commuter[],
  simulate: Simulate,
  startingDollars = STARTING_DOLLARS,
): Game {
  const listeners = new Set<() => void>();
  let nextRouteId = 1;
  let clock: GameClock = { days: 0, balance: startingDollars };
  /** Whether the current comparison is about the fare. If not, it is about a line. */
  let isComparingFares = false;
  const startingSimulation = simulate(city, commuters, [], FARE_DOLLARS.start);
  const startingParking = findParking(city, commuters, startingSimulation);
  let state: GameState = {
    city,
    commuters,
    routes: [],
    fare: FARE_DOLLARS.start,
    simulation: startingSimulation,
    parking: startingParking,
    emptySince: trackEmptyLots(startingParking, new Map(), 0),
    overnight: null,
    comparedTo: { routes: [], simulation: startingSimulation },
    activeTool: 'inspect',
    selectedCommuterId: null,
    isPaused: false,
    isFastForwarding: false,
  };

  function change(changes: Partial<GameState>): void {
    state = { ...state, ...changes };
    for (const listener of [...listeners]) listener();
  }

  function snapshot(): GameState['comparedTo'] {
    return { routes: state.routes, simulation: state.simulation };
  }

  function canAfford(cost: number): boolean {
    return cost <= 0 || cost <= clock.balance;
  }

  function pay(cost: number): void {
    clock = { ...clock, balance: clock.balance - cost };
  }

  /** Works out how everyone travels and where the drivers park, after any of these change. */
  function settle(changes: Partial<Pick<GameState, 'city' | 'commuters' | 'routes' | 'fare'>>) {
    const { city, commuters, routes, fare } = { ...state, ...changes };
    const simulation = simulate(city, commuters, routes, fare);
    const parking = findParking(city, commuters, simulation);
    const emptySince = trackEmptyLots(parking, state.emptySince, clock.days);
    return { ...changes, simulation, parking, emptySince };
  }

  /** Switching between lines and the fare starts a new comparison, so the two never mix. */
  function rerun(changes: Partial<Pick<GameState, 'routes' | 'fare'>>, isFareChange: boolean): void {
    const comparedTo = isFareChange === isComparingFares ? state.comparedTo : snapshot();
    isComparingFares = isFareChange;
    change({ ...settle(changes), comparedTo });
  }

  /** Builds on the parking lots that have stood empty the longest, if any have for long enough. */
  function growOvernight(): void {
    const lotIds = [...state.emptySince]
      .filter(
        ([lotId, since]) =>
          clock.days - since >= EMPTY_DAYS_BEFORE_BUILDING && mayBuildOn(state.city.lots[lotId]),
      )
      .sort(([, since], [, otherSince]) => since - otherSince)
      .slice(0, LOTS_BUILT_PER_NIGHT)
      .map(([lotId]) => lotId);
    if (lotIds.length === 0) {
      if (state.overnight) change({ overnight: null });
      return;
    }

    const { city, commuters, newCommuterIds } = buildOnParking(state.city, state.commuters, lotIds);
    const settled = settle({ city, commuters });
    const { trips } = settled.simulation;
    isComparingFares = false;
    change({
      ...settled,
      comparedTo: { routes: state.routes, simulation: settled.simulation },
      overnight: {
        builtLotIds: lotIds,
        newWorkers: newCommuterIds.length,
        newRiders: newCommuterIds.filter((id) => trips[id].mode === 'bus').length,
      },
    });
  }

  function changeRoutes(routes: readonly BusRoute[]): void {
    rerun({ routes }, false);
  }

  function withStops(routes: readonly BusRoute[], stops?: StopChanges): readonly BusRoute[] {
    if (!stops || stops.size === 0) return routes;
    return routes.map((route) => ({ ...route, stopIds: stops.get(route.id) ?? route.stopIds }));
  }

  function requireRoute(id: number): BusRoute {
    const route = state.routes.find((candidate) => candidate.id === id);
    if (!route) throw new Error(`No bus route ${id}`);
    return route;
  }

  function replaceRoute(changed: BusRoute, otherStops?: StopChanges): void {
    const routes = withStops(state.routes, otherStops);
    changeRoutes(routes.map((route) => (route.id === changed.id ? changed : route)));
  }

  return {
    get state() {
      return state;
    },
    get clock() {
      return clock;
    },
    tick(seconds) {
      if (state.isPaused) return;
      const speed = state.isFastForwarding ? FAST_FORWARD_SPEED : 1;
      const days = clock.days + (seconds * speed) / DAY_SECONDS;
      const { buses, city: funding } = dailyBudget(state.simulation, state.routes);
      const fares = fareDays(clock.days, days) * dailyFares(state.simulation);
      // Fares follow the traffic, but buses run and the city pays around the clock.
      const steady = (days - clock.days) * (funding - buses);
      const isNewDay = Math.floor(days) > Math.floor(clock.days);
      clock = { days, balance: clock.balance + fares + steady };
      if (isNewDay) growOvernight();
    },
    addRoute(route, otherStops) {
      const cost = costOfLine(route);
      if (!canAfford(cost)) return null;
      const id = nextRouteId++;
      pay(cost);
      changeRoutes([...withStops(state.routes, otherStops), { ...route, id }]);
      return id;
    },
    updateRoute(id, changes, otherStops) {
      const route = requireRoute(id);
      const changed = { ...route, ...changes, id };
      const cost = costOfChange(route, changed);
      if (!canAfford(cost)) return null;
      pay(cost);
      replaceRoute(changed, otherStops);
      return cost;
    },
    undoRouteChange(id, { intersectionIds, stopIds }, cost) {
      const route = requireRoute(id);
      pay(-cost);
      replaceRoute({ ...route, intersectionIds, stopIds });
    },
    deleteRoute(id) {
      const { stopIds, busCount } = requireRoute(id);
      pay(costOfChange({ stopIds, busCount }, { stopIds, busCount: 0 }));
      changeRoutes(state.routes.filter((route) => route.id !== id));
    },
    canAfford,
    setFare(fare) {
      const allowed = Math.min(FARE_DOLLARS.max, Math.max(FARE_DOLLARS.min, fare));
      if (allowed !== state.fare) rerun({ fare: allowed }, true);
    },
    startComparison() {
      isComparingFares = false;
      if (state.comparedTo.simulation !== state.simulation) change({ comparedTo: snapshot() });
    },
    setActiveTool(activeTool) {
      if (activeTool !== state.activeTool) change({ activeTool });
    },
    selectCommuter(selectedCommuterId) {
      if (selectedCommuterId !== state.selectedCommuterId) change({ selectedCommuterId });
    },
    setPaused(isPaused) {
      if (isPaused !== state.isPaused) change({ isPaused });
    },
    setFastForwarding(isFastForwarding) {
      change({ isFastForwarding, isPaused: isFastForwarding ? false : state.isPaused });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
