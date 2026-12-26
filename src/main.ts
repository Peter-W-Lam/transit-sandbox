import { generateCity } from './city/generateCity';
import { generateCommuters } from './city/generateCommuters';
import type { Point } from './city/types';
import { createGame, type ToolName } from './game/game';
import {
  applyCamera,
  fitCity,
  keepInBounds,
  pan,
  screenToWorld,
  visibleRect,
  zoomAt,
  type Camera,
  type Viewport,
} from './rendering/camera';
import { createCityPainter } from './rendering/drawCity';
import { createGrowthLayer } from './rendering/drawGrowth';
import { createHomeLayer } from './rendering/drawHomes';
import { createLightLayer } from './rendering/drawLight';
import { createRouteLayer } from './rendering/drawRoutes';
import { createSelectionLayer } from './rendering/drawSelection';
import { createCarLayer, createCongestionLayer, MAX_STEP_SECONDS } from './rendering/drawTraffic';
import { attachMapInput } from './rendering/mapInput';
import type { OverlayLayer } from './rendering/overlay';
import { timeOfDay, trafficAt } from './simulation/dayCycle';
import { simulate } from './simulation/simulate';
import type { SimulationResult } from './simulation/types';
import { createBusTool } from './tools/busTool';
import { createInspectTool } from './tools/inspectTool';
import type { MapPointer, Tool } from './tools/tool';
import { mountBusPanel } from './ui/busPanel';
import { mountCityPanel } from './ui/cityPanel';

const map = getCanvas('map');
const overlay = getCanvas('overlay');

const city = generateCity();
const game = createGame(city, generateCommuters(city), simulate);

// Camera

let viewport: Viewport = { width: window.innerWidth, height: window.innerHeight };
let camera: Camera = fitCity(city.bounds, viewport);
let mapNeedsDrawing = true;
let hoverPosition: Point | null = null;

function moveCamera(next: Camera): void {
  camera = keepInBounds(next, city.bounds, viewport);
  mapNeedsDrawing = true;
  // The map moved under the pointer, so it now points at somewhere else.
  if (hoverPosition) hover(hoverPosition);
}

function resize(): void {
  viewport = { width: window.innerWidth, height: window.innerHeight };
  for (const { canvas } of [map, overlay]) {
    canvas.width = Math.round(viewport.width * window.devicePixelRatio);
    canvas.height = Math.round(viewport.height * window.devicePixelRatio);
  }
  moveCamera(camera);
}

// Tools

const busTool = createBusTool(game);
const tools: Record<ToolName, Tool> = { inspect: createInspectTool(game), bus: busTool };
let activeTool = tools[game.state.activeTool];

function pointerAt(position: Point): MapPointer {
  return { ...screenToWorld(camera, viewport, position), metersPerPixel: 1 / camera.zoom };
}

function hover(position: Point | null): void {
  hoverPosition = position;
  activeTool.hover?.(position && pointerAt(position));
}

function useActiveTool(): void {
  const next = tools[game.state.activeTool];
  if (next === activeTool) return;
  const previous = activeTool;
  activeTool = next;
  showToolCursor();
  previous.deactivate?.();
}

function showToolCursor(): void {
  overlay.canvas.style.setProperty('--tool-cursor', activeTool.cursor ?? 'grab');
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

// Drawing

const cityPainter = createCityPainter(game.state.city, game.state.parking);

/** Bottom to top. */
const layers: OverlayLayer[] = [
  createLightLayer(),
  createCongestionLayer(city),
  createGrowthLayer(),
  createHomeLayer(city, () => (busTool.work.kind === 'edit' ? busTool.work.route.id : null)),
  createRouteLayer(city),
  createCarLayer(city),
  createSelectionLayer(city),
  (ctx, state, frame) => activeTool.draw?.(ctx, state, frame),
];

/** Traffic changes too slowly to see the difference between moments closer than this. */
const TRAFFIC_UPDATE_HOURS = 0.05;
let shownTraffic: { from: SimulationResult; hour: number; now: SimulationResult['traffic'] } | null =
  null;

function currentTraffic(): SimulationResult['traffic'] {
  const from = game.state.simulation;
  const { hour } = timeOfDay(game.clock.days);
  if (
    shownTraffic?.from !== from ||
    Math.abs(shownTraffic.hour - hour) > TRAFFIC_UPDATE_HOURS
  ) {
    shownTraffic = { from, hour, now: trafficAt(from, hour) };
  }
  return shownTraffic.now;
}

let lastFrameTime: number | null = null;

/** The map is only redrawn when the camera moves. The overlay is redrawn every frame. */
function drawFrame(time: number): void {
  // Time stops while the page is hidden.
  const elapsed = lastFrameTime === null ? 0 : (time - lastFrameTime) / 1000;
  lastFrameTime = time;
  game.tick(Math.min(elapsed, MAX_STEP_SECONDS));
  updateCityPanel();
  updateBusPanel();

  const pixelRatio = window.devicePixelRatio;
  if (mapNeedsDrawing) {
    mapNeedsDrawing = false;
    cityPainter.paint(map.ctx, camera, viewport, pixelRatio);
  }

  const { ctx, canvas } = overlay;
  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  applyCamera(ctx, camera, viewport, pixelRatio);
  const frame = {
    time,
    days: game.clock.days,
    traffic: currentTraffic(),
    zoom: camera.zoom,
    view: visibleRect(camera, viewport),
  };
  for (const drawLayer of layers) {
    ctx.save();
    drawLayer(ctx, game.state, frame);
    ctx.restore();
  }
  requestAnimationFrame(drawFrame);
}

// Start

attachMapInput(overlay.canvas, {
  pan: (screenDelta) => moveCamera(pan(camera, screenDelta)),
  zoomAt: (anchor, factor) => moveCamera(zoomAt(camera, city.bounds, viewport, anchor, factor)),
  click: (position) => activeTool.click?.(pointerAt(position)),
  hover,
});
window.addEventListener('keydown', (event) => {
  if (isTyping(event.target)) return;
  if (event.key === ' ') {
    event.preventDefault();
    if (!event.repeat) game.setPaused(!game.state.isPaused);
    return;
  }
  activeTool.key?.(event);
});
window.addEventListener('resize', resize);
game.subscribe(useActiveTool);
game.subscribe(() => {
  if (cityPainter.update(game.state.city, game.state.parking)) mapNeedsDrawing = true;
});

const ui = document.querySelector<HTMLElement>('#ui');
if (!ui) throw new Error('Missing the #ui element');
const updateBusPanel = mountBusPanel(ui, game, busTool);
const updateCityPanel = mountCityPanel(ui, game);

showToolCursor();
resize();
requestAnimationFrame(drawFrame);

function getCanvas(id: string): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.querySelector<HTMLCanvasElement>(`#${id}`);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) throw new Error(`Could not set up the ${id} canvas`);
  return { canvas, ctx };
}
