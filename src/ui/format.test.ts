import { describe, expect, it } from 'vitest';
import { clockTime, dollars, signedDollars } from './format';

describe('clock time', () => {
  it.each([
    [6, '6:00 am'],
    [8.2, '8:10 am'],
    [12, '12:00 pm'],
    [17.99, '5:50 pm'],
    [24, '12:00 am'],
    [25.5, '1:30 am'],
  ])('shows hour %s as %s', (hour, expected) => {
    expect(clockTime(hour)).toBe(expected);
  });
});

describe('money', () => {
  it('puts the sign before the dollar sign', () => {
    expect([1234.9, 0, -20].map(dollars)).toEqual(['$1,234', '$0', '−$20']);
    expect([146, 0, -16].map(signedDollars)).toEqual(['+$146', '$0', '−$16']);
  });
});
