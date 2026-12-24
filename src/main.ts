import { generateCity } from './city/generateCity';
import { fitCity, keepInBounds, pan, zoomAt, type Camera, type Viewport } from './rendering/camera';
import { attachCameraInput } from './rendering/cameraInput';
import { createCityPainter } from './rendering/drawCity';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const ctx = canvas?.getContext('2d');
if (!canvas || !ctx) throw new Error('Could not set up the game canvas');

start(canvas, ctx);

function start(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): void {
  const city = generateCity();
  const paintCity = createCityPainter(city);
  let viewport: Viewport = { width: window.innerWidth, height: window.innerHeight };
  let camera: Camera = fitCity(city.bounds, viewport);
  let frameRequested = false;

  /** Redraws on the next frame, however many changes arrive before then. */
  function requestDraw(): void {
    if (frameRequested) return;
    frameRequested = true;
    requestAnimationFrame(() => {
      frameRequested = false;
      paintCity(ctx, camera, viewport, window.devicePixelRatio);
    });
  }

  function moveCamera(next: Camera): void {
    camera = keepInBounds(next, city.bounds, viewport);
    requestDraw();
  }

  function resize(): void {
    viewport = { width: window.innerWidth, height: window.innerHeight };
    canvas.width = Math.round(viewport.width * window.devicePixelRatio);
    canvas.height = Math.round(viewport.height * window.devicePixelRatio);
    moveCamera(camera);
  }

  attachCameraInput(canvas, {
    pan: (screenDelta) => moveCamera(pan(camera, screenDelta)),
    zoomAt: (anchor, factor) =>
      moveCamera(zoomAt(camera, city.bounds, viewport, anchor, factor)),
  });
  window.addEventListener('resize', resize);
  resize();
}
