export interface Change {
  text: string;
  tone: 'good' | 'bad' | 'same';
}

/** Describes a change as the player sees it, so one too small to show counts as none. */
export function describeChange(
  before: number,
  after: number,
  decimals: number,
  better: 'higher' | 'lower',
  unit: '' | '$' = '',
): Change {
  // Comparing the rounded numbers keeps the change in step with the values on screen.
  const change = Number(after.toFixed(decimals)) - Number(before.toFixed(decimals));
  const size = Math.abs(change).toFixed(decimals);
  if (Number(size) === 0) return { text: 'No change', tone: 'same' };
  const isGood = change > 0 === (better === 'higher');
  return { text: `${change > 0 ? '+' : '−'}${unit}${size}`, tone: isGood ? 'good' : 'bad' };
}
