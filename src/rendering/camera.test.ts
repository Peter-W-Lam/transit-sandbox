import { describe, expect, it } from 'vitest';
import { fitCity, keepInBounds, pan, screenToWorld, zoomAt } from './camera';

const bounds = { x: 0, y: 0, width: 1000, height: 1000 };
const viewport = { width: 1200, height: 800 };
const fitted = fitCity(bounds, viewport);

describe('camera', () => {
  it('keeps the point under the cursor in place while zooming', () => {
    const cursor = { x: 300, y: 650 };
    const before = screenToWorld(fitted, viewport, cursor);
    const zoomed = zoomAt(fitted, bounds, viewport, cursor, 3);
    const after = screenToWorld(zoomed, viewport, cursor);
    expect(zoomed.zoom).toBeCloseTo(fitted.zoom * 3);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('cannot zoom out past the whole city', () => {
    expect(zoomAt(fitted, bounds, viewport, { x: 0, y: 0 }, 0.1).zoom).toBe(fitted.zoom);
  });

  it('keeps most of the screen over the city when panned far away', () => {
    const lost = pan({ ...fitted, zoom: 2 }, { x: 100_000, y: 0 });
    const topLeft = screenToWorld(keepInBounds(lost, bounds, viewport), viewport, { x: 0, y: 0 });
    const emptyShare = (bounds.x - topLeft.x) / (viewport.width / 2);
    expect(emptyShare).toBeCloseTo(0.25);
  });
});
