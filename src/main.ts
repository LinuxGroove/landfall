/** The game: opens the planet, runs drops and free flight, and shows the menus. The rules are in game/, mote in planet.ts. */
import { autopilot, Descent, type Steering } from './game/descent.ts';
import { dropFor, PRACTICE, START_HEIGHT, startOf, today, type Drop } from './game/drops.ts';
import { Eye } from './game/eye.ts';
import { Sounder } from './game/sounder.ts';
import { add, clamp, cross, length, scale, unit, type Vec3 } from './game/vec.ts';
import { Input, type Controls } from './input.ts';
import { Menu } from './menu.ts';
import { metres, Overlay } from './overlay.ts';
import { Planet, RADIUS } from './planet.ts';
import { Steady } from '../vendor/mote/src/steady.ts';

const options = new URLSearchParams(location.search);
/** `?auto`: fly the practice drop with nobody at the controls and leave a report, for `npm run autotest`. */
const auto = options.has('auto');

const LONGEST_LOAD = 45000;   // ms: a slow card starts with the ground it has
const WARM_UP = 24;           // frames drawn behind the loading screen, for shadows and skyline to settle
const LOAD_HEIGHT = 16000;    // metres over the planet's radius, above any mountain: from here the ground is found
const LEAST_CLEARANCE = 0.4;  // metres, in free flight

type Mode = 'loading' | 'title' | 'drop' | 'landed' | 'fly';

const view = document.getElementById('view') as HTMLCanvasElement;
const loading = document.getElementById('loading')!;
const loadingWords = document.getElementById('loading-words')!;
const hint = document.getElementById('hint')!;
const trouble = document.getElementById('trouble')!;
const input = new Input(view);
const overlay = new Overlay(document.getElementById('over') as HTMLCanvasElement);
const menu = new Menu();
const sounder = new Sounder(RADIUS);
const eye = new Eye();
const steady = new Steady();

const errors: string[] = [];
const complain = (message: string): void => { errors.push(message); trouble.textContent = message; trouble.hidden = false; };

/** What `--autotest` reads: see electron/main.cjs. */
interface Report { done: boolean; card: string; errors: string[]; loadSeconds: number; mode: Mode; height: number; result: object | null; frames: { height: number; ms: number; card: number }[] }
const report: Report = { done: false, card: '', errors, loadSeconds: 0, mode: 'loading', height: NaN, result: null, frames: [] };
(window as unknown as { landfall: Report }).landfall = report;

async function start(): Promise<void> {
  const planet = await Planet.open(view, complain, (words) => { loadingWords.textContent = words; });
  report.card = planet.gpu.card;
  planet.onSounding((from, heights) => sounder.hear(from, heights));

  let mode: Mode = 'loading';
  let paused = false;
  let drop: Drop = PRACTICE;
  let descent = new Descent(startOf(drop, RADIUS + LOAD_HEIGHT), drop.mark);
  let began = 0, warm = 0;
  /** Free flight, by its eye. */
  let flying: Vec3 = descent.foot, flown: Vec3 = [0, 0, 0];

  const load = (next: Drop): void => {
    drop = next;
    mode = 'loading';
    paused = false;
    menu.hide();
    loading.hidden = false;
    planet.adapting = false;
    descent = new Descent(startOf(drop, RADIUS + LOAD_HEIGHT), drop.mark);
    sounder.forget();
    planet.setSun(drop.mark, drop.hours);
    began = performance.now();
    warm = 0;
    eye.face(descent.foot, scale(drop.mark, RADIUS));
  };
  const play = (): void => {
    menu.hide();
    paused = false;
    if (input.device === 'keys' && !auto) input.lock();
  };
  const chooseDrop = (title: string, words: string): void => {
    paused = false;
    input.unlock();
    menu.show(title, words, [
      { label: 'Drop', does: () => { mode = 'drop'; play(); } },
      ...otherDrops(),
    ]);
  };
  const otherDrops = (): { label: string; does: () => void }[] => [
    { label: "Today's drop", does: () => load(today()) },
    { label: 'Practice valley', does: () => load(PRACTICE) },
    { label: 'Somewhere new', does: () => load(dropFor(String(Math.floor(Math.random() * 1e9)), 'Somewhere new')) },
    ...(navigator.userAgent.includes('Electron') ? [{ label: 'Quit', does: () => window.close() }] : []),
  ];
  const fly = (): void => {
    flying = add(descent.foot, descent.up, Eye.over(descent.height));
    flown = [0, 0, 0];
    mode = 'fly';
    play();
  };
  const pause = (): void => {
    paused = true;
    input.unlock();
    menu.show('Paused', drop.name, [
      { label: 'Carry on', does: play },
      { label: 'Start this drop again', does: () => load(drop) },
      ...(mode === 'fly' ? [] : [{ label: 'Fly freely from here', does: fly }]),
      ...otherDrops(),
    ]);
  };
  const landed = (): void => {
    mode = 'landed';
    const seconds = Math.round(descent.time);
    const result = { distance: descent.distance, touchdown: descent.touchdown, fuel: descent.fuel, seconds: descent.time };
    report.result = result;
    report.done = true;
    input.unlock();
    menu.show(`${metres(descent.distance)} from the mark`,
      `${Math.floor(seconds / 60)} min ${seconds % 60} s, ${Math.round(descent.fuel * 100)} % fuel left`, [
        { label: 'Drop again', does: () => load(drop) },
        { label: 'Look around', does: fly },
        ...otherDrops(),
      ]);
  };

  /** One frame behind the loading screen. The lander is held still until the ground below is known. */
  const loadStep = (seconds: number): void => {
    const mark = sounder.markAt(drop.mark), ground = sounder.groundAt(descent.foot);
    const known = mark && !Number.isNaN(ground);
    if (known) {
      // Now that the ground is known, up or down to where the drop starts. Finer ground moves it a little.
      const radius = Math.max(length(mark), ground) + START_HEIGHT;
      descent.foot = scale(unit(descent.foot), radius);
      descent.height = radius - ground;
      eye.face(descent.foot, mark);
    }
    const window_ = add(descent.foot, descent.up, Eye.over(START_HEIGHT));
    const moving = { velocity: [0, 0, 0] as Vec3, swing: [0, 0, 0] as Vec3, height: descent.height, question: sounder.ask(descent.foot, [0, 0, 0], drop.mark) };
    const spent = performance.now() - began;
    if (warm === 0 && !((known && planet.settled === 1 && spent > 500) || spent > LONGEST_LOAD)) {
      planet.build(eye.view(window_), moving);
      loadingWords.textContent = `Making the ground, ${Math.floor(planet.settled * 100)} %`;
      return;
    }
    planet.hurry(true);
    planet.draw(eye.view(window_), moving, seconds);
    if (++warm < WARM_UP) return;
    planet.hurry(false);
    planet.adapting = true;
    loading.hidden = true;
    if (!known) complain('The graphics card never said where the ground is.');
    report.loadSeconds = spent / 1000;
    mode = 'title';
    if (auto) { mode = 'drop'; play(); } else chooseDrop('Landfall', `${drop.name}. Fall from ${START_HEIGHT / 1000} km and land on the mark.`);
  };

  const flyStep = (seconds: number, controls: Controls, clearance: number): void => {
    const up = unit(flying), { ahead, right } = eye.view(flying);
    const fast = clamp(clearance * 0.8 + 0.4, 0.4, 8000);
    let want = add(add(scale(right, controls.steer[0]), ahead, controls.steer[1]), up, controls.thrust - controls.sink);
    want = scale(want, fast / Math.max(1, length(want)));
    flown = add(flown, add(want, flown, -1), 1 - Math.exp(-seconds * 5));
    flying = add(flying, flown, seconds);
    const ground = sounder.groundAt(flying);
    if (!Number.isNaN(ground)) {
      const least = ground + LEAST_CLEARANCE, away = length(flying);
      if (away < least) flying = scale(unit(flying), away + (least - away) * (1 - Math.exp(-seconds * 12)));
    }
  };

  let last = performance.now();
  let finished: Promise<unknown> = Promise.resolve();
  const loop = (now: number): void => {
    const waited = Math.max(0, now - last), gap = Math.min(0.1, waited / 1000), seconds = steady.next(gap);
    last = now;
    const controls = input.read(seconds);

    if (mode === 'loading') {
      loadStep(gap);
      overlay.draw(null, planet.cardMs, planet.size);
      input.settle();
      // Not at the screen's pace: the card gets the next step as soon as it has done the one before the last.
      const before = finished;
      finished = planet.gpu.device.queue.onSubmittedWorkDone();
      void before.then(() => loop(performance.now()));
      return;
    }

    if (input.take('graph')) overlay.graph = !overlay.graph;
    if (menu.open) {
      if (paused && (input.take('pause') || input.take('back'))) play();
      menu.step(input);
    } else if (input.take('pause')) pause();

    const still = paused || menu.open;
    const mark = sounder.markAt(drop.mark);
    let place = mode === 'fly' ? flying : add(descent.foot, descent.up, Eye.over(descent.height));
    if (!still && input.take('point')) eye.tracking = true;
    const target = mark ?? scale(drop.mark, RADIUS);
    eye.step(seconds, place, still ? [0, 0] : controls.look, !still && controls.zoom, paused ? null : target);
    if (mode === 'drop' && !still) {
      const steering: Steering = auto ? autopilot(descent, eye.heading) : { right: controls.steer[0], forward: controls.steer[1], thrust: controls.thrust };
      // In short steps, so a slow frame near the ground flies like a quick one.
      const steps = Math.max(1, Math.ceil(seconds / 0.01));
      for (let i = 0; i < steps; i++) descent.step(seconds / steps, steering, eye.heading, sounder.groundAt);
      place = add(descent.foot, descent.up, Eye.over(descent.height));
      if (descent.landed) landed();
    } else if (mode === 'fly' && !still) {
      const ground = sounder.groundAt(flying);
      flyStep(seconds, controls, Number.isNaN(ground) ? 1000 : length(flying) - ground);
      place = flying;
    }

    const below = sounder.groundAt(place);
    const clearance = Number.isNaN(below) ? descent.height : length(place) - below;
    const velocity: Vec3 = still ? [0, 0, 0] : mode === 'fly' ? flown : descent.velocity;
    const shot = eye.view(place);
    planet.draw(shot, { velocity, swing: [...eye.swing], height: Math.max(0.1, clearance), question: sounder.ask(mode === 'fly' ? flying : descent.foot, velocity, drop.mark) }, gap);
    const dropping = mode !== 'fly';
    overlay.hearFrame(waited);
    overlay.draw({
      view: shot, mark, distance: dropping ? descent.distance : mark ? length(cross(unit(flying), drop.mark)) * RADIUS : 0,
      foot: dropping && !Number.isNaN(below) ? scale(descent.up, below) : null,
      height: dropping ? descent.height : clearance, fuel: dropping ? descent.fuel : null, zoomed: controls.zoom,
    }, planet.cardMs, planet.size);
    hint.textContent = still ? '' : words(mode);
    report.mode = mode;
    report.height = dropping ? descent.height : clearance;
    if (auto && mode === 'drop') report.frames.push({ height: descent.height, ms: waited, card: planet.cardMs });
    input.settle();
    requestAnimationFrame(loop);
  };
  const words = (now: Mode): string => {
    const pad = input.device === 'pad';
    if (now === 'fly') return pad ? 'Left stick: fly   Right stick: look   A: up   B: down   Y: face the mark   Start: menu' : 'WASD: fly   Mouse: look   Space: up   C: down   F: face the mark   Esc: menu';
    return pad ? 'Left stick: steer   A: thrust   X: zoom   Right stick: look   Y: face the mark   Start: menu' : 'WASD: steer   Space: thrust   Shift: zoom   Mouse: look   F: face the mark   Esc: menu';
  };
  view.addEventListener('click', () => { if (!menu.open && mode !== 'loading' && !input.locked) input.lock(); });
  addEventListener('blur', () => { if (!auto && !menu.open && (mode === 'drop' || mode === 'fly')) pause(); });

  load(options.has('seed') ? dropFor(options.get('seed')!) : PRACTICE);
  loop(last);
}

start().catch((error: unknown) => {
  loading.hidden = true;
  complain(error instanceof Error ? error.message : String(error));
  report.done = true;
});
