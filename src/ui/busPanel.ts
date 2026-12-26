import './busPanel.css';
import type { BusRoute } from '../city/types';
import { costOfLine, dailyLineProfit } from '../game/budget';
import type { Game } from '../game/game';
import { countRiders, dailyFares } from '../simulation/summary';
import {
  BUS_DOLLARS,
  BUS_DOLLARS_PER_DAY,
  FARE_DOLLARS,
  STOP_DOLLARS,
} from '../simulation/tuning';
import type { SimulationResult } from '../simulation/types';
import { isComplete } from '../tools/bus/lineShape';
import { BUS_COUNT, type BusTool } from '../tools/busTool';
import { element } from './element';
import { count, dollars, fareText, signedDollars } from './format';

/**
 * Lists every bus line, and holds the fare and the controls for drawing and editing lines.
 * Returns a function to call every frame, since what the player can afford changes with time.
 */
export function mountBusPanel(container: HTMLElement, game: Game, busTool: BusTool): () => void {
  const list = element('ul', { className: 'bus-lines' });
  const newLineButton = button('New line', () => busTool.startLine(), 'primary');
  const fare = createFareControl(game);
  const details = element('div', { className: 'bus-details' });
  const panel = element('section', { className: 'bus-panel' }, [
    element('h2', { textContent: 'Bus lines' }),
    list,
    newLineButton,
    fare.root,
    details,
  ]);
  panel.setAttribute('aria-label', 'Bus lines');
  // Otherwise pressing a focused button would also finish or close the line on the map.
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
  });
  container.append(panel);

  const draftControls = createDraftControls(game, busTool);
  const editControls = createEditControls(game, busTool);
  /** Changes with the lines and with the fare. */
  let shownSimulation: SimulationResult | null = null;
  let shownRouteId: number | null = null;
  let shownControls: Controls | null = null;

  function update(): void {
    const { routes, simulation, activeTool } = game.state;
    const work = activeTool === 'bus' ? busTool.work : null;
    const editedId = work?.kind === 'edit' ? work.route.id : null;

    const controls = work && (work.kind === 'draft' ? draftControls : editControls);
    if (controls !== shownControls || editedId !== shownRouteId) controls?.open?.();
    if (simulation !== shownSimulation || editedId !== shownRouteId) {
      list.replaceChildren(
        ...(routes.length > 0
          ? routes.map((route) =>
              createLineItem(route, simulation, route.id === editedId, busTool),
            )
          : [element('li', { className: 'bus-empty', textContent: 'No lines yet.' })]),
      );
    }

    shownSimulation = simulation;
    shownRouteId = editedId;

    newLineButton.hidden = work?.kind === 'draft';
    details.hidden = controls === null;
    if (controls && controls !== shownControls) details.replaceChildren(controls.root);
    shownControls = controls;
    controls?.update();
    fare.update();
  }

  game.subscribe(update);
  busTool.subscribe(update);
  update();

  let shownBalance = NaN;
  return () => {
    const balance = Math.floor(game.clock.balance);
    if (balance === shownBalance) return;
    shownBalance = balance;
    shownControls?.update();
  };
}

interface Controls {
  root: HTMLElement;
  /** Called when the controls appear, or move on to a different line. */
  open?(): void;
  update(): void;
}

function createLineItem(
  route: BusRoute,
  simulation: SimulationResult,
  isEdited: boolean,
  busTool: BusTool,
): HTMLElement {
  const riders = countRiders(simulation, route.id);
  const profit = dailyLineProfit(simulation, route);
  const swatch = element('span', { className: 'bus-swatch' });
  swatch.style.background = route.color;
  const item = button('', () => busTool.editLine(route.id), 'bus-line');
  item.setAttribute('aria-pressed', String(isEdited));
  item.append(
    swatch,
    element('span', { className: 'bus-line-name', textContent: lineName(route) }),
    element('span', { className: 'bus-line-facts' }, [
      new Text(`${count(riders, 'rider', 'riders')} · `),
      element('span', {
        className: profit < 0 ? 'bus-loss' : '',
        textContent: `${signedDollars(profit)}/day`,
      }),
    ]),
  );
  return element('li', {}, [item]);
}

/** One fare for every line. */
function createFareControl(game: Game): { root: HTMLElement; update(): void } {
  const fare = element('output');
  const changeFare = (change: number) => game.setFare(game.state.fare + change);
  const lower = button('−', () => changeFare(-FARE_DOLLARS.step));
  lower.setAttribute('aria-label', 'Lower fare');
  const higher = button('+', () => changeFare(FARE_DOLLARS.step));
  higher.setAttribute('aria-label', 'Higher fare');

  return {
    root: element('div', { className: 'bus-count bus-fare' }, [
      element('span', { textContent: 'Fare, all lines' }),
      lower,
      fare,
      higher,
    ]),
    update() {
      fare.textContent = fareText(game.state.fare);
      lower.disabled = game.state.fare <= FARE_DOLLARS.min;
      higher.disabled = game.state.fare >= FARE_DOLLARS.max;
    },
  };
}

function createDraftControls(game: Game, busTool: BusTool): Controls {
  const hint = element('p', { className: 'bus-hint' });
  const price = element('p', { className: 'bus-price' });
  const shortfall = element('p', { className: 'bus-loss' });
  const undo = button('Undo', () => busTool.undo());
  const finish = button('Finish', () => busTool.finishLine(), 'primary');
  const root = element('div', {}, [
    element('h3', { textContent: 'New line' }),
    hint,
    price,
    shortfall,
    element('div', { className: 'bus-actions' }, [
      undo,
      button('Cancel', () => busTool.close()),
      finish,
    ]),
  ]);

  return {
    root,
    update() {
      const { work } = busTool;
      if (work.kind !== 'draft') return;
      const { length } = work.line.intersectionIds;
      hint.textContent =
        length === 0
          ? `Click an intersection to start the line. Each stop costs ${dollars(STOP_DOLLARS)}.`
          : length === 1
            ? 'Click another intersection to run the line there.'
            : 'Keep clicking to go further. Click along the line to add or remove a stop. Click the end again to finish.';
      const { stopIds } = work.line;
      const busCount = BUS_COUNT.default;
      const cost = costOfLine({ stopIds, busCount });
      const isPriced = isComplete(work.line);
      const stops = `${count(stopIds.length, 'stop', 'stops')} ${dollars(stopIds.length * STOP_DOLLARS)}`;
      const buses = `${count(busCount, 'bus', 'buses')} ${dollars(busCount * BUS_DOLLARS)}`;
      price.textContent = `${stops} + ${buses} = ${dollars(cost)}`;
      price.hidden = !isPriced;
      showShortfall(shortfall, game, isPriced ? cost : 0);
      undo.disabled = !busTool.canUndo;
      finish.disabled = !isPriced || !game.canAfford(cost);
    },
  };
}

/** Says how much money is missing, or hides when there is enough. */
function showShortfall(target: HTMLElement, game: Game, cost: number): void {
  target.hidden = game.canAfford(cost);
  target.textContent = `You're ${dollars(Math.ceil(cost - game.clock.balance))} short.`;
}

function createEditControls(game: Game, busTool: BusTool): Controls {
  const title = element('h3');
  const facts = element('p', { className: 'bus-line-facts' });
  const refund = element('p', { className: 'bus-hint' });
  const busCount = element('output');
  const changeBusCount = (change: number) => {
    if (busTool.work.kind === 'edit') busTool.setBusCount(busTool.work.route.busCount + change);
  };
  const fewer = button('−', () => changeBusCount(-1));
  fewer.setAttribute('aria-label', 'Fewer buses');
  const more = button('+', () => changeBusCount(1));
  more.setAttribute('aria-label', 'More buses');

  const undo = button('Undo', () => busTool.undo());
  const askToDelete = button('Delete', () => setConfirming(true));
  const confirmDelete = button('Delete line', () => busTool.deleteLine(), 'danger');
  const keep = button('Keep', () => setConfirming(false));
  const done = button('Done', () => busTool.close(), 'primary');

  /** Deleting can't be undone, so it takes a second click. */
  function setConfirming(isConfirming: boolean): void {
    for (const control of [confirmDelete, keep, refund]) control.hidden = !isConfirming;
    for (const control of [undo, askToDelete, done]) control.hidden = isConfirming;
  }

  const root = element('div', {}, [
    title,
    facts,
    element('p', {
      className: 'bus-hint',
      textContent:
        'Click off the line to extend or reroute it. Click along it to add or remove a stop. Click an end to shorten it. Removed stops aren’t refunded.',
    }),
    element('div', { className: 'bus-count' }, [
      element('span', { textContent: 'Buses' }),
      fewer,
      busCount,
      more,
    ]),
    element('p', {
      className: 'bus-hint',
      textContent: `${dollars(BUS_DOLLARS)} each, refunded if you remove it, plus ${dollars(BUS_DOLLARS_PER_DAY)} a day to run.`,
    }),
    refund,
    element('div', { className: 'bus-actions' }, [undo, askToDelete, done, keep, confirmDelete]),
  ]);

  return {
    root,
    open: () => setConfirming(false),
    update() {
      const { work } = busTool;
      if (work.kind !== 'edit') return;
      const { route } = work;
      title.textContent = lineName(route);
      const fares = dollars(dailyFares(game.state.simulation, route.id));
      const running = dollars(route.busCount * BUS_DOLLARS_PER_DAY);
      const stops = count(route.stopIds.length, 'stop', 'stops');
      facts.textContent = `${stops} · ${fares} fares − ${running} buses`;
      refund.textContent = `You get ${dollars(route.busCount * BUS_DOLLARS)} back for its buses.`;
      busCount.textContent =String(route.busCount);
      fewer.disabled = route.busCount <= BUS_COUNT.min;
      more.disabled = route.busCount >= BUS_COUNT.max || !game.canAfford(BUS_DOLLARS);
      undo.disabled = !busTool.canUndo;
    },
  };
}

function lineName(route: BusRoute): string {
  return `Line ${route.id}`;
}

function button(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const created = element('button', { type: 'button', textContent: label, className });
  created.addEventListener('click', onClick);
  return created;
}
