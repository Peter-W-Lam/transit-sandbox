import type { City, Rect } from '../city/types';
import { usesLine } from '../simulation/summary';
import { MAX_WALK_METERS } from '../simulation/tuning';
import type { SimulationResult } from '../simulation/types';
import type { OverlayLayer } from './overlay';
import { findSwitches } from './traffic/homeSwitches';

/** Seconds. Homes light up one after another, starting with the ones closest to a stop. */
const FLASH = { spread: 0.9, rise: 0.25, hold: 3, fade: 1 };
const HOME_OPACITY = 0.82;
/** Screen pixels. How much bigger a home is when it first lights up. */
const POP_SIZE = 7;
/** For people who went back to driving. No bus line is gray. */
const DRIVER_COLOR = '#6b7078';

interface Flash {
  color: string;
  startTime: number;
}

/**
 * Lights up homes in the color of the bus line they switched to, or gray if they went back to
 * driving. While a line is being edited, everyone who rides it stays lit.
 */
export function createHomeLayer(city: City, editedRouteId: () => number | null): OverlayLayer {
  let shownSimulation: SimulationResult | null = null;
  /** By commuter id. */
  const flashes = new Map<number, Flash>();

  return (ctx, { city: { lots }, commuters, routes, simulation }, { time, zoom }) => {
    const colorOf = (routeId: number) => routes.find(({ id }) => id === routeId)?.color;
    const homeOf = (commuterId: number) => lots[commuters[commuterId].homeLotId].rect;

    if (simulation !== shownSimulation) {
      const switches = shownSimulation ? findSwitches(shownSimulation, simulation) : [];
      shownSimulation = simulation;
      for (const { commuterId, routeId, stopId } of switches) {
        const color = (routeId !== null && colorOf(routeId)) || DRIVER_COLOR;
        const nearness = distanceTo(homeOf(commuterId), city.intersections[stopId]);
        const delay = Math.min(1, nearness / MAX_WALK_METERS) * FLASH.spread;
        flashes.set(commuterId, { color, startTime: time + delay * 1000 });
      }
    }

    const editedId = editedRouteId();
    const editedColor = editedId === null ? undefined : colorOf(editedId);
    if (editedColor) {
      simulation.trips.forEach(({ ride }, commuterId) => {
        // A home that is still flashing is drawn below, and stays lit once that is over.
        if (!ride || editedId === null || !usesLine(ride, editedId)) return;
        if (flashes.has(commuterId)) return;
        drawHome(ctx, homeOf(commuterId), editedColor, 1, 0, zoom);
      });
    }

    for (const [commuterId, { color, startTime }] of flashes) {
      const age = (time - startTime) / 1000;
      const isStaying = editedColor !== undefined && editedColor === color;
      const fading = Math.max(0, age - FLASH.rise - FLASH.hold) / FLASH.fade;
      if (fading >= 1) {
        flashes.delete(commuterId);
        if (!isStaying) continue;
      }
      const risen = Math.min(1, Math.max(0, age / FLASH.rise));
      if (risen === 0) continue;
      const opacity = risen * (isStaying ? 1 : 1 - fading);
      drawHome(ctx, homeOf(commuterId), color, opacity, (1 - risen) * POP_SIZE, zoom);
    }
  };
}

function drawHome(
  ctx: CanvasRenderingContext2D,
  { x, y, width, height }: Rect,
  color: string,
  opacity: number,
  growPixels: number,
  zoom: number,
): void {
  const grow = growPixels / zoom;
  ctx.globalAlpha = opacity * HOME_OPACITY;
  ctx.fillStyle = color;
  ctx.fillRect(x - grow, y - grow, width + 2 * grow, height + 2 * grow);
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5 / zoom;
  ctx.strokeRect(x - grow, y - grow, width + 2 * grow, height + 2 * grow);
}

/** Along the streets, as people walk. */
function distanceTo({ x, y, width, height }: Rect, point: { x: number; y: number }): number {
  return Math.abs(x + width / 2 - point.x) + Math.abs(y + height / 2 - point.y);
}
