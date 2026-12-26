import type { BusRoute, City, Commuter } from '../city/types';
import { fareDays } from '../simulation/dayCycle';
import { countRiders, dailyFares } from '../simulation/summary';
import { DAY_SECONDS, FAST_FORWARD_SPEED } from '../simulation/tuning';
import type { Simulate, SimulationResult } from '../simulation/types';

export type ToolName = 'inspect' | 'bus';

export interface GameState {
  readonly city: City;
  readonly commuters: readonly Commuter[];
  readonly routes: readonly BusRoute[];
  /** Always matches the current routes. */
  readonly simulation: SimulationResult;
  /** The city before the player started on the line they last worked on. */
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
  /** Adds a finished route and returns its id. */
  addRoute(route: Omit<BusRoute, 'id'>): number;
  updateRoute(id: number, changes: Partial<Omit<BusRoute, 'id'>>): void;
  deleteRoute(id: number): void;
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
  const startingSimulation = simulate(city, commuters, []);
  let state: GameState = {
    city,
    commuters,
    routes: [],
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

  function changeRoutes(routes: readonly BusRoute[]): void {
    change({ routes, simulation: simulate(city, commuters, routes) });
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
      const fares = fareDays(clock.days, days) * dailyFares(countRiders(state.simulation));
      clock = { days, balance: clock.balance + fares };
    },
    addRoute(route) {
      const id = nextRouteId++;
      changeRoutes([...state.routes, { ...route, id }]);
      return id;
    },
    updateRoute(id, changes) {
      requireRoute(id);
      changeRoutes(
        state.routes.map((route) => (route.id === id ? { ...route, ...changes, id } : route)),
      );
    },
    deleteRoute(id) {
      requireRoute(id);
      changeRoutes(state.routes.filter((route) => route.id !== id));
    },
    startComparison() {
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
