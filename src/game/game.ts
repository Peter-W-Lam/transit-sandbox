import type { BusRoute, City, Commuter } from '../city/types';
import type { Simulate, SimulationResult } from '../simulation/types';

export type ToolName = 'inspect' | 'bus';

export interface GameState {
  readonly city: City;
  readonly commuters: readonly Commuter[];
  readonly routes: readonly BusRoute[];
  /** Always matches the current routes. */
  readonly simulation: SimulationResult;
  readonly activeTool: ToolName;
  readonly selectedCommuterId: number | null;
}

/**
 * Holds everything that changes during play. Read from `state`, and change it only through
 * these functions, which rerun the simulation when needed and then tell subscribers.
 */
export interface Game {
  /** Replaced on every change, never edited in place. Read it fresh each time. */
  readonly state: GameState;
  /** Adds a finished route and returns its id. */
  addRoute(route: Omit<BusRoute, 'id'>): number;
  updateRoute(id: number, changes: Partial<Omit<BusRoute, 'id'>>): void;
  deleteRoute(id: number): void;
  setActiveTool(tool: ToolName): void;
  selectCommuter(id: number | null): void;
  /** Calls the listener after every change. Returns a function that stops it. */
  subscribe(listener: () => void): () => void;
}

export function createGame(city: City, commuters: readonly Commuter[], simulate: Simulate): Game {
  const listeners = new Set<() => void>();
  let nextRouteId = 1;
  let state: GameState = {
    city,
    commuters,
    routes: [],
    simulation: simulate(city, commuters, []),
    activeTool: 'inspect',
    selectedCommuterId: null,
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
    setActiveTool(activeTool) {
      if (activeTool !== state.activeTool) change({ activeTool });
    },
    selectCommuter(selectedCommuterId) {
      if (selectedCommuterId !== state.selectedCommuterId) change({ selectedCommuterId });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
