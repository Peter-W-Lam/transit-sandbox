import type { City, Rect } from '../city/types';
import { visibleRect, type Camera, type Viewport } from './camera';
import { drawLots } from './drawLots';
import { drawRoads } from './drawRoads';
import { palette } from './palette';

/** How far a building's shadow can reach outside its own lot, in meters. */
const SHADOW_REACH = 20;

/** Pixels per meter in the overview image. Doubling it takes four times the memory. */
const OVERVIEW_SCALE = 4;

export type CityPainter = (
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  viewport: Viewport,
  pixelRatio: number,
) => void;

/**
 * Zoomed out, thousands of buildings and trees are on screen, too many to redraw every frame.
 * So the whole city is drawn once into an overview image and reused until the player zooms in
 * past its resolution. By then few enough buildings are visible to draw them directly.
 *
 * The overview is a snapshot: make a new painter when the city changes.
 */
export function createCityPainter(city: City): CityPainter {
  const { bounds } = city;
  const overview = drawOverview(city);

  return (ctx, camera, viewport, pixelRatio) => {
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.fillStyle = palette.countryside;
    ctx.fillRect(0, 0, viewport.width, viewport.height);

    // From here on, everything is drawn in world meters.
    ctx.translate(viewport.width / 2, viewport.height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    if (camera.zoom * pixelRatio <= OVERVIEW_SCALE) {
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(overview, bounds.x, bounds.y, bounds.width, bounds.height);
    } else {
      drawDirectly(ctx, city, visibleRect(camera, viewport), camera.zoom);
    }
  };
}

function drawOverview(city: City): ImageBitmap {
  const { bounds } = city;
  const canvas = new OffscreenCanvas(
    Math.ceil(bounds.width * OVERVIEW_SCALE),
    Math.ceil(bounds.height * OVERVIEW_SCALE),
  );
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not draw the city overview');
  ctx.scale(canvas.width / bounds.width, canvas.height / bounds.height);
  ctx.translate(-bounds.x, -bounds.y);
  drawDirectly(ctx, city, bounds, OVERVIEW_SCALE);
  return canvas.transferToImageBitmap();
}

function drawDirectly(ctx: DrawingContext, city: City, view: Rect, zoom: number): void {
  drawRoads(ctx, city);
  drawLots(
    ctx,
    city.lots.filter((lot) => overlaps(lot.rect, view, SHADOW_REACH)),
    zoom,
  );
}

/** The parts of a canvas context shared by the screen and off-screen images. */
export type DrawingContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function overlaps(a: Rect, b: Rect, margin: number): boolean {
  return (
    a.x < b.x + b.width + margin &&
    a.x + a.width > b.x - margin &&
    a.y < b.y + b.height + margin &&
    a.y + a.height > b.y - margin
  );
}
