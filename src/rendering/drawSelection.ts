import type { City, Lot, Point } from '../city/types';
import type { Trip } from '../simulation/types';
import type { OverlayLayer } from './overlay';
import { HIGHLIGHT_CASING, HIGHLIGHT_COLOR, outlineLot } from './traffic/lotOutline';
import { findRoadSides } from './traffic/roadSides';
import { traceRoute } from './traffic/tripRoute';

/** All in screen pixels. */
const ROUTE = { width: 5, casing: 9, dash: 7, gap: 13, dashWidth: 2, dashSpeed: 30 };
const PIN_RADIUS = 11;

/** Bus riders' routes are faded, because they show a drive that isn't happening. */
const AVOIDED_DRIVE_OPACITY = 0.5;

/** Draws the selected commuter's home, workplace and driving route. */
export function createSelectionLayer(city: City): OverlayLayer {
  const sides = findRoadSides(city);
  let tracedTrip: Trip | null = null;
  let route: Point[] = [];

  return (ctx, { city: { lots }, commuters, simulation, selectedCommuterId }, { time, zoom }) => {
    if (selectedCommuterId === null) return;
    const { homeLotId, workLotId } = commuters[selectedCommuterId];
    const home = lots[homeLotId];
    const work = lots[workLotId];
    const trip = simulation.trips[selectedCommuterId];
    if (trip !== tracedTrip) {
      tracedTrip = trip;
      route = traceRoute(city, sides, home, work, trip.drivingPath);
    }

    outlineLot(ctx, home, zoom);
    outlineLot(ctx, work, zoom);
    ctx.globalAlpha = trip.mode === 'car' ? 1 : AVOIDED_DRIVE_OPACITY;
    drawRoute(ctx, route, time, zoom);
    ctx.globalAlpha = 1;
    drawPin(ctx, middleOf(home), zoom, addHouse);
    drawPin(ctx, middleOf(work), zoom, addBriefcase);
  };
}

/** A line with dashes that run from home toward work. */
function drawRoute(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  time: number,
  zoom: number,
): void {
  ctx.beginPath();
  for (const { x, y } of points) ctx.lineTo(x, y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = HIGHLIGHT_CASING;
  ctx.lineWidth = ROUTE.casing / zoom;
  ctx.stroke();
  ctx.strokeStyle = HIGHLIGHT_COLOR;
  ctx.lineWidth = ROUTE.width / zoom;
  ctx.stroke();

  const cycle = ROUTE.dash + ROUTE.gap;
  ctx.setLineDash([ROUTE.dash / zoom, ROUTE.gap / zoom]);
  ctx.lineDashOffset = -(((time / 1000) * ROUTE.dashSpeed) % cycle) / zoom;
  ctx.strokeStyle = HIGHLIGHT_CASING;
  ctx.lineWidth = ROUTE.dashWidth / zoom;
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawPin(
  ctx: CanvasRenderingContext2D,
  { x, y }: Point,
  zoom: number,
  addIcon: (ctx: CanvasRenderingContext2D) => void,
): void {
  ctx.save();
  // From here on, units are screen pixels measured from the middle of the pin.
  ctx.translate(x, y);
  ctx.scale(1 / zoom, 1 / zoom);
  ctx.beginPath();
  ctx.arc(0, 0, PIN_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = HIGHLIGHT_COLOR;
  ctx.fill();
  ctx.strokeStyle = HIGHLIGHT_CASING;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  addIcon(ctx);
  ctx.fillStyle = HIGHLIGHT_CASING;
  ctx.fill();
  ctx.restore();
}

function addHouse(ctx: CanvasRenderingContext2D): void {
  ctx.moveTo(0, -6);
  ctx.lineTo(6.5, 0);
  ctx.lineTo(4.5, 0);
  ctx.lineTo(4.5, 5);
  ctx.lineTo(-4.5, 5);
  ctx.lineTo(-4.5, 0);
  ctx.lineTo(-6.5, 0);
  ctx.closePath();
}

function addBriefcase(ctx: CanvasRenderingContext2D): void {
  ctx.rect(-6, -2.5, 12, 7.5);
  ctx.rect(-2.5, -5, 5, 1.5);
  ctx.rect(-2.5, -5, 1.3, 3);
  ctx.rect(1.2, -5, 1.3, 3);
}

function middleOf({ rect }: Lot): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}
