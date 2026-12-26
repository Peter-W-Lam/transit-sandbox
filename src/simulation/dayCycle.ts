import { DAY_PHASES, DAY_SECONDS, SLOWDOWN, TRAFFIC_BY_HOUR } from './tuning';
import type { LaneTraffic, SimulationResult } from './types';

// The simulation works out one morning rush. This spreads it over a day: the evening rush is the
// morning in reverse, and the rest of the day is a mix of the two with fewer cars.

/** Hours count up from the start of the day, so 1 am at the end of a day is 25. */
export interface TimeOfDay {
  hour: number;
  phase: string;
}

/** `days` counts from the start of the game. The clock runs slower during the rushes. */
export function timeOfDay(days: number): TimeOfDay {
  let seconds = (days - Math.floor(days)) * DAY_SECONDS;
  for (const phase of DAY_PHASES) {
    if (seconds < phase.seconds) {
      const share = seconds / phase.seconds;
      return {
        hour: phase.startHour + (phase.endHour - phase.startHour) * share,
        phase: phase.name,
      };
    }
    seconds -= phase.seconds;
  }
  const last = DAY_PHASES[DAY_PHASES.length - 1];
  return { hour: last.endHour, phase: last.name };
}

/** The day on the calendar, which changes at midnight. The first day is 1. */
export function calendarDay(days: number): number {
  return Math.floor(days) + (timeOfDay(days).hour >= 24 ? 2 : 1);
}

/** How much of the morning's traffic is on the road, and how much of it in reverse. */
interface TrafficLevel {
  toWork: number;
  toHome: number;
}

export function trafficLevel(hour: number): TrafficLevel {
  const [toWork, toHome] = valuesAt(TRAFFIC_BY_HOUR, hour);
  return { toWork, toHome };
}

/** Smoothly blends the values listed for the hours before and after. */
export function valuesAt(
  keyframes: readonly { hour: number; values: readonly number[] }[],
  hour: number,
): number[] {
  const next = keyframes.findIndex((keyframe) => keyframe.hour > hour);
  if (next === -1) return [...keyframes[keyframes.length - 1].values];
  if (next === 0) return [...keyframes[0].values];
  const before = keyframes[next - 1];
  const after = keyframes[next];
  const share = (hour - before.hour) / (after.hour - before.hour);
  const eased = share * share * (3 - 2 * share);
  return before.values.map((value, index) => value + (after.values[index] - value) * eased);
}

/** Traffic on every street at this hour. */
export function trafficAt(
  { traffic }: SimulationResult,
  hour: number,
): SimulationResult['traffic'] {
  const { toWork, toHome } = trafficLevel(hour);
  const mix = (side: LaneTraffic, opposite: LaneTraffic): LaneTraffic => {
    const congestion = side.congestion * toWork + opposite.congestion * toHome;
    const freeSpeed = side.speed * slowdown(side.congestion);
    return {
      cars: side.cars * toWork + opposite.cars * toHome,
      congestion,
      speed: freeSpeed / slowdown(congestion),
    };
  };
  return traffic.map(({ forward, backward }) => ({
    forward: mix(forward, backward),
    backward: mix(backward, forward),
  }));
}

function slowdown(congestion: number): number {
  return 1 + SLOWDOWN.strength * congestion ** SLOWDOWN.power;
}

const FARE_STEPS = 1000;
/** The share of a day's fares that has come in by each step of the day. */
const faresBy = addUpFares();

function addUpFares(): number[] {
  const totals = [0];
  for (let step = 0; step < FARE_STEPS; step++) {
    const { toWork, toHome } = trafficLevel(timeOfDay((step + 0.5) / FARE_STEPS).hour);
    totals.push(totals[step] + toWork + toHome);
  }
  return totals.map((total) => total / totals[FARE_STEPS]);
}

/**
 * How many days' worth of fares come in between two moments. People pay when they travel, so
 * most of it is during the rushes. A whole day always adds up to 1.
 */
export function fareDays(fromDays: number, toDays: number): number {
  return faresUntil(toDays) - faresUntil(fromDays);
}

function faresUntil(days: number): number {
  const day = Math.floor(days);
  const position = (days - day) * FARE_STEPS;
  const step = Math.min(FARE_STEPS - 1, Math.floor(position));
  return day + faresBy[step] + (faresBy[step + 1] - faresBy[step]) * (position - step);
}
