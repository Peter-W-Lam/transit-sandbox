import './cityPanel.css';
import { dailyBudget } from '../game/budget';
import type { Game } from '../game/game';
import { summarize, type CitySummary } from '../simulation/summary';
import { describeChange, type Change } from './change';
import { createClockControls, setText } from './clockControls';
import { element } from './element';
import { count, dollars, signedDollars } from './format';

interface Stat {
  label: string;
  /** What the number is out of, or its unit. */
  suffix(game: Game): string;
  value(summary: CitySummary): number;
  decimals: number;
  better: 'higher' | 'lower';
  /** More detail, or an empty string when there is nothing to add. */
  note?(summary: CitySummary): string;
}

const STATS: Stat[] = [
  {
    label: 'Bus riders',
    suffix: (game) => ` of ${game.state.commuters.length}`,
    value: ({ riders }) => riders,
    decimals: 0,
    better: 'higher',
    note: ({ transfers }) => (transfers > 0 ? `${transfers} change buses` : ''),
  },
  {
    label: 'Average commute',
    suffix: () => ' min',
    value: ({ averageMinutes }) => averageMinutes,
    decimals: 1,
    better: 'lower',
  },
  {
    label: 'Jammed streets',
    suffix: () => '',
    value: ({ jammedStreets }) => jammedStreets,
    decimals: 0,
    better: 'lower',
  },
];

/**
 * Shows the clock, how the city does at rush hour, what the player's work on the current line or
 * fare has changed, and what the city built on its parking lots. Returns a function to call every
 * frame, which keeps the time and money up to date.
 */
export function mountCityPanel(container: HTMLElement, game: Game): () => void {
  const balance = element('span', { className: 'city-value' });
  const profit = element('span', { className: 'city-profit' });
  const profitChange = element('span', { className: 'city-change' });
  const budgetLines = [
    ['Fares', element('span')],
    ['Buses', element('span')],
    ['City funding', element('span')],
  ] as const;
  const clock = createClockControls(game);
  const parkingLots = element('span');
  const parkingTotal = element('span', { className: 'city-suffix' });
  const parkingNote = element('span', { className: 'city-note' });
  const built = element('span', { className: 'city-value' });
  const builtNote = element('span', { className: 'city-note' });
  const builtItem = createItem('Built overnight', [built, builtNote]);
  const stats = STATS.map((stat) => {
    const value = element('span');
    const suffix = element('span', { className: 'city-suffix' });
    const note = element('span', { className: 'city-note' });
    const change = element('span', { className: 'city-change' });
    const root = createItem(stat.label, [
      element('span', { className: 'city-value' }, [value, suffix]),
      note,
      change,
    ]);
    return { stat, value, suffix, note, change, root };
  });
  const panel = element('section', { className: 'city-panel' }, [
    clock.root,
    createItem('Money', [
      balance,
      element('span', {}, [profit, new Text(' '), profitChange]),
      ...budgetLines.map(([label, amount]) =>
        element('span', { className: 'city-budget' }, [new Text(label), amount]),
      ),
    ]),
    // These stay the same all day, so say which part of it they are about.
    element('h2', { textContent: 'At rush hour' }),
    ...stats.map(({ root }) => root),
    element('h2', { textContent: 'The city' }),
    createItem('Parking lots', [
      element('span', { className: 'city-value' }, [parkingLots, parkingTotal]),
      parkingNote,
    ]),
    builtItem,
  ]);
  panel.setAttribute('aria-label', 'City');
  // Otherwise pressing a focused button with Space would also pause.
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
  });
  container.append(panel);

  function update(): void {
    const { city, routes, simulation, comparedTo, emptySince, overnight } = game.state;
    const now = summarize(simulation);
    const before = summarize(comparedTo.simulation);
    // Nothing to compare until the player's work on a line or the fare changes something.
    const hasChanged = simulation !== comparedTo.simulation;
    const budget = dailyBudget(simulation, routes);
    const oldProfit = dailyBudget(comparedTo.simulation, comparedTo.routes).profit;
    profit.textContent = `${signedDollars(budget.profit)} a day`;
    profit.dataset.tone = budget.profit < 0 ? 'bad' : 'same';
    const [fares, buses, funding] = budgetLines.map(([, amount]) => amount);
    fares.textContent = signedDollars(budget.fares);
    buses.textContent = signedDollars(-budget.buses);
    funding.textContent = signedDollars(budget.city);
    showChange(
      profitChange,
      hasChanged
        ? describeChange(Math.floor(oldProfit), Math.floor(budget.profit), 0, 'higher', '$')
        : null,
      true,
    );
    for (const { stat, value, suffix, note, change } of stats) {
      value.textContent = stat.value(now).toFixed(stat.decimals);
      suffix.textContent = stat.suffix(game);
      note.textContent = stat.note?.(now) ?? '';
      showChange(
        change,
        hasChanged
          ? describeChange(stat.value(before), stat.value(now), stat.decimals, stat.better)
          : null,
      );
    }

    const lotsLeft = city.lots.filter(({ use }) => use === 'parking').length;
    const lotsBuilt = city.lots.filter(({ wasParking }) => wasParking).length;
    parkingLots.textContent = String(lotsLeft);
    parkingTotal.textContent = ` of ${lotsLeft + lotsBuilt}`;
    parkingNote.textContent =
      emptySince.size > 0 ? `${emptySince.size} standing empty` : '';
    builtItem.hidden = overnight === null;
    if (overnight) {
      const { builtLotIds, newWorkers, newRiders } = overnight;
      built.textContent = count(builtLotIds.length, 'building', 'buildings');
      builtNote.textContent =
        `${count(newWorkers, 'new worker', 'new workers')}: ` +
        `${newRiders} by bus, ${newWorkers - newRiders} by car`;
    }
  }

  game.subscribe(update);
  update();

  return () => {
    clock.update();
    setText(balance, dollars(game.clock.balance));
    balance.dataset.tone = game.clock.balance < 0 ? 'bad' : 'same';
  };
}

function createItem(label: string, children: Node[]): HTMLElement {
  return element('div', { className: 'city-item' }, [
    element('span', { className: 'city-label', textContent: label }),
    ...children,
  ]);
}

/** In brackets when it follows another number on the same line. */
function showChange(target: HTMLElement, change: Change | null, isInline = false): void {
  const text = change?.text ?? '';
  target.textContent = text && isInline ? `(${text})` : text;
  target.dataset.tone = change?.tone ?? 'same';
}
