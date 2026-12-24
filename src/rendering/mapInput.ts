import type { Point } from '../city/types';

/** All positions are in screen pixels. */
interface MapActions {
  pan(screenDelta: Point): void;
  zoomAt(anchor: Point, factor: number): void;
  click(position: Point): void;
  /** Null when the pointer leaves the map or starts dragging it. */
  hover(position: Point | null): void;
}

/** How many pixels a press can wander and still count as a click. */
const DRAG_THRESHOLD = 4;

const PINCH_ZOOM_SPEED = 0.01;
const SCROLL_ZOOM_SPEED = 0.004;
/** Caps a single event's zoom, since one mouse wheel notch is far bigger than a pinch step. */
const MAX_ZOOM_STEP = 0.25;
const PIXELS_PER_LINE = 16;

/**
 * Two-finger scroll or drag to pan. Pinch, or scroll while holding Cmd or Ctrl, to zoom
 * toward the cursor. A press without a drag is a click.
 */
export function attachMapInput(canvas: HTMLCanvasElement, actions: MapActions): void {
  attachPointer(canvas, actions);
  attachWheel(canvas, actions);
  attachSafariPinch(canvas, actions);
}

/** Tells clicks from drags: a press that barely moves is a click, and anything else pans. */
function attachPointer(canvas: HTMLCanvasElement, actions: MapActions): void {
  let press: { pointerId: number; last: Point; isDrag: boolean } | null = null;

  canvas.addEventListener('pointerdown', (event) => {
    if (press || event.button !== 0) return;
    press = { pointerId: event.pointerId, last: positionOf(event), isDrag: false };
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', (event) => {
    const position = positionOf(event);
    if (!press) {
      actions.hover(position);
      return;
    }
    if (press.pointerId !== event.pointerId) return;

    const delta = { x: position.x - press.last.x, y: position.y - press.last.y };
    if (!press.isDrag) {
      if (Math.hypot(delta.x, delta.y) < DRAG_THRESHOLD) return;
      press.isDrag = true;
      canvas.classList.add('dragging');
      actions.hover(null);
    }
    actions.pan(delta);
    press.last = position;
  });

  canvas.addEventListener('pointerup', (event) => {
    if (press?.pointerId !== event.pointerId || press.isDrag) return;
    actions.click(positionOf(event));
  });

  // Fires after release and after cancellation, so a drag can't get stuck on.
  canvas.addEventListener('lostpointercapture', (event) => {
    if (press?.pointerId !== event.pointerId) return;
    press = null;
    canvas.classList.remove('dragging');
  });

  canvas.addEventListener('pointerleave', () => actions.hover(null));
}

function positionOf(event: MouseEvent): Point {
  return { x: event.clientX, y: event.clientY };
}

function attachWheel(canvas: HTMLCanvasElement, actions: MapActions): void {
  canvas.addEventListener(
    'wheel',
    (event) => {
      // Also stops the browser from zooming the page or swiping back through history.
      event.preventDefault();
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? PIXELS_PER_LINE : 1;
      const delta = { x: event.deltaX * unit, y: event.deltaY * unit };

      // Browsers report a trackpad pinch as scrolling with Ctrl held.
      if (event.ctrlKey || event.metaKey) {
        const speed = event.ctrlKey ? PINCH_ZOOM_SPEED : SCROLL_ZOOM_SPEED;
        const step = Math.max(-MAX_ZOOM_STEP, Math.min(MAX_ZOOM_STEP, -delta.y * speed));
        actions.zoomAt({ x: event.clientX, y: event.clientY }, Math.exp(step));
      } else {
        actions.pan({ x: -delta.x, y: -delta.y });
      }
    },
    { passive: false },
  );
}

/** Safari's own pinch event, which TypeScript has no built-in type for. */
interface SafariGestureEvent extends UIEvent {
  /** Total scale since the pinch began. */
  scale: number;
  clientX: number;
  clientY: number;
}

function attachSafariPinch(canvas: HTMLCanvasElement, actions: MapActions): void {
  let lastScale = 1;

  canvas.addEventListener('gesturestart', (event) => {
    event.preventDefault();
    lastScale = 1;
  });

  canvas.addEventListener('gesturechange', (event) => {
    event.preventDefault();
    const { scale, clientX, clientY } = event as SafariGestureEvent;
    actions.zoomAt({ x: clientX, y: clientY }, scale / lastScale);
    lastScale = scale;
  });
}
