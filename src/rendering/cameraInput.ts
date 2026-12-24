import type { Point } from '../city/types';

interface CameraActions {
  pan(screenDelta: Point): void;
  zoomAt(anchor: Point, factor: number): void;
}

const SCROLL_ZOOM_SPEED = 0.0015;
/** Trackpad pinches arrive as ctrl+wheel events with much smaller deltas. */
const PINCH_ZOOM_SPEED = 0.01;
const PIXELS_PER_LINE = 16;
/** Stops one fast flick from jumping through the whole zoom range. */
const MAX_WHEEL_DELTA = 120;

/** Drag to pan, scroll or pinch to zoom toward the cursor. */
export function attachCameraInput(canvas: HTMLCanvasElement, actions: CameraActions): void {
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

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const pixels =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? event.deltaY * PIXELS_PER_LINE
          : event.deltaY;
      const delta = Math.max(-MAX_WHEEL_DELTA, Math.min(MAX_WHEEL_DELTA, pixels));
      const speed = event.ctrlKey ? PINCH_ZOOM_SPEED : SCROLL_ZOOM_SPEED;
      actions.zoomAt({ x: event.clientX, y: event.clientY }, Math.exp(-delta * speed));
    },
    { passive: false },
  );
}
