import './cityPanel.css';
import type { Game } from '../game/game';
import { dailyFares, summarize, type CitySummary } from '../simulation/summary';
import { describeChange, type Change } from './change';
import { createClockControls, setText } from './clockControls';
import { element } from './element';
import { dollars } from './format';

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
 * Shows the clock, how the city does at rush hour, and what the player's work on the current line
 * or fare has changed. Returns a function to call every frame, which keeps the time and money up to date.
 */
export function mountCityPanel(container: HTMLElement, game: Game): () => void {
  const balance = element('span', { className: 'city-value' });
  const income = element('span', { className: 'city-note' });
  const incomeChange = element('span', { className: 'city-change' });
  const clock = createClockControls(game);
  const stats = STATS.map((stat) => {
    const value = element('span');
    const suffix = element('span', { className: 'city-suffix', textContent: stat.suffix(game) });
    const note = element('span', { className: 'city-note' });
    const change = element('span', { className: 'city-change' });
    const root = createItem(stat.label, [
      element('span', { className: 'city-value' }, [value, suffix]),
      note,
      change,
    ]);
    return { stat, value, note, change, root };
  });
  const panel = element('section', { className: 'city-panel' }, [
    clock.root,
    createItem('Fares collected', [balance, income, incomeChange]),
    // These stay the same all day, so say which part of it they are about.
    element('h2', { textContent: 'At rush hour' }),
    ...stats.map(({ root }) => root),
  ]);
  panel.setAttribute('aria-label', 'City');
  // Otherwise pressing a focused button with Space would also pause.
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
  });
  container.append(panel);

  function update(): void {
    const { simulation, comparedTo } = game.state;
    const now = summarize(simulation);
    const before = summarize(comparedTo);
    // Nothing to compare until the player's work on a line or the fare changes something.
    const hasChanged = simulation !== comparedTo;
    const [oldIncome, newIncome] = [comparedTo, simulation].map((result) =>
      Math.floor(dailyFares(result)),
    );
    income.textContent = `+${dollars(newIncome)} a day`;
    showChange(
      incomeChange,
      hasChanged ? describeChange(oldIncome, newIncome, 0, 'higher', '$') : null,
    );
    for (const { stat, value, note, change } of stats) {
      value.textContent = stat.value(now).toFixed(stat.decimals);
      note.textContent = stat.note?.(now) ?? '';
      showChange(
        change,
        hasChanged
          ? describeChange(stat.value(before), stat.value(now), stat.decimals, stat.better)
          : null,
      );
    }
  }

  game.subscribe(update);
  update();

  return () => {
    clock.update();
    setText(balance, dollars(game.clock.balance));
  };
}

function createItem(label: string, children: Node[]): HTMLElement {
  return element('div', { className: 'city-item' }, [
    element('span', { className: 'city-label', textContent: label }),
    ...children,
  ]);
}

function showChange(target: HTMLElement, change: Change | null): void {
  target.textContent = change?.text ?? '';
  target.dataset.tone = change?.tone ?? 'same';
}
