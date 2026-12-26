import type { Lot } from '../city/types';
import type { OvernightReport } from '../game/game';
import type { OverlayLayer } from './overlay';
import { HIGHLIGHT_CASING, HIGHLIGHT_COLOR, outlineLot } from './traffic/lotOutline';

/** Screen pixels. */
const EMPTY_LOT = { width: 2, casing: 4, dash: 6, gap: 5 };

/** Seconds a new building keeps its outline, and how long each of its pulses takes. */
const NEW_BUILDING = { seconds: 12, pulse: 1.5 };

/**
 * Puts a dashed outline around parking lots that stand empty, which is where the city builds
 * next, and a pulsing one around whatever it built last night.
 */
export function createGrowthLayer(): OverlayLayer {
  let shown: OvernightReport | null = null;
  let shownAt = 0;

  return (ctx, { city, emptySince, overnight }, { time, zoom }) => {
    for (const lotId of emptySince.keys()) outlineEmptyLot(ctx, city.lots[lotId], zoom);

    if (overnight !== shown) {
      shown = overnight;
      shownAt = time;
    }
    const age = (time - shownAt) / 1000;
    if (!overnight || age > NEW_BUILDING.seconds) return;
    const pulse = 0.5 + 0.5 * Math.cos((age / NEW_BUILDING.pulse) * Math.PI * 2);
    ctx.globalAlpha = (0.35 + 0.65 * pulse) * Math.min(1, NEW_BUILDING.seconds - age);
    for (const lotId of overnight.builtLotIds) outlineLot(ctx, city.lots[lotId], zoom);
  };
}

function outlineEmptyLot(ctx: CanvasRenderingContext2D, { rect }: Lot, zoom: number): void {
  // Just inside the lot, so that neighbors' outlines don't run into each other.
  const inset = EMPTY_LOT.casing / 2 / zoom;
  const x = rect.x + inset;
  const y = rect.y + inset;
  const width = rect.width - inset * 2;
  const height = rect.height - inset * 2;
  ctx.strokeStyle = HIGHLIGHT_CASING;
  ctx.lineWidth = EMPTY_LOT.casing / zoom;
  ctx.strokeRect(x, y, width, height);
  ctx.setLineDash([EMPTY_LOT.dash / zoom, EMPTY_LOT.gap / zoom]);
  ctx.strokeStyle = HIGHLIGHT_COLOR;
  ctx.lineWidth = EMPTY_LOT.width / zoom;
  ctx.strokeRect(x, y, width, height);
  ctx.setLineDash([]);
}
