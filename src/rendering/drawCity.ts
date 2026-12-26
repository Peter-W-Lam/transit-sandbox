import type { City, Lot, Rect } from '../city/types';
import type { Parking } from '../simulation/parking';
import type { Camera, Viewport } from './camera';
import { drawLots } from './drawLots';
import { drawRoads } from './drawRoads';
import { palette } from './palette';
import { fullDetailOpacity, type Detail } from './pixelArt/detail';
import {
  createImage,
  PIXELS_PER_METER,
  toImageData,
  toPixelRect,
  type PixelRect,
} from './pixelArt/pixels';

/** How far roofs and shadows reach outside their block, in meters. Never past the curb. */
export const BLOCK_REACH = 3;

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
 * The whole city is painted once as pixel art, in both levels of detail, and then only scaled to
 * fit the camera. When lots change, only their blocks are painted again.
 */
export function createCityPainter(city: City, parking: Parking): CityPainter {
  const { bounds } = city;
  let shown = { city, parking };
  const area = toPixelRect(bounds);
  const simple = createSheet(area);
  const full = createSheet(area);
  const drawCrisply = createCrispPainter();
  paintArea(area);

  function paintArea(part: PixelRect): void {
    paintSheet(simple, area, part, shown, 'simple');
    paintSheet(full, area, part, shown, 'full');
  }

  return {
    paint(ctx, camera, viewport, pixelRatio) {
      ctx.resetTransform();
      ctx.globalAlpha = 1;
      ctx.fillStyle = palette.countryside;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

      const scale = (camera.zoom * pixelRatio) / PIXELS_PER_METER;
      const corner = {
        x: (viewport.width * pixelRatio) / 2 + (bounds.x - camera.x) * camera.zoom * pixelRatio,
        y: (viewport.height * pixelRatio) / 2 + (bounds.y - camera.y) * camera.zoom * pixelRatio,
      };
      const opacity = fullDetailOpacity(camera.zoom);
      if (opacity < 1) drawCrisply(ctx, simple, corner, scale);
      ctx.globalAlpha = opacity;
      if (opacity > 0) drawCrisply(ctx, full, corner, scale);
      ctx.globalAlpha = 1;
    },
    update(city, parking) {
      const before = shown;
      const changed = city.lots.filter(
        (lot) =>
          lot !== before.city.lots[lot.id] ||
          parking.get(lot.id)?.cars !== before.parking.get(lot.id)?.cars,
      );
      shown = { city, parking };
      for (const blockId of new Set(changed.map(({ blockId }) => blockId))) {
        paintArea(toPixelRect(grow(city.blocks[blockId].rect, BLOCK_REACH)));
      }
      return changed.length > 0;
    },
  };
}

function createSheet({ left, top, right, bottom }: PixelRect): OffscreenCanvas {
  return new OffscreenCanvas(right - left, bottom - top);
}

/** Paints one part of the city, and leaves the rest of the sheet alone. */
function paintSheet(
  sheet: OffscreenCanvas,
  area: PixelRect,
  part: PixelRect,
  { city, parking }: { city: City; parking: Parking },
  detail: Detail,
): void {
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Could not paint the city');
  const image = createImage(part);
  drawRoads(image, city, detail);
  drawLots(
    image,
    city.lots.filter(({ rect }) => overlaps(toPixelRect(rect), part)),
    detail,
    (lot: Lot) => {
      const parked = parking.get(lot.id);
      return parked && parked.spaces > 0 ? Math.min(1, parked.cars / parked.spaces) : 1;
    },
  );
  ctx.putImageData(toImageData(image), part.left - area.left, part.top - area.top);
}

/**
 * Draws pixel art at any zoom without uneven or blurry pixels. The visible part is first enlarged
 * by a whole number, which keeps every pixel square, and then shrunk slightly to fit.
 */
function createCrispPainter() {
  let enlarged: OffscreenCanvas | null = null;

  return (
    ctx: CanvasRenderingContext2D,
    sheet: OffscreenCanvas,
    corner: { x: number; y: number },
    scale: number,
  ): void => {
    ctx.imageSmoothingEnabled = true;
    if (scale <= 1) {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sheet, corner.x, corner.y, sheet.width * scale, sheet.height * scale);
      return;
    }

    const left = Math.max(0, Math.floor(-corner.x / scale));
    const top = Math.max(0, Math.floor(-corner.y / scale));
    const right = Math.min(sheet.width, Math.ceil((ctx.canvas.width - corner.x) / scale));
    const bottom = Math.min(sheet.height, Math.ceil((ctx.canvas.height - corner.y) / scale));
    const width = right - left;
    const height = bottom - top;
    if (width <= 0 || height <= 0) return;

    const enlargement = Math.ceil(scale);
    const enlargedWidth = width * enlargement;
    const enlargedHeight = height * enlargement;
    if (!enlarged || enlarged.width < enlargedWidth || enlarged.height < enlargedHeight) {
      enlarged = new OffscreenCanvas(
        Math.max(enlarged?.width ?? 0, enlargedWidth),
        Math.max(enlarged?.height ?? 0, enlargedHeight),
      );
    }
    const enlargedCtx = enlarged.getContext('2d')!;
    enlargedCtx.imageSmoothingEnabled = false;
    enlargedCtx.drawImage(
      sheet,
      left,
      top,
      width,
      height,
      0,
      0,
      enlargedWidth,
      enlargedHeight,
    );
    ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(
      enlarged,
      0,
      0,
      enlargedWidth,
      enlargedHeight,
      corner.x + left * scale,
      corner.y + top * scale,
      width * scale,
      height * scale,
    );
  };
}

function grow(rect: Rect, margin: number): Rect {
  return {
    x: rect.x - margin,
    y: rect.y - margin,
    width: rect.width + margin * 2,
    height: rect.height + margin * 2,
  };
}

function overlaps(a: PixelRect, b: PixelRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
