import type { Point, Rect } from '../city/types';

/** Looks straight down at a world point. Zoom is screen pixels per meter. */
export interface Camera extends Point {
  zoom: number;
}

export interface Viewport {
  width: number;
  height: number;
}

const MAX_ZOOM = 14;
const FIT_MARGIN = 0.94;
/** How much of the screen can show empty land past one edge of the city. */
const MAX_EMPTY_SHARE = 0.25;

function fitZoom(bounds: Rect, viewport: Viewport): number {
  return FIT_MARGIN * Math.min(viewport.width / bounds.width, viewport.height / bounds.height);
}

/** A camera showing the whole city. */
export function fitCity(bounds: Rect, viewport: Viewport): Camera {
  return {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
    zoom: fitZoom(bounds, viewport),
  };
}

export function screenToWorld(camera: Camera, viewport: Viewport, screen: Point): Point {
  return {
    x: camera.x + (screen.x - viewport.width / 2) / camera.zoom,
    y: camera.y + (screen.y - viewport.height / 2) / camera.zoom,
  };
}

/** Sets the context up so that everything after this is drawn in world meters. */
export function applyCamera(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  viewport: Viewport,
  pixelRatio: number,
): void {
  const scale = camera.zoom * pixelRatio;
  ctx.setTransform(
    scale,
    0,
    0,
    scale,
    (viewport.width * pixelRatio) / 2 - camera.x * scale,
    (viewport.height * pixelRatio) / 2 - camera.y * scale,
  );
}

export function visibleRect(camera: Camera, viewport: Viewport): Rect {
  const width = viewport.width / camera.zoom;
  const height = viewport.height / camera.zoom;
  return { x: camera.x - width / 2, y: camera.y - height / 2, width, height };
}

export function pan(camera: Camera, screenDelta: Point): Camera {
  return {
    ...camera,
    x: camera.x - screenDelta.x / camera.zoom,
    y: camera.y - screenDelta.y / camera.zoom,
  };
}

/** Zooms while keeping the world point under `anchor` in place on screen. */
export function zoomAt(
  camera: Camera,
  bounds: Rect,
  viewport: Viewport,
  anchor: Point,
  factor: number,
): Camera {
  const zoom = clampZoom(camera.zoom * factor, bounds, viewport);
  const target = screenToWorld(camera, viewport, anchor);
  return {
    x: target.x - (anchor.x - viewport.width / 2) / zoom,
    y: target.y - (anchor.y - viewport.height / 2) / zoom,
    zoom,
  };
}

/** Limits panning so the city always fills most of the screen and can't be lost off the edge. */
export function keepInBounds(camera: Camera, bounds: Rect, viewport: Viewport): Camera {
  const zoom = clampZoom(camera.zoom, bounds, viewport);
  return {
    x: clampAxis(camera.x, bounds.x, bounds.width, viewport.width / zoom),
    y: clampAxis(camera.y, bounds.y, bounds.height, viewport.height / zoom),
    zoom,
  };
}

function clampAxis(center: number, start: number, size: number, viewSize: number): number {
  const inset = viewSize * (0.5 - MAX_EMPTY_SHARE);
  // On a screen much wider than the city there is no room to pan, so center it.
  if (inset * 2 >= size) return start + size / 2;
  return clamp(center, start + inset, start + size - inset);
}

function clampZoom(zoom: number, bounds: Rect, viewport: Viewport): number {
  return clamp(zoom, fitZoom(bounds, viewport), MAX_ZOOM);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
