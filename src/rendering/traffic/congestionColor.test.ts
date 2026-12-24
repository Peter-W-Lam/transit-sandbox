import { describe, expect, it } from 'vitest';
import { congestionColor } from './congestionColor';

const channels = (color: string) => color.match(/\d+/g)!.map(Number);

describe('congestionColor', () => {
  it('runs from green on an empty road to red on a full one', () => {
    const [emptyRed, emptyGreen] = channels(congestionColor(0));
    const [fullRed, fullGreen] = channels(congestionColor(1));
    expect(emptyGreen).toBeGreaterThan(emptyRed);
    expect(fullRed).toBeGreaterThan(fullGreen);
  });

  it('keeps getting darker past full, then holds', () => {
    expect(channels(congestionColor(1.2))[0]).toBeLessThan(channels(congestionColor(1))[0]);
    expect(congestionColor(50)).toBe(congestionColor(1.4));
  });
});
