// The day. Hours count up from the start of the day at 6 am, so 1 am is 25.

/** How many real seconds each part of the day lasts. The rushes get the most. */
export const DAY_PHASES = [
  { name: 'Morning rush', startHour: 6, endHour: 10, seconds: 45 },
  { name: 'Midday', startHour: 10, endHour: 15, seconds: 25 },
  { name: 'Evening rush', startHour: 15, endHour: 19, seconds: 45 },
  { name: 'Evening', startHour: 19, endHour: 22, seconds: 13 },
  { name: 'Night', startHour: 22, endHour: 30, seconds: 22 },
];

/** Every rider pays one fare a day. */
export const DAY_SECONDS = DAY_PHASES.reduce((sum, { seconds }) => sum + seconds, 0);

export const FAST_FORWARD_SPEED = 3;

/**
 * How much of the simulated rush is on the road: first heading to work, then heading home.
 * [1, 0] is exactly what the simulation worked out. Ends where it starts, 24 hours later.
 */
export const TRAFFIC_BY_HOUR = [
  { hour: 6, values: [0.15, 0.05] },
  { hour: 7.5, values: [1, 0] },
  { hour: 8.75, values: [1, 0] },
  { hour: 10, values: [0.3, 0.15] },
  { hour: 12.5, values: [0.25, 0.25] },
  { hour: 15, values: [0.15, 0.3] },
  { hour: 16.5, values: [0, 1] },
  { hour: 17.75, values: [0, 1] },
  { hour: 19, values: [0.1, 0.35] },
  { hour: 22, values: [0.05, 0.08] },
  { hour: 28, values: [0.02, 0.02] },
  { hour: 30, values: [0.15, 0.05] },
];
