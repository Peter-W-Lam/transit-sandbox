import type { City, Rect } from '../city/types';
import { visibleRect, type Camera, type Viewport } from './camera';
import { drawLots } from './drawLots';
import { drawRoads } from './drawRoads';
import { palette } from './palette';

/** How far a building's shadow can reach outside its own lot, in meters. */
const SHADOW_REACH = 20;

export function drawCity(
  ctx: CanvasRenderingContext2D,
  city: City,
  camera: Camera,
  viewport: Viewport,
  pixelRatio: number,
): void {
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  ctx.fillStyle = palette.countryside;
  ctx.fillRect(0, 0, viewport.width, viewport.height);

  // From here on, everything is drawn in world meters.
  ctx.translate(viewport.width / 2, viewport.height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  const view = visibleRect(camera, viewport);
  const visibleLots = city.lots.filter((lot) => overlaps(lot.rect, view, SHADOW_REACH));
  drawRoads(ctx, city, camera.zoom);
  drawLots(ctx, visibleLots, camera.zoom);
}

function overlaps(a: Rect, b: Rect, margin: number): boolean {
  return (
    a.x < b.x + b.width + margin &&
    a.x + a.width > b.x - margin &&
    a.y < b.y + b.height + margin &&
    a.y + a.height > b.y - margin
  );
}
