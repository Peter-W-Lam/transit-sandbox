import type { City, Point } from '../city/types';
import type { GameState } from '../game/game';
import { placeLines, traceLine, type StreetPosition } from '../tools/bus/lineLayout';
import { createRoadNetwork } from '../tools/bus/roadNetwork';
import type { OverlayLayer } from './overlay';

/** Thin enough to leave the traffic colors visible on both sides of the street. */
const LINE_WIDTH = { meters: 2.4, minPixels: 4 };
const OUTLINE_PIXELS = 1;
const OUTLINE_COLOR = '#ffffff';

export function lineWidthAt(zoom: number): number {
  return Math.max(LINE_WIDTH.meters, LINE_WIDTH.minPixels / zoom);
}

/** Distance between the centers of lines that share a street. */
export function lineSpacingAt(zoom: number): number {
  return lineWidthAt(zoom) + (2 * OUTLINE_PIXELS) / zoom;
}

/** Draws finished bus routes, their stops, and where riders can change between them. */
export function createRouteLayer(city: City): OverlayLayer {
  const network = createRoadNetwork(city);
  let placedRoutes: GameState['routes'] | null = null;
  let positions = new Map<number, StreetPosition[]>();

  return (ctx, { routes }, { zoom }) => {
    if (routes !== placedRoutes) {
      placedRoutes = routes;
      positions = placeLines(network, routes);
    }
    const traced = routes.map((route) => ({
      route,
      ...traceLine(city, route.intersectionIds, positions.get(route.id)!, lineSpacingAt(zoom)),
    }));
    for (const { route, points } of traced) drawLine(ctx, points, route.color, zoom);
    // Stops go on top of every line, so a neighboring line can't cover them.
    for (const { route, intersectionPoints } of traced) {
      const stops = intersectionPoints.filter((_, index) =>
        route.stopIds.includes(route.intersectionIds[index]),
      );
      drawStops(ctx, stops, route.color, zoom);
    }
    drawTransfers(ctx, city, routes, zoom);
  };
}

const TRANSFER_COLOR = '#1c1f26';

/** A bigger, dark ring wherever two or more lines stop at the same intersection. */
function drawTransfers(
  ctx: CanvasRenderingContext2D,
  city: City,
  routes: GameState['routes'],
  zoom: number,
): void {
  const lineCounts = new Map<number, number>();
  for (const id of routes.flatMap(({ stopIds }) => stopIds)) {
    lineCounts.set(id, (lineCounts.get(id) ?? 0) + 1);
  }
  const width = lineWidthAt(zoom);
  ctx.beginPath();
  for (const [id, lineCount] of lineCounts) {
    if (lineCount < 2) continue;
    const { x, y } = city.intersections[id];
    // Lines that share a street run side by side, so the ring grows to reach all of them.
    const radius = width * 1.1 + ((lineCount - 1) * lineSpacingAt(zoom)) / 2;
    ctx.moveTo(x + radius, y);
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = width * 0.6;
  ctx.strokeStyle = TRANSFER_COLOR;
  ctx.stroke();
}

export function drawLine(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  color: string,
  zoom: number,
): void {
  if (points.length < 2) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const { x, y } of points) ctx.lineTo(x, y);
  ctx.lineWidth = lineWidthAt(zoom) + (2 * OUTLINE_PIXELS) / zoom;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();
  ctx.lineWidth = lineWidthAt(zoom);
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function drawStops(
  ctx: CanvasRenderingContext2D,
  stops: Point[],
  color: string,
  zoom: number,
): void {
  const width = lineWidthAt(zoom);
  ctx.beginPath();
  for (const { x, y } of stops) {
    ctx.moveTo(x + width * 0.8, y);
    ctx.arc(x, y, width * 0.8, 0, Math.PI * 2);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = width * 0.45;
  ctx.strokeStyle = color;
  ctx.stroke();
}
