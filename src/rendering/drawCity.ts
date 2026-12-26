import type { City, Lot, Rect } from '../city/types';
import type { Parking } from '../simulation/parking';
import { applyCamera, visibleRect, type Camera, type Viewport } from './camera';
import type { DrawingContext } from './drawingContext';
import { drawLots } from './drawLots';
import { drawRoads } from './drawRoads';
import { palette } from './palette';

/** How far a building's shadow can reach outside its own lot, in meters. */
const SHADOW_REACH = 20;

/** Pixels per meter in the overview image. Doubling it takes four times the memory. */
const OVERVIEW_SCALE = 4;

export interface CityPainter {
  paint(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    viewport: Viewport,
    pixelRatio: number,
  ): void;
  /**
   * Shows the city as it is now: what stands on each lot, and how many cars are parked there.
   * Returns whether anything looks different. Streets never change.
   */
  update(city: City, parking: Parking): boolean;
}

/**
 * Zoomed out, thousands of buildings and trees are on screen, too many to redraw every frame.
 * So the whole city is drawn once into an overview image and reused until the player zooms in
 * past its resolution. By then few enough buildings are visible to draw them directly.
 *
 * When lots change, only their part of the overview is drawn again.
 */
export function createCityPainter(city: City, parking: Parking): CityPainter {
  const { bounds } = city;
  let shown = { city, parking };

  const overview = new OffscreenCanvas(
    Math.ceil(bounds.width * OVERVIEW_SCALE),
    Math.ceil(bounds.height * OVERVIEW_SCALE),
  );
  const overviewCtx = overview.getContext('2d');
  if (!overviewCtx) throw new Error('Could not draw the city overview');
  const scale = { x: overview.width / bounds.width, y: overview.height / bounds.height };
  drawOverview([bounds]);

  /** Draws these parts of the city again, in meters, and leaves the rest of the image alone. */
  function drawOverview(areas: Rect[]): void {
    const ctx = overviewCtx!;
    ctx.save();
    // Whole pixels, so the edge of an area never blends the new drawing with the old.
    ctx.beginPath();
    for (const area of areas) {
      const left = Math.floor((area.x - bounds.x) * scale.x);
      const top = Math.floor((area.y - bounds.y) * scale.y);
      const right = Math.ceil((area.x + area.width - bounds.x) * scale.x);
      const bottom = Math.ceil((area.y + area.height - bounds.y) * scale.y);
      ctx.rect(left, top, right - left, bottom - top);
    }
    ctx.clip();
    ctx.clearRect(0, 0, overview.width, overview.height);
    ctx.scale(scale.x, scale.y);
    ctx.translate(-bounds.x, -bounds.y);
    drawDirectly(ctx, shown, areas, OVERVIEW_SCALE);
    ctx.restore();
  }

  return {
    paint(ctx, camera, viewport, pixelRatio) {
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.fillStyle = palette.countryside;
      ctx.fillRect(0, 0, viewport.width, viewport.height);

      applyCamera(ctx, camera, viewport, pixelRatio);
      if (camera.zoom * pixelRatio <= OVERVIEW_SCALE) {
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(overview, bounds.x, bounds.y, bounds.width, bounds.height);
      } else {
        drawDirectly(ctx, shown, [visibleRect(camera, viewport)], camera.zoom);
      }
    },
    update(city, parking) {
      const before = shown;
      const changed = city.lots.filter(
        (lot) =>
          lot !== before.city.lots[lot.id] ||
          parking.get(lot.id)?.cars !== before.parking.get(lot.id)?.cars,
      );
      shown = { city, parking };
      if (changed.length === 0) return false;
      // A new building's shadow falls outside its lot.
      drawOverview(changed.map(({ rect }) => grow(rect, SHADOW_REACH)));
      return true;
    },
  };
}

/** Draws everything in these areas, and whatever casts a shadow into them. */
function drawDirectly(
  ctx: DrawingContext,
  { city, parking }: { city: City; parking: Parking },
  areas: Rect[],
  zoom: number,
): void {
  const reach = areas.map((area) => grow(area, SHADOW_REACH));
  drawRoads(ctx, city);
  drawLots(
    ctx,
    city.lots.filter((lot) => reach.some((area) => overlaps(lot.rect, area))),
    zoom,
    (lot: Lot) => {
      const parked = parking.get(lot.id);
      return parked && parked.spaces > 0 ? Math.min(1, parked.cars / parked.spaces) : 1;
    },
  );
}

function grow(rect: Rect, margin: number): Rect {
  return {
    x: rect.x - margin,
    y: rect.y - margin,
    width: rect.width + margin * 2,
    height: rect.height + margin * 2,
  };
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}
