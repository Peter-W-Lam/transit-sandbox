import type { Game } from '../game/game';
import { calendarDay, timeOfDay } from '../simulation/dayCycle';
import { element } from './element';
import { clockTime } from './format';

const ICONS = {
  pause: 'M3 2h3.5v12H3zM9.5 2H13v12H9.5z',
  play: 'M4 2l10 6-10 6z',
  fastForward: 'M1 2.5L8 8l-7 5.5zM8 2.5L15 8l-7 5.5z',
};

/** The time of day, with buttons to pause and fast-forward. Call `update` every frame. */
export function createClockControls(game: Game): { root: HTMLElement; update(): void } {
  const day = element('span', { className: 'city-label' });
  const time = element('span', { className: 'city-value' });
  const phase = element('span', { className: 'city-note' });
  const pause = createButton(() => game.setPaused(!game.state.isPaused));
  const fastForward = createButton(() => game.setFastForwarding(!game.state.isFastForwarding));
  setIcon(fastForward, 'fastForward', 'Fast-forward');

  function showState(): void {
    const { isPaused, isFastForwarding } = game.state;
    setIcon(pause, isPaused ? 'play' : 'pause', isPaused ? 'Play (Space)' : 'Pause (Space)');
    pause.setAttribute('aria-pressed', String(isPaused));
    fastForward.setAttribute('aria-pressed', String(isFastForwarding));
  }
  game.subscribe(showState);
  showState();

  return {
    root: element('div', { className: 'city-item' }, [
      day,
      time,
      phase,
      element('div', { className: 'clock-buttons' }, [pause, fastForward]),
    ]),
    update() {
      const { days } = game.clock;
      const now = timeOfDay(days);
      setText(day, `Day ${calendarDay(days)}`);
      setText(time, clockTime(now.hour));
      setText(phase, now.phase);
    },
  };
}

function createButton(onClick: () => void): HTMLButtonElement {
  const button = element('button', { type: 'button' });
  button.addEventListener('click', (event) => {
    onClick();
    // After a mouse click, Space should go back to pausing instead of pressing this again.
    if (event.detail > 0) button.blur();
  });
  return button;
}

function setIcon(button: HTMLButtonElement, icon: keyof typeof ICONS, label: string): void {
  button.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
  button.setAttribute('aria-label', label);
  button.title = label;
}

/** Leaves the page alone when nothing changed, since this runs every frame. */
export function setText(target: HTMLElement, text: string): void {
  if (target.textContent !== text) target.textContent = text;
}
