/**
 * How far down the ground is. It exists only on the graphics card, so the card is asked with 25 rays a frame and answers a
 * few frames later (mote's feet.wgsl). Rock doesn't move: an answer still holds for its place when it comes.
 * Questions go to the ground under the lander and, one frame in four, to the mark.
 */
import { add, cross, dot, length, scale, sub, unit, type Vec3 } from './vec.ts';

/** As mote's `Feet`: rays down from `at`. */
export interface Question { at: Vec3; down: Vec3 }

const SIDE = 5;               // rays along each side of the square, as in feet.wgsl
const STEP = 0.25;            // metres between them
const NOTHING = 1e8;          // a ray that began in rock answers more than this
const HIGHEST = 16000;        // metres over the planet's radius: no ground is higher

interface Answer { at: Vec3; side: Vec3; other: Vec3; heights: Float32Array }

/** Keeps one place's last answer, and how high over it to ask from. */
class Spot {
  answer: Answer | null = null;
  lift = 2;

  hear(from: Question, heights: Float32Array): void {
    // Every ray began in rock: ask from higher up.
    if (!heights.some((h, i) => i < SIDE * SIDE && Math.abs(h) < NOTHING)) {
      this.lift = Math.min(HIGHEST, this.lift * 4);
      return;
    }
    this.lift = Math.max(2, this.lift / 2);
    const { down } = from;
    const side = unit(cross(down, Math.abs(down[0]) > 0.8 ? [0, 1, 0] : [1, 0, 0]));
    this.answer = { at: from.at, side, other: cross(down, side), heights: heights.slice(0, SIDE * SIDE) };
  }

  radiusAt(place: Vec3): number {
    if (!this.answer) return NaN;
    const { at, side, other, heights } = this.answer;
    const off = sub(place, at);
    const most = SIDE - 1.001;
    const u = Math.min(most, Math.max(0, dot(off, side) / STEP + 2)), v = Math.min(most, Math.max(0, dot(off, other) / STEP + 2));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    let sum = 0, weight = 0;
    for (const [p, q, w] of [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]] as const) {
      const h = heights[q * SIDE + p]!;
      if (Math.abs(h) < NOTHING) { sum += h * (w + 1e-6); weight += w + 1e-6; }
    }
    return weight > 0 ? length(at) + sum / weight : NaN;
  }
}

export class Sounder {
  private readonly radius: number;
  private under = new Spot();
  private mark = new Spot();
  private asked = new Map<object, Spot>();
  private turn = 0;

  constructor(radius: number) { this.radius = radius; }

  /** Somewhere else now: old answers say nothing about it, and answers still on their way are dropped. */
  forget(): void {
    this.under = new Spot();
    this.mark = new Spot();
    this.asked.clear();
  }

  /** The next question. `lead`: seconds until its answer is of use. */
  ask(foot: Vec3, velocity: Vec3, mark: Vec3, lead = 0.05): Question {
    const forMark = this.turn++ % 4 === 0;
    const spot = forMark ? this.mark : this.under;
    const from = forMark ? this.above(mark, spot) : add(add(foot, velocity, lead), unit(foot), spot.lift);
    const question: Question = { at: from, down: scale(unit(from), -1) };
    this.asked.set(question, spot);
    if (this.asked.size > 60) this.asked.delete(this.asked.keys().next().value!);
    return question;
  }

  private above(mark: Vec3, spot: Spot): Vec3 {
    const known = spot.radiusAt(scale(mark, this.radius));
    return scale(mark, Number.isNaN(known) ? this.radius + HIGHEST : known + spot.lift);
  }

  hear(from: Question, heights: Float32Array): void {
    const spot = this.asked.get(from);
    if (!spot) return;
    this.asked.delete(from);
    spot.hear(from, heights);
  }

  /** Metres from the middle of the world to the ground under the lander. NaN until the card has answered. */
  readonly groundAt = (place: Vec3): number => this.under.radiusAt(place);

  /** Where the mark lies on the ground. It settles as finer ground comes in. */
  markAt(mark: Vec3): Vec3 | null {
    const radius = this.mark.radiusAt(scale(mark, this.radius));
    return Number.isNaN(radius) ? null : scale(mark, radius);
  }
}
