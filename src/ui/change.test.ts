import { describe, expect, it } from 'vitest';
import { describeChange } from './change';

describe('describing a change', () => {
  it('knows whether more or less is better', () => {
    expect(describeChange(0, 70, 0, 'higher')).toEqual({ text: '+70', tone: 'good' });
    expect(describeChange(70, 60, 0, 'higher')).toEqual({ text: '−10', tone: 'bad' });
    expect(describeChange(5.51, 4.74, 1, 'lower')).toEqual({ text: '−0.8', tone: 'good' });
    expect(describeChange(40, 42, 0, 'lower')).toEqual({ text: '+2', tone: 'bad' });
  });

  it('puts the unit after the sign', () => {
    expect(describeChange(140, 85, 0, 'higher', '$').text).toBe('−$55');
  });

  it('matches the rounded numbers the player sees', () => {
    // 5.5 then 5.4 on screen, although the real change rounds to 0.
    expect(describeChange(5.46, 5.44, 1, 'lower').text).toBe('−0.1');
    expect(describeChange(5.44, 5.36, 1, 'lower')).toEqual({ text: 'No change', tone: 'same' });
  });
});
