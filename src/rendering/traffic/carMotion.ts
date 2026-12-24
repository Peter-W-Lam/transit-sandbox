import type { Random } from '../../city/random';
import type { SimulationResult } from '../../simulation/types';
import type { Lane, Turn } from './lanes';

// Cars are decoration: they are steered to match the simulation's numbers and never feed back
// into it. Each lane has a target number of cars. Cars drive on into lanes that have room, and
// cars fade in or out where the numbers don't add up, as if pulling out of or into a driveway.

export interface Car {
  id: number;
  /** Meters from the start of its lane. Negative while still crossing over from the last one. */
  position: number;
  /** How it got into its lane, or null if it appeared there. */
  arrival: { from: Lane; turn: Turn } | null;
  /** Some drivers are a little faster than others. */
  pace: number;
  opacity: number;
  /** Where along the lane it parks if there is nowhere to drive on to. */
  parkAt: number;
  secondsWaiting: number;
}

export type CarVisitor = (
  car: Car,
  x: number,
  y: number,
  headingX: number,
  headingY: number,
) => void;

export interface CarMotion {
  /** Call when the simulation changes. The first call fills the streets right away. */
  setTraffic(traffic: SimulationResult['traffic']): void;
  step(seconds: number): void;
  visitCars(visit: CarVisitor): void;
}

/** Closest that two cars in a lane get, center to center. */
export const MIN_SPACING = 6;
/** Cars waiting to enter a crossing stop this far back, behind the crosswalk. */
const STOP_SETBACK = 7.6;
const TURN_SPEED = 6;
const FADE_SECONDS = 0.5;
/** Roughly how long a lane takes to gain or lose the cars it needs to match the simulation. */
const CATCH_UP_SECONDS = 1.5;
const MAX_WAIT_SECONDS = 4;

interface LaneState {
  lane: Lane;
  /** Front to back. */
  cars: Car[];
  target: number;
  speed: number;
  /** The last car to drive off, which the next one must not run into. */
  lastOut: Car | null;
}

export function createCarMotion(lanes: Lane[], random: Random): CarMotion {
  const states = lanes.map(
    (lane): LaneState => ({ lane, cars: [], target: 0, speed: 0, lastOut: null }),
  );
  const stateOf = new Map(states.map((state) => [state.lane, state]));
  let fading: { car: Car; lane: Lane }[] = [];
  let isFilled = false;
  let nextId = 0;

  function createCar(position: number, lane: Lane, opacity: number): Car {
    return {
      id: nextId++,
      position,
      arrival: null,
      pace: random.range(0.85, 1.15),
      opacity,
      parkAt: random.range(0.2, 0.8) * lane.length,
      secondsWaiting: 0,
    };
  }

  function fill(state: LaneState): void {
    const { lane, target } = state;
    const stopAt = stopPosition(lane);
    const spacing = stopAt / target;
    const slack = Math.max(0, spacing - MIN_SPACING) / 2;
    for (let index = 0; index < target; index++) {
      const middle = stopAt - (index + 0.5) * spacing;
      state.cars.push(createCar(middle + random.range(-slack, slack), lane, 1));
    }
  }

  /** Adds a car in the middle of the longest gap, if there is one it fits into. */
  function addCar(state: LaneState): void {
    const { cars, lane } = state;
    let best = { size: 0, index: 0, position: 0 };
    for (let index = 0; index <= cars.length; index++) {
      const front = index === 0 ? stopPosition(lane) : cars[index - 1].position;
      const back = index === cars.length ? 0 : Math.max(0, cars[index].position);
      const size = front - back;
      if (size > best.size) best = { size, index, position: (front + back) / 2 };
    }
    if (best.size < MIN_SPACING * 2) return;
    cars.splice(best.index, 0, createCar(best.position, lane, 0));
  }

  function removeCar(state: LaneState, index: number): void {
    const [car] = state.cars.splice(index, 1);
    fading.push({ car, lane: state.lane });
  }

  const hasRoom = (state: LaneState) => state.target > 0 && state.cars.length <= state.target;

  function canDriveOn(lane: Lane): boolean {
    return lane.turns.some(({ to }) => hasRoom(stateOf.get(to)!));
  }

  /** Picks a lane to drive on to, favoring lanes short of cars and going straight. */
  function chooseTurn(lane: Lane): Turn | null {
    let chosen: Turn | null = null;
    let totalWeight = 0;
    for (const turn of lane.turns) {
      const next = stateOf.get(turn.to)!;
      if (!hasRoom(next)) continue;
      const last = next.cars[next.cars.length - 1];
      if (last && last.position < entryPosition(turn) + MIN_SPACING) continue;
      const weight = (next.target - next.cars.length + 1) * (turn.isStraight ? 3 : 1);
      totalWeight += weight;
      if (random.chance(weight / totalWeight)) chosen = turn;
    }
    return chosen;
  }

  function moveCars(state: LaneState, seconds: number): void {
    const { lane, cars, speed } = state;
    const stopAt = stopPosition(lane);
    let limit = stopAt;
    if (state.lastOut) {
      const ahead = stopAt + distanceSinceStopLine(state.lastOut);
      if (ahead - MIN_SPACING < stopAt) limit = ahead - MIN_SPACING;
      else state.lastOut = null;
    }
    for (const car of cars) {
      const isTurning = car.position < 0 && !car.arrival?.turn.isStraight;
      const carSpeed = (isTurning ? Math.min(speed, TURN_SPEED) : speed) * car.pace;
      const next = Math.min(car.position + carSpeed * seconds, limit);
      car.position = Math.max(car.position, next);
      limit = car.position - MIN_SPACING;
      car.opacity = Math.min(1, car.opacity + seconds / FADE_SECONDS);
    }
  }

  function parkCars(state: LaneState, seconds: number): void {
    const { lane, cars } = state;
    for (let index = cars.length - 1; index >= 0; index--) {
      const car = cars[index];
      const reachedParking = car.position >= car.parkAt;
      if (reachedParking && !canDriveOn(lane)) removeCar(state, index);
      // Give the rest of the block a chance before looking for parking again.
      else if (reachedParking) car.parkAt = Infinity;
    }

    // Allows one extra, so that cars aren't constantly parking to make room for arrivals.
    const surplus = cars.length - state.target - 1;
    if (surplus > 0 && random.chance((surplus * seconds) / CATCH_UP_SECONDS)) {
      removeCar(state, random.integer(0, cars.length - 1));
    }
    const shortfall = state.target - cars.length;
    if (shortfall > 0 && random.chance((shortfall * seconds) / CATCH_UP_SECONDS)) addCar(state);
  }

  function driveOn(state: LaneState, seconds: number): void {
    const { lane, cars } = state;
    const front = cars[0];
    if (!front || front.position < stopPosition(lane)) return;

    const turn = chooseTurn(lane);
    if (!turn) {
      front.secondsWaiting += seconds;
      if (front.secondsWaiting > MAX_WAIT_SECONDS) removeCar(state, 0);
      return;
    }
    cars.shift();
    front.arrival = { from: lane, turn };
    front.position = entryPosition(turn);
    front.parkAt = random.range(0.2, 0.8) * turn.to.length;
    front.secondsWaiting = 0;
    stateOf.get(turn.to)!.cars.push(front);
    state.lastOut = front;
  }

  return {
    setTraffic(traffic) {
      states.forEach((state) => {
        const { side } = state.lane;
        const { cars, speed } = traffic[side.segmentId][side.direction];
        const mostThatFit = Math.floor(stopPosition(state.lane) / MIN_SPACING);
        state.target = Math.min(mostThatFit, shareOfCars(cars, state.lane));
        state.speed = speed;
        if (!isFilled) fill(state);
      });
      isFilled = true;
    },
    step(seconds) {
      // Every car moves before any changes lane, so that none of them moves twice.
      for (const state of states) moveCars(state, seconds);
      for (const state of states) {
        driveOn(state, seconds);
        parkCars(state, seconds);
      }
      for (const { car } of fading) car.opacity -= seconds / FADE_SECONDS;
      fading = fading.filter(({ car }) => car.opacity > 0);
    },
    visitCars(visit) {
      for (const { lane, cars } of states) {
        for (const car of cars) visitCar(car, lane, visit);
      }
      for (const { car, lane } of fading) visitCar(car, lane, visit);
    },
  };
}

/** Splits a side's cars evenly over its lanes. Any left over go to the lanes by the center. */
function shareOfCars(cars: number, { side, index }: Lane): number {
  const total = Math.round(cars);
  return Math.floor(total / side.laneCount) + (index < total % side.laneCount ? 1 : 0);
}

function stopPosition(lane: Lane): number {
  return lane.length - STOP_SETBACK;
}

/** A car's position in its new lane at the moment it leaves the stop line in its old one. */
function entryPosition(turn: Turn): number {
  return -(turn.length + STOP_SETBACK);
}

function distanceSinceStopLine({ arrival, position }: Car): number {
  return arrival ? position - entryPosition(arrival.turn) : Infinity;
}

function visitCar(car: Car, lane: Lane, visit: CarVisitor): void {
  const { heading } = lane.side;
  if (car.position >= 0 || !car.arrival) {
    const x = lane.start.x + heading.x * car.position;
    const y = lane.start.y + heading.y * car.position;
    visit(car, x, y, heading.x, heading.y);
    return;
  }

  const { from, turn } = car.arrival;
  const remaining = -car.position;
  if (remaining >= turn.length) {
    const beforeCrossing = remaining - turn.length;
    const x = from.end.x - from.side.heading.x * beforeCrossing;
    const y = from.end.y - from.side.heading.y * beforeCrossing;
    visit(car, x, y, from.side.heading.x, from.side.heading.y);
    return;
  }
  if (turn.isStraight) {
    const x = lane.start.x - heading.x * remaining;
    const y = lane.start.y - heading.y * remaining;
    visit(car, x, y, heading.x, heading.y);
    return;
  }

  // A quadratic curve from the end of the old lane to the start of the new one.
  const t = 1 - remaining / turn.length;
  const { corner } = turn;
  const x = (1 - t) ** 2 * from.end.x + 2 * t * (1 - t) * corner.x + t ** 2 * lane.start.x;
  const y = (1 - t) ** 2 * from.end.y + 2 * t * (1 - t) * corner.y + t ** 2 * lane.start.y;
  const alongX = (1 - t) * (corner.x - from.end.x) + t * (lane.start.x - corner.x);
  const alongY = (1 - t) * (corner.y - from.end.y) + t * (lane.start.y - corner.y);
  const size = Math.hypot(alongX, alongY) || 1;
  visit(car, x, y, alongX / size, alongY / size);
}
