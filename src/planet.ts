/**
 * mote.gs as the game uses it: the planet, the sun and the picture. This is the only file that knows mote, so a phone build
 * with another renderer has one thing to replace.
 */
import { openGpu, type Gpu } from '../vendor/mote/src/gpu/device.ts';
import { Renderer } from '../vendor/mote/src/gpu/frame.ts';
import { Governor } from '../vendor/mote/src/gpu/governor.ts';
import { Pace } from '../vendor/mote/src/pace.ts';
import { compiling } from '../vendor/mote/src/gpu/programs.ts';
import { Day } from '../vendor/mote/src/world/day.ts';
import { buildGround, largestRoom, MOST_FAMILIES, RADIUS, ROOM_SHARE, roomOf, type Ground } from '../vendor/mote/src/world/ground.ts';
import { lookingSoon } from '../vendor/mote/src/world/looking.ts';
import type { EyeView } from './game/eye.ts';
import type { Question } from './game/sounder.ts';
import { add, length, scale, type Vec3 } from './game/vec.ts';

export { RADIUS };

/** What the picture needs to know beside the view. */
export interface Moving { velocity: Vec3; swing: Vec3; height: number; question: Question }

export class Planet {
  readonly gpu: Gpu;
  private readonly renderer: Renderer;
  private readonly ground: Ground;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: GPUCanvasContext;
  private readonly governor = new Governor(MOST_FAMILIES);
  private pace = new Pace();
  private rested = 0;
  /** Milliseconds the graphics card took for the last frame it told of. */
  cardMs = 0;
  /** Whether the number of lines may follow the card. Not before the first drop starts. */
  adapting = false;

  static async open(canvas: HTMLCanvasElement, onError: (message: string) => void, onStep: (words: string) => void): Promise<Planet> {
    const gpu = await openGpu(onError);
    const context = canvas.getContext('webgpu');
    if (!context) throw new Error('The browser would not draw WebGPU on this page.');
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device: gpu.device, format, alphaMode: 'opaque' });
    const renderer = new Renderer(gpu, format);
    const telling = setInterval(() => onStep(`Preparing ${gpu.card}, ${compiling.made} shaders`), 200);
    try {
      const wanted = Number(new URLSearchParams(location.search).get('room')) || ROOM_SHARE;
      const share = Math.min(wanted, largestRoom(gpu.device.limits));
      const frame = renderer.prepare(false);
      const [ground] = await Promise.all([buildGround(gpu, roomOf(share)), renderer.prepare(true), frame]);
      await renderer.setScene(ground);
      return new Planet(gpu, renderer, ground, canvas, context);
    } finally { clearInterval(telling); }
  }

  private constructor(gpu: Gpu, renderer: Renderer, ground: Ground, canvas: HTMLCanvasElement, context: GPUCanvasContext) {
    this.gpu = gpu;
    this.renderer = renderer;
    this.ground = ground;
    this.canvas = canvas;
    this.context = context;
    renderer.round = true;
    renderer.timer.onWhole = (ms) => {
      this.cardMs = ms;
      const making = renderer.watch ? renderer.timer.mean.get('build') : undefined;
      this.governor.hear(ms, MOST_FAMILIES, ground.stats.waiting > 0, renderer.drawn.late / Math.max(1, renderer.drawn.pages), making);
      renderer.share = this.governor.families / MOST_FAMILIES;
      if (this.adapting && this.pace.hear(this.governor.rest)) this.fit();
    };
    new ResizeObserver(() => this.fit()).observe(canvas);
    this.fit();
  }

  /** Hears what the 25 rays down found. */
  onSounding(hear: (from: Question, heights: Float32Array) => void): void {
    this.renderer.onFeet = (from, heights) => hear(from, heights);
  }

  setSun(place: Vec3, hours: number): void { this.renderer.look.sun = new Day(place, hours).sun; }

  /** How much of the ground in view is fine enough, 0 to 1, a few frames late. */
  get settled(): number {
    const { pages, late } = this.renderer.drawn;
    return pages === 0 ? 0 : late <= pages * 0.002 ? 1 : Math.min(0.99, 1 - late / pages);
  }

  get size(): string { return `${this.renderer.width} x ${this.renderer.height}`; }

  /** Makes ground without a picture, behind the loading screen: much quicker than drawing it. */
  build(view: EyeView, moving: Moving): void {
    this.tell(view, moving, 0);
    this.renderer.buildStep(view);
  }

  /** Draws every shadow and skyline chart over again while on, for the last frames before the loading screen goes. */
  hurry(on: boolean): void { this.renderer.charts.hurry = on ? 99 : 0; }

  draw(view: EyeView, moving: Moving, seconds: number): void {
    this.governor.tick(seconds * 1000);
    this.tell(view, moving, seconds);
    // Passes are timed one by one only until the governor knows what making ground costs on this card.
    this.renderer.watch = !this.governor.learned && this.ground.stats.waiting > 0;
    this.renderer.frame(view, this.context.getCurrentTexture().createView());
  }

  private tell(view: EyeView, { velocity, swing, height, question }: Moving, seconds: number): void {
    const { renderer } = this;
    renderer.feet = question;
    renderer.deep = Math.max(0.1, Number.isFinite(height) ? height : 100);
    renderer.speed = [...velocity];
    const busy = length(velocity) > 0.02 * Math.min(1, Math.max(0.1, height)) || length(swing) > 0.01;
    this.rested = busy ? 0 : this.rested + seconds;
    renderer.moving = this.rested < 0.25;
    // Where the eye is about to be, but never under the ground it flies over.
    const soon = add(view.eye, velocity, 0.35), least = length(view.eye) - height * 0.9;
    renderer.soon = { eye: length(soon) < least ? scale(soon, least / length(soon)) : soon, ahead: lookingSoon(view.ahead, swing) };
  }

  private fit(): void {
    const { canvas, renderer } = this, ratio = devicePixelRatio || 1;
    canvas.width = Math.max(8, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(8, Math.round(canvas.clientHeight * ratio));
    const lines = Math.max(8, Math.round(canvas.height * this.pace.share));
    renderer.resize(Math.max(8, Math.round(lines * canvas.width / canvas.height)), lines, canvas.width, canvas.height);
  }
}
