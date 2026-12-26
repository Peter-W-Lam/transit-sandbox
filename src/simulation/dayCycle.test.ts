import { describe, expect, it } from 'vitest';
import { generateCity } from '../city/generateCity';
import { generateCommuters } from '../city/generateCommuters';
import { calendarDay, fareDays, timeOfDay, trafficAt, trafficLevel } from './dayCycle';
import { simulate } from './simulate';
import { DAY_PHASES, DAY_SECONDS } from './tuning';
import type { SimulationResult } from './types';

const city = generateCity();
const result = simulate(city, generateCommuters(city), []);

const MORNING_RUSH = 8;
const EVENING_RUSH = 17;

const jammedSides = (traffic: SimulationResult['traffic']) =>
  traffic
    .flatMap(({ forward, backward }) => [forward, backward])
    .filter(({ congestion }) => congestion > 1).length;

describe('time of day', () => {
  it('starts at 6 am and goes forward through every part of the day', () => {
    expect(timeOfDay(0)).toEqual({ hour: 6, phase: 'Morning rush' });
    const times = Array.from({ length: 1000 }, (_, index) => timeOfDay(index / 1000));
    for (let index = 1; index < times.length; index++) {
      expect(times[index].hour).toBeGreaterThan(times[index - 1].hour);
    }
    expect(new Set(times.map(({ phase }) => phase)).size).toBe(DAY_PHASES.length);
    expect(times.at(-1)!.hour).toBeGreaterThan(29.5);
  });

  it('has phases that follow on from each other for 24 hours', () => {
    DAY_PHASES.slice(1).forEach(({ startHour }, index) => {
      expect(startHour).toBe(DAY_PHASES[index].endHour);
    });
    expect(DAY_PHASES.at(-1)!.endHour - DAY_PHASES[0].startHour).toBe(24);
  });

  it('starts a new calendar day at midnight', () => {
    const beforeMidnight = (DAY_SECONDS - 22 + 4) / DAY_SECONDS;
    const afterMidnight = (DAY_SECONDS - 22 + 7) / DAY_SECONDS;
    expect(timeOfDay(beforeMidnight).hour).toBeLessThan(24);
    expect(calendarDay(beforeMidnight)).toBe(1);
    expect(timeOfDay(afterMidnight).hour).toBeGreaterThan(24);
    expect(calendarDay(afterMidnight)).toBe(2);
    expect(calendarDay(1)).toBe(2);
  });
});

describe('traffic through the day', () => {
  it('matches the simulation in the morning rush, and its reverse in the evening', () => {
    const morning = trafficAt(result, MORNING_RUSH);
    const evening = trafficAt(result, EVENING_RUSH);
    result.traffic.forEach(({ forward, backward }, id) => {
      for (const field of ['cars', 'congestion', 'speed'] as const) {
        expect(morning[id].forward[field]).toBeCloseTo(forward[field]);
        expect(evening[id].forward[field]).toBeCloseTo(backward[field]);
        expect(evening[id].backward[field]).toBeCloseTo(forward[field]);
      }
    });
  });

  it('has jams in the rushes and none in between', () => {
    expect(jammedSides(trafficAt(result, MORNING_RUSH))).toBeGreaterThan(30);
    expect(jammedSides(trafficAt(result, EVENING_RUSH))).toBeGreaterThan(30);
    for (const hour of [6, 12, 21, 27]) expect(jammedSides(trafficAt(result, hour))).toBe(0);
  });

  it('is quietest at night, and carries on smoothly into the next day', () => {
    const total = (hour: number) => trafficLevel(hour).toWork + trafficLevel(hour).toHome;
    expect(total(27)).toBeLessThan(total(12) / 5);
    expect(trafficLevel(30)).toEqual(trafficLevel(6));
  });
});

describe('fares through the day', () => {
  it('add up to one day of fares a day, however the time is split up', () => {
    expect(fareDays(0, 1)).toBeCloseTo(1);
    expect(fareDays(0.3, 2.3)).toBeCloseTo(2);
    let total = 0;
    for (let step = 0; step < 777; step++) total += fareDays(step / 777, (step + 1) / 777);
    expect(total).toBeCloseTo(1);
  });

  it('mostly come in during the rushes', () => {
    const rush = 45 / DAY_SECONDS;
    const eveningStart = 70 / DAY_SECONDS;
    expect(fareDays(0, rush) + fareDays(eveningStart, eveningStart + rush)).toBeGreaterThan(0.75);
    expect(fareDays(1 - 22 / DAY_SECONDS, 1)).toBeLessThan(0.05);
  });
});
