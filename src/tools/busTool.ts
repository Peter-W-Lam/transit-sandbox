import type { BusRoute, Point } from '../city/types';
import { costOfChange, costOfLine } from '../game/budget';
import type { Game } from '../game/game';
import { drawLine, drawStops, lineSpacingAt, lineWidthAt } from '../rendering/drawRoutes';
import { stopAtCrossings, stopsToShare } from './bus/crossings';
import {
  changeDraft,
  changeFinishedLine,
  compareShapes,
  EMPTY_LINE,
  isComplete,
  lastIntersection,
  type LineShape,
} from './bus/lineShape';
import { nextLineColor } from './bus/lineColors';
import { placeLines, placeUnfinishedLine, traceLine } from './bus/lineLayout';
import { createRoadNetwork, nearestIntersection } from './bus/roadNetwork';
import type { MapPointer, Tool } from './tool';

export const BUS_COUNT = { min: 1, max: 20, default: 3 };

/** How close a click must be to an intersection. The pixels matter when zoomed far out. */
const CLICK_REACH = { meters: 45, pixels: 24 };

/** White with dashes, because plain gray is hard to notice inside the glow around the line. */
const REMOVED = { color: '#ffffff', dashColor: '#3b404b' };

export type BusWork =
  | { kind: 'draft'; line: LineShape; color: string }
  | { kind: 'edit'; route: BusRoute };

/** Lays out a new line, or edits a finished one. Edits apply to the route right away. */
export interface BusTool extends Tool {
  /** What clicks on the map currently change. */
  readonly work: BusWork;
  readonly canUndo: boolean;
  /** Switches to this tool with an empty line. */
  startLine(): void;
  /** Switches to this tool to change a finished route. */
  editLine(routeId: number): void;
  undo(): void;
  /**
   * Buys the draft and closes the tool. Does nothing until it has two ends and the player can
   * afford it.
   */
  finishLine(): void;
  setBusCount(count: number): void;
  deleteLine(): void;
  /** Goes back to the default tool, dropping any draft. */
  close(): void;
  /** Calls the listener when the draft, or which route is being edited, changes. */
  subscribe(listener: () => void): void;
}

export function createBusTool(game: Game): BusTool {
  const { city } = game.state;
  const network = createRoadNetwork(city);
  const listeners = new Set<() => void>();

  let draft = EMPTY_LINE;
  let editedRouteId: number | null = null;
  /** Earlier shapes of the draft or edited route, oldest first, and what leaving each one cost. */
  let history: { line: LineShape; cost: number }[] = [];
  let hovered: number | null = null;
  /** What a click would do. Kept until the line or the hovered intersection changes. */
  let preview: { line: LineShape; hovered: number; next: LineShape | null } | null = null;

  function notify(): void {
    for (const listener of [...listeners]) listener();
  }

  function startOver(routeId: number | null): void {
    draft = EMPTY_LINE;
    editedRouteId = routeId;
    history = [];
    notify();
  }

  function currentWork(): BusWork {
    const route = game.state.routes.find(({ id }) => id === editedRouteId);
    if (route) return { kind: 'edit', route };
    return { kind: 'draft', line: draft, color: nextLineColor(game.state.routes) };
  }

  function currentLine(): LineShape {
    const work = currentWork();
    return work.kind === 'edit' ? work.route : work.line;
  }

  function otherRoutes(): readonly BusRoute[] {
    return game.state.routes.filter(({ id }) => id !== editedRouteId);
  }

  /** Drafts are free until they are finished. Changing a finished line has to be paid for now. */
  function changeLine(next: LineShape): void {
    const { intersectionIds, stopIds } = next;
    const line = currentLine();
    let cost: number | null = 0;
    if (editedRouteId === null) draft = { intersectionIds, stopIds };
    else {
      const shared = stopsToShare(line, next, otherRoutes());
      cost = game.updateRoute(editedRouteId, { intersectionIds, stopIds }, shared);
    }
    if (cost === null) return;
    history.push({ line: { intersectionIds: line.intersectionIds, stopIds: line.stopIds }, cost });
    notify();
  }

  /** What a click would add to the price of the draft, or charge for changing a finished line. */
  function costOfClick(next: LineShape): number {
    const { stopIds } = currentLine();
    return costOfChange({ stopIds, busCount: 0 }, { stopIds: next.stopIds, busCount: 0 });
  }

  /** The price of the draft with the buses it starts out with. */
  function costOfDraft(line: LineShape): number {
    return costOfLine({ stopIds: line.stopIds, busCount: BUS_COUNT.default });
  }

  function previewClick(intersectionId: number): LineShape | null {
    const line = currentLine();
    if (preview?.line !== line || preview.hovered !== intersectionId) {
      const change = editedRouteId === null ? changeDraft : changeFinishedLine;
      const changed = change(network, line, intersectionId);
      const next = changed && stopAtCrossings(line, changed, otherRoutes());
      preview = { line, hovered: intersectionId, next };
    }
    return preview.next;
  }

  function findIntersection(pointer: MapPointer): number | null {
    const reach = Math.max(CLICK_REACH.meters, CLICK_REACH.pixels * pointer.metersPerPixel);
    return nearestIntersection(city, pointer, reach);
  }

  function close(): void {
    startOver(null);
    game.setActiveTool('inspect');
  }

  const tool: BusTool = {
    cursor: 'crosshair',
    get work() {
      return currentWork();
    },
    get canUndo() {
      return history.length > 0;
    },
    startLine() {
      startOver(null);
      game.startComparison();
      game.setActiveTool('bus');
    },
    editLine(routeId) {
      startOver(routeId);
      game.startComparison();
      game.setActiveTool('bus');
    },
    undo() {
      const previous = history.pop();
      if (!previous) return;
      if (editedRouteId === null) draft = previous.line;
      else game.undoRouteChange(editedRouteId, previous.line, previous.cost);
      notify();
    },
    finishLine() {
      const work = currentWork();
      if (work.kind !== 'draft' || !isComplete(work.line)) return;
      if (!game.canAfford(costOfDraft(work.line))) return;
      const { intersectionIds, stopIds } = work.line;
      const shared = stopsToShare(EMPTY_LINE, work.line, game.state.routes);
      close();
      game.addRoute(
        { intersectionIds, stopIds, color: work.color, busCount: BUS_COUNT.default },
        shared,
      );
    },
    setBusCount(count) {
      if (editedRouteId === null) return;
      const busCount = Math.min(BUS_COUNT.max, Math.max(BUS_COUNT.min, count));
      game.updateRoute(editedRouteId, { busCount });
    },
    deleteLine() {
      const routeId = editedRouteId;
      if (routeId === null) return;
      close();
      game.deleteRoute(routeId);
    },
    close,
    subscribe(listener) {
      listeners.add(listener);
    },

    click(pointer) {
      hovered = findIntersection(pointer);
      if (hovered === null) return;
      const line = currentLine();
      // Clicking the end again finishes the line, so a double-click does too.
      if (editedRouteId === null && hovered === lastIntersection(line)) {
        tool.finishLine();
        return;
      }
      const next = previewClick(hovered);
      if (!next) return;
      changeLine(next);
    },
    hover(pointer) {
      hovered = pointer && findIntersection(pointer);
    },
    key(event) {
      const isUndo = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z';
      if (isUndo || event.key === 'Backspace') {
        event.preventDefault();
        tool.undo();
      } else if (event.key === 'Escape') {
        close();
      } else if (event.key === 'Enter') {
        if (editedRouteId === null) tool.finishLine();
        else close();
      }
    },
    deactivate() {
      hovered = null;
      startOver(null);
    },

    draw(ctx, { routes }, { zoom }) {
      const work = currentWork();
      const line = currentLine();
      const color = work.kind === 'edit' ? work.route.color : work.color;
      const spacing = lineSpacingAt(zoom);
      const width = lineWidthAt(zoom);

      const positions =
        work.kind === 'edit'
          ? placeLines(network, routes).get(work.route.id)!
          : placeUnfinishedLine(network, routes, line.intersectionIds);
      const { points, intersectionPoints } = traceLine(
        city,
        line.intersectionIds,
        positions,
        spacing,
      );
      const pointAt = (id: number) => intersectionPoints[line.intersectionIds.indexOf(id)];

      if (work.kind === 'edit') {
        // A glow around the route being edited, which the route layer has already drawn.
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (const { x, y } of points) ctx.lineTo(x, y);
        ctx.lineWidth = width * 3.5;
        ctx.strokeStyle = color;
        ctx.stroke();
        ctx.restore();
      }
      drawLine(ctx, points, color, zoom);

      const next = hovered === null ? null : previewClick(hovered);
      const { removed, added } = next ? compareShapes(line, next) : { removed: [], added: [] };

      if (removed.length > 0) {
        const start = line.intersectionIds.indexOf(removed[0]);
        const removedPositions = positions.slice(start, start + removed.length - 1);
        const removedLine = traceLine(city, removed, removedPositions, spacing);
        drawLine(ctx, removedLine.points, REMOVED.color, zoom);
        // The path is still the one drawLine just drew.
        ctx.save();
        ctx.lineCap = 'butt';
        ctx.setLineDash([width, width]);
        ctx.lineWidth = width * 0.5;
        ctx.strokeStyle = REMOVED.dashColor;
        ctx.stroke();
        ctx.restore();
      }
      drawStops(ctx, line.stopIds.map(pointAt), color, zoom);

      if (hovered === null) return;
      if (next) {
        const others = work.kind === 'edit' ? routes.filter((r) => r !== work.route) : routes;
        const addedPositions = placeUnfinishedLine(network, others, added);
        const addedLine = traceLine(city, added, addedPositions, spacing);
        const newStops = next.stopIds.filter((id) => !line.stopIds.includes(id));
        ctx.globalAlpha = 0.6;
        drawLine(ctx, addedLine.points, color, zoom);
        drawStops(
          ctx,
          newStops.map(
            (id) =>
              addedLine.intersectionPoints[added.indexOf(id)] ??
              pointAt(id) ??
              city.intersections[id],
          ),
          color,
          zoom,
        );
        ctx.globalAlpha = 1;
      }

      // A ring marks the intersection a click would act on.
      const isFinishing =
        work.kind === 'draft' && isComplete(line) && hovered === lastIntersection(line);
      if (!next && !isFinishing) return;
      const target = pointAt(hovered) ?? city.intersections[hovered];
      const cost = next ? costOfClick(next) : 0;
      const total = work.kind === 'draft' && next ? costOfDraft(next) : cost;
      ctx.beginPath();
      ctx.arc(target.x, target.y, width * 2.1, 0, Math.PI * 2);
      ctx.lineWidth = width * 0.9;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.lineWidth = width * 0.45;
      ctx.strokeStyle = color;
      ctx.stroke();
      if (cost > 0) drawPrice(ctx, target, cost, game.canAfford(total), zoom);
    },
  };
  return tool;
}

/** Shows what a click would cost, in red when it is more than the player can pay. */
function drawPrice(
  ctx: CanvasRenderingContext2D,
  { x, y }: Point,
  cost: number,
  isAffordable: boolean,
  zoom: number,
): void {
  ctx.save();
  // From here on, units are screen pixels measured from the intersection.
  ctx.translate(x, y);
  ctx.scale(1 / zoom, 1 / zoom);
  ctx.font = '700 14px system-ui, sans-serif';
  // Centered above, so that it stays clear of the panels at both sides of the city.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = isAffordable ? '#23262d' : '#b3261e';
  ctx.strokeText(`$${cost}`, 0, -14);
  ctx.fillText(`$${cost}`, 0, -14);
  ctx.restore();
}
