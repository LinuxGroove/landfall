/**
 * One set of controls for keyboard, mouse and gamepad. The game reads `read()` once a frame and never a key or a button
 * itself, so every action works on all of them.
 */
export interface Controls {
  /** Right and forward, -1 to 1. */
  steer: [number, number];
  /** Turn right and down, radians in this frame. */
  look: [number, number];
  thrust: number;
  /** Free flight only: sink. */
  sink: number;
  zoom: boolean;
}

/** Things that happen once, when pressed. */
export type Press = 'point' | 'pause' | 'graph' | 'up' | 'down' | 'accept' | 'back';

const KEY_PRESS: Readonly<Record<string, readonly Press[]>> = {
  KeyF: ['point'], Escape: ['pause', 'back'], F3: ['graph'], ArrowUp: ['up'], KeyW: ['up'], ArrowDown: ['down'], KeyS: ['down'],
  Enter: ['accept'], Space: ['accept'],
};
// Standard mapping: 0 A, 1 B, 2 X, 3 Y, 6 and 7 the triggers, 8 Select, 9 Start, 12 and 13 the d-pad.
const PAD_PRESS: Readonly<Record<number, readonly Press[]>> = {
  0: ['accept'], 1: ['back'], 3: ['point'], 8: ['graph'], 9: ['pause'], 12: ['up'], 13: ['down'],
};
const DEAD = 0.14;
const TURN = 1.9;             // radians a second with the right stick pushed fully
const MOUSE = 0.0021;         // radians for a pixel

export class Input {
  /** What was used last, for the hints on the screen. */
  device: 'keys' | 'pad' = 'keys';
  private readonly held = new Set<string>();
  private readonly presses = new Set<Press>();
  private readonly padHeld = new Map<string, boolean>();
  private mouse: [number, number] = [0, 0];
  private button = false;
  private readonly canvas: HTMLElement;

  constructor(canvas: HTMLElement) {
    this.canvas = canvas;
    addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'Space' || event.code.startsWith('Arrow') || event.code === 'F3') event.preventDefault();
      this.device = 'keys';
      this.held.add(event.code);
      if (!event.repeat) for (const press of KEY_PRESS[event.code] ?? []) this.presses.add(press);
    });
    addEventListener('keyup', (event) => this.held.delete(event.code));
    addEventListener('blur', () => { this.held.clear(); this.button = false; });
    addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.mouse[0] += event.movementX;
      this.mouse[1] += event.movementY;
    });
    canvas.addEventListener('mousedown', (event) => { if (event.button === 0 && this.locked) this.button = true; });
    addEventListener('mouseup', (event) => { if (event.button === 0) this.button = false; });
    // Escape frees the mouse before the page hears of the key, so losing it is the pause.
    document.addEventListener('pointerlockchange', () => { if (!this.locked && this.wasLocked) this.presses.add('pause'); this.wasLocked = this.locked; });
  }
  private wasLocked = false;

  get locked(): boolean { return document.pointerLockElement === this.canvas; }
  lock(): void { void Promise.resolve(this.canvas.requestPointerLock()).catch(() => undefined); }
  unlock(): void { this.wasLocked = false; if (this.locked) document.exitPointerLock(); }

  /** Whether it was pressed since the last frame. Asking takes it. */
  take(press: Press): boolean { return this.presses.delete(press); }

  /** The controls for this frame. */
  read(seconds: number): Controls {
    const pad = [...navigator.getGamepads()].find((p) => p?.connected && p.mapping === 'standard') ?? null;
    const key = (...codes: string[]): number => (codes.some((c) => this.held.has(c)) ? 1 : 0);
    const stick = (x: number, y: number): [number, number] => {
      const a = pad?.axes[x] ?? 0, b = pad?.axes[y] ?? 0, far = Math.hypot(a, b);
      if (far < DEAD) return [0, 0];
      this.device = 'pad';
      // From nothing at the edge of the dead zone to all of it, and gentler in the middle.
      const strength = Math.min(1, (far - DEAD) / (1 - DEAD)) ** 1.5;
      return [a / far * strength, b / far * strength];
    };
    pad?.buttons.forEach((button, i) => this.edge(`b${i}`, button.pressed, PAD_PRESS[i] ?? []));
    const [left, right] = [stick(0, 1), stick(2, 3)];
    this.edge('stick up', left[1] < -0.5, ['up']);
    this.edge('stick down', left[1] > 0.5, ['down']);
    const held = (i: number): number => pad?.buttons[i]?.value ?? 0;
    const look: [number, number] = [this.mouse[0] * MOUSE + right[0] * TURN * seconds, this.mouse[1] * MOUSE + right[1] * TURN * seconds];
    this.mouse = [0, 0];
    return {
      steer: [key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') + left[0], key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown') - left[1]],
      look,
      thrust: Math.max(key('Space'), this.button ? 1 : 0, held(0), held(7)),
      sink: Math.max(key('KeyC'), held(1), held(6)),
      zoom: key('KeyZ', 'ShiftLeft') > 0 || held(2) > 0.5,
    };
  }

  private edge(name: string, down: boolean, presses: readonly Press[]): void {
    if (down && !this.padHeld.get(name)) {
      this.device = 'pad';
      for (const press of presses) this.presses.add(press);
    }
    this.padHeld.set(name, down);
  }

  /** Forgets presses nobody took, at the end of a frame. */
  settle(): void { this.presses.clear(); }
}
