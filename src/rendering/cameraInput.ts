import type { Point } from '../city/types';

interface CameraActions {
  pan(screenDelta: Point): void;
  zoomAt(anchor: Point, factor: number): void;
}

const PINCH_ZOOM_SPEED = 0.01;
const SCROLL_ZOOM_SPEED = 0.004;
/** Caps a single event's zoom, since one mouse wheel notch is far bigger than a pinch step. */
const MAX_ZOOM_STEP = 0.25;
const PIXELS_PER_LINE = 16;

/**
 * Two-finger scroll or drag to pan. Pinch, or scroll while holding Cmd or Ctrl, to zoom
 * toward the cursor.
 */
export function attachCameraInput(canvas: HTMLCanvasElement, actions: CameraActions): void {
  attachDrag(canvas, actions);
  attachWheel(canvas, actions);
  attachSafariPinch(canvas, actions);
}

function attachDrag(canvas: HTMLCanvasElement, actions: CameraActions): void {
  let drag: { pointerId: number; last: Point } | null = null;

  canvas.addEventListener('pointerdown', (event) => {
    if (drag || event.button !== 0) return;
    drag = { pointerId: event.pointerId, last: { x: event.clientX, y: event.clientY } };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('dragging');
  });

  canvas.addEventListener('pointermove', (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    actions.pan({ x: event.clientX - drag.last.x, y: event.clientY - drag.last.y });
    drag.last = { x: event.clientX, y: event.clientY };
  });

  // Fires after release and after cancellation, so a drag can't get stuck on.
  canvas.addEventListener('lostpointercapture', (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    drag = null;
    canvas.classList.remove('dragging');
  });
}

function attachWheel(canvas: HTMLCanvasElement, actions: CameraActions): void {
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

function attachSafariPinch(canvas: HTMLCanvasElement, actions: CameraActions): void {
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
