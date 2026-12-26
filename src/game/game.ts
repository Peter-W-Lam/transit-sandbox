import type { BusRoute, City, Commuter } from '../city/types';
import { fareDays } from '../simulation/dayCycle';
import { dailyFares } from '../simulation/summary';
import { DAY_SECONDS, FARE_DOLLARS, FAST_FORWARD_SPEED } from '../simulation/tuning';
import type { Simulate, SimulationResult } from '../simulation/types';

/** Stops for lines to have from now on, by route id. */
export type StopChanges = ReadonlyMap<number, number[]>;

export type ToolName = 'inspect' | 'bus';

export interface GameState {
  readonly city: City;
  readonly commuters: readonly Commuter[];
  readonly routes: readonly BusRoute[];
  /** Dollars each rider pays, on every line. */
  readonly fare: number;
  /** Always matches the current routes and fare. */
  readonly simulation: SimulationResult;
  /** The city before the player started on the line they last worked on, or on a new fare. */
  readonly comparedTo: SimulationResult;
  readonly activeTool: ToolName;
  readonly selectedCommuterId: number | null;
  readonly isPaused: boolean;
  readonly isFastForwarding: boolean;
}

export interface GameClock {
  /** Days since the game started at 6 am, including the part of today that has gone by. */
  readonly days: number;
  /** Dollars collected in fares. */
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
  /** Lets real time pass, which moves the clock and brings in fares unless the game is paused. */
  tick(seconds: number): void;
  /**
   * Adds a finished route and returns its id. `otherStops` replaces the stops of the routes it
   * lists, all in the same change.
   */
  addRoute(route: Omit<BusRoute, 'id'>, otherStops?: StopChanges): number;
  updateRoute(
    id: number,
    changes: Partial<Omit<BusRoute, 'id'>>,
    otherStops?: StopChanges,
  ): void;
  deleteRoute(id: number): void;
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

export function createGame(city: City, commuters: readonly Commuter[], simulate: Simulate): Game {
  const listeners = new Set<() => void>();
  let nextRouteId = 1;
  let clock: GameClock = { days: 0, balance: 0 };
  /** Whether the current comparison is about the fare. If not, it is about a line. */
  let isComparingFares = false;
  const startingSimulation = simulate(city, commuters, [], FARE_DOLLARS.start);
  let state: GameState = {
    city,
    commuters,
    routes: [],
    fare: FARE_DOLLARS.start,
    simulation: startingSimulation,
    comparedTo: startingSimulation,
    activeTool: 'inspect',
    selectedCommuterId: null,
    isPaused: false,
    isFastForwarding: false,
  };

  function change(changes: Partial<GameState>): void {
    state = { ...state, ...changes };
    for (const listener of [...listeners]) listener();
  }

  /** Switching between lines and the fare starts a new comparison, so the two never mix. */
  function rerun(changes: Partial<Pick<GameState, 'routes' | 'fare'>>, isFareChange: boolean): void {
    const { routes, fare } = { ...state, ...changes };
    const comparedTo = isFareChange === isComparingFares ? state.comparedTo : state.simulation;
    isComparingFares = isFareChange;
    change({ ...changes, comparedTo, simulation: simulate(city, commuters, routes, fare) });
  }

  function changeRoutes(routes: readonly BusRoute[]): void {
    rerun({ routes }, false);
  }

  function withStops(routes: readonly BusRoute[], stops?: StopChanges): readonly BusRoute[] {
    if (!stops || stops.size === 0) return routes;
    return routes.map((route) => ({ ...route, stopIds: stops.get(route.id) ?? route.stopIds }));
  }

  function requireRoute(id: number): void {
    if (!state.routes.some((route) => route.id === id)) throw new Error(`No bus route ${id}`);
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
      const fares = fareDays(clock.days, days) * dailyFares(state.simulation);
      clock = { days, balance: clock.balance + fares };
    },
    addRoute(route, otherStops) {
      const id = nextRouteId++;
      changeRoutes([...withStops(state.routes, otherStops), { ...route, id }]);
      return id;
    },
    updateRoute(id, changes, otherStops) {
      requireRoute(id);
      changeRoutes(
        withStops(state.routes, otherStops).map((route) => (route.id === id ? { ...route, ...changes, id } : route)),
      );
    },
    deleteRoute(id) {
      requireRoute(id);
      changeRoutes(state.routes.filter((route) => route.id !== id));
    },
    setFare(fare) {
      const allowed = Math.min(FARE_DOLLARS.max, Math.max(FARE_DOLLARS.min, fare));
      if (allowed !== state.fare) rerun({ fare: allowed }, true);
    },
    startComparison() {
      isComparingFares = false;
      if (state.comparedTo !== state.simulation) change({ comparedTo: state.simulation });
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
