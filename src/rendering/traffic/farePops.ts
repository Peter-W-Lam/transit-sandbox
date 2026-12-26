import type { City, Point, Rect } from '../../city/types';
import type { SimulationResult } from '../../simulation/types';

// Decoration, like the buses: the game keeps the real balance. Each stop builds up the fares of
// the people who get on there, near home in the morning and near work in the evening. The next bus
// to arrive collects them. Over time that adds up to the same money.

const LIFE_SECONDS = 1.6;
/** Screen pixels. */
const RISE = 26;
const START_HEIGHT = 12;
const FONT = '700 14px system-ui, sans-serif';
const COLOR = '#0f6b36';

interface Pop extends Point {
  dollars: number;
  age: number;
}

export interface FarePops {
  /** Call when the simulation changes. */
  update(simulation: SimulationResult): void;
  /**
   * `fareDays` is how much of a day's fares came in during this step, and `homeShare` is how much
   * of that is from people heading home.
   */
  step(seconds: number, fareDays: number, homeShare: number): void;
  /** Collects what is waiting at a stop. Shows nothing for less than a dollar. */
  collect(routeId: number, stopId: number): void;
  visitPops(visit: (pop: Readonly<Pop>) => void): void;
}

export function createFarePops(city: City): FarePops {
  /** How many people get on at each stop, on the way to work and on the way home. */
  let ridersAt = new Map<string, { toWork: number; toHome: number }>();
  let waiting = new Map<string, number>();
  let fare = 0;
  let pops: Pop[] = [];

  function ridersFrom(routeId: number, stopId: number): { toWork: number; toHome: number } {
    const key = stopKey(routeId, stopId);
    const riders = ridersAt.get(key) ?? { toWork: 0, toHome: 0 };
    ridersAt.set(key, riders);
    return riders;
  }

  return {
    update({ trips, fare: newFare }) {
      fare = newFare;
      ridersAt = new Map();
      for (const { ride } of trips) {
        if (!ride) continue;
        // Riders pay when they first get on. Changing buses is free.
        const first = ride[0];
        const last = ride[ride.length - 1];
        ridersFrom(first.routeId, first.fromStopId).toWork++;
        ridersFrom(last.routeId, last.toStopId).toHome++;
      }
      waiting = new Map([...waiting].filter(([key]) => ridersAt.has(key)));
    },
    step(seconds, fareDays, homeShare) {
      for (const [key, { toWork, toHome }] of ridersAt) {
        const riders = toWork * (1 - homeShare) + toHome * homeShare;
        waiting.set(key, (waiting.get(key) ?? 0) + riders * fare * fareDays);
      }
      for (const pop of pops) pop.age += seconds;
      pops = pops.filter(({ age }) => age < LIFE_SECONDS);
    },
    collect(routeId, stopId) {
      const key = stopKey(routeId, stopId);
      const fares = waiting.get(key) ?? 0;
      const dollars = Math.floor(fares);
      if (dollars < 1) return;
      waiting.set(key, fares - dollars);
      const { x, y } = city.intersections[stopId];
      pops.push({ x, y, dollars, age: 0 });
    },
    visitPops(visit) {
      pops.forEach(visit);
    },
  };
}

function stopKey(routeId: number, stopId: number): string {
  return `${routeId}:${stopId}`;
}

/** Amounts that float up from stops and fade away, at the same size however far the zoom. */
export function drawFarePops(
  ctx: CanvasRenderingContext2D,
  farePops: FarePops,
  view: Rect,
  zoom: number,
): void {
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = COLOR;
  farePops.visitPops(({ x, y, dollars, age }) => {
    if (x < view.x || x > view.x + view.width || y < view.y || y > view.y + view.height) return;
    const progress = age / LIFE_SECONDS;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 / zoom, 1 / zoom);
    // Stays solid for the first half so that it can be read.
    ctx.globalAlpha = Math.min(1, (1 - progress) * 2);
    const height = -START_HEIGHT - RISE * (1 - (1 - progress) ** 2);
    ctx.strokeText(`+$${dollars}`, 0, height);
    ctx.fillText(`+$${dollars}`, 0, height);
    ctx.restore();
  });
}
