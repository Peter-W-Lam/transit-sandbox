import { timeOfDay, valuesAt } from '../simulation/dayCycle';
import type { OverlayLayer } from './overlay';

/** Red, green, blue and opacity of the light over the city. Starts and ends at 6 am. */
const LIGHT_BY_HOUR = [
  { hour: 6, values: [255, 176, 110, 0.2] },
  { hour: 7.5, values: [255, 214, 160, 0] },
  { hour: 17, values: [255, 190, 120, 0] },
  { hour: 19, values: [246, 134, 78, 0.24] },
  { hour: 20.5, values: [44, 42, 98, 0.46] },
  { hour: 22, values: [13, 20, 70, 0.62] },
  { hour: 28, values: [13, 20, 70, 0.62] },
  { hour: 29.2, values: [96, 70, 110, 0.4] },
  { hour: 30, values: [255, 176, 110, 0.2] },
];

/** How much of the traffic colors' strength is left. They only fade once the jams are over. */
const STREET_COLOR_BY_HOUR = [
  { hour: 6, values: [1] },
  { hour: 19, values: [1] },
  { hour: 22, values: [0.4] },
  { hour: 28, values: [0.4] },
  { hour: 30, values: [1] },
];

/** Keeps empty streets from glowing in the dark. */
export function streetColorStrength(days: number): number {
  return valuesAt(STREET_COLOR_BY_HOUR, timeOfDay(days).hour)[0];
}

/**
 * Tints the land and buildings by the time of day. Goes under every other layer, so that bus
 * lines and buses stay just as easy to read at night.
 */
export function createLightLayer(): OverlayLayer {
  return (ctx, _state, { days, view }) => {
    const [red, green, blue, opacity] = valuesAt(LIGHT_BY_HOUR, timeOfDay(days).hour);
    if (opacity < 0.005) return;
    ctx.globalAlpha = opacity;
    ctx.fillStyle = `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`;
    ctx.fillRect(view.x, view.y, view.width, view.height);
  };
}
