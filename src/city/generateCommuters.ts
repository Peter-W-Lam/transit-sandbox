import { floorArea } from './generateCity';
import { createRandom, type Random } from './random';
import type { City, Commuter, FactorScores, Lot } from './types';

const DEFAULT_SEED = 11;
const COMMUTER_COUNT = 600;

/** How far each personal weight can stray from 1, up or down. */
const WEIGHT_SPREAD = 0.35;

/** Gives each commuter a home of their own, and a job that is likelier in bigger buildings. */
export function generateCommuters(city: City, seed = DEFAULT_SEED): Commuter[] {
  const random = createRandom(seed);
  const homes = shuffle(
    city.lots.filter((lot) => lot.use === 'homes'),
    random,
  ).slice(0, COMMUTER_COUNT);
  const pickWorkplace = createWorkplacePicker(city, random);

  return homes.map((home, id) => ({
    id,
    homeLotId: home.id,
    workLotId: pickWorkplace().id,
    weights: randomWeights(random),
  }));
}

/** What one commuter cares about, a little differently from everyone else. */
export function randomWeights(random: Random): FactorScores {
  const weight = () => random.range(1 - WEIGHT_SPREAD, 1 + WEIGHT_SPREAD);
  return { time: weight(), cost: weight(), comfort: weight(), reliability: weight() };
}

function createWorkplacePicker(city: City, random: Random): () => Lot {
  const workplaces = city.lots.filter((lot) => lot.use === 'jobs');
  let total = 0;
  const runningTotals = workplaces.map((lot) => (total += floorArea(lot)));
  return () => {
    const target = random.range(0, total);
    return workplaces[runningTotals.findIndex((runningTotal) => target < runningTotal)];
  };
}

function shuffle<Item>(items: Item[], random: Random): Item[] {
  const shuffled = [...items];
  for (let last = shuffled.length - 1; last > 0; last--) {
    const other = random.integer(0, last);
    [shuffled[last], shuffled[other]] = [shuffled[other], shuffled[last]];
  }
  return shuffled;
}
