/**
 * The descent: a lander falling to a mark, with no drawing and no graphics card, so tests can fly whole drops.
 *
 * Every speed follows the height over the ground, so the controls feel the same at 10 km as at 10 cm: at any height the
 * lander can reach about twice that height to each side, and it always arrives gently.
 */
import { add, clamp, dot, flat, length, scale, sub, unit, type Vec3 } from './vec.ts';

/** What the ground is asked: metres from the middle of the world to the ground under a place, or NaN if not known yet. */
export type GroundAt = (place: Vec3) => number;

export interface Steering {
  /** Right and forward, -1 to 1, as seen along `heading`. */
  right: number;
  forward: number;
  /** 0 to 1: holds the lander up, and at full lifts it a little. Costs fuel. */
  thrust: number;
}

const FASTEST_FALL = 320;
const FASTEST_GLIDE = 420;
/** Metres a second down with no thrust. The last term is the speed of the touchdown. */
export const fallAt = (height: number): number => Math.min(FASTEST_FALL, Math.max(0, height) / 7 + 0.04);
/** Metres a second to the side, at most. */
export const glideAt = (height: number): number => Math.min(FASTEST_GLIDE, Math.max(0, height) * 0.3 + 0.03);

const LIFT = 1.4;             // full thrust undoes the fall and climbs at 0.4 of it
const BURN = 1 / 25;          // of the tank, a second at full thrust
const TOUCH = 0.002;          // metres: feet this near the ground are on it
const BURIED = 0.3;           // deeper than this is a hillside met from the side, not a landing

export class Descent {
  /** The lander's foot, metres from the middle of the world. */
  foot: Vec3;
  velocity: Vec3 = [0, 0, 0];
  /** Over the ground under the foot. */
  height = Infinity;
  fuel = 1;
  time = 0;
  landed = false;
  /** Metres a second, as it touched down. */
  touchdown = 0;
  /** The mark, as a direction from the middle of the world. */
  readonly mark: Vec3;

  constructor(foot: Vec3, mark: Vec3) {
    this.foot = [...foot];
    this.mark = unit(mark);
  }

  get up(): Vec3 { return unit(this.foot); }

  /** Along the ground from the foot to the mark: its direction and length are what is left to fly. */
  get offset(): Vec3 {
    const { up } = this, away = length(this.foot);
    return flat(sub(scale(this.mark, away), this.foot), up);
  }

  /** Metres from the mark, measured level. */
  get distance(): number { return length(this.offset); }

  step(seconds: number, steering: Steering, heading: Vec3, groundAt: GroundAt): void {
    if (this.landed) return;
    this.time += seconds;
    const up = this.up;
    const away = length(this.foot);
    const ground = groundAt(this.foot);
    if (!Number.isNaN(ground)) this.height = away - ground;
    const height = this.height;

    const thrust = this.fuel > 0 ? clamp(steering.thrust, 0, 1) : 0;
    this.fuel = Math.max(0, this.fuel - thrust * BURN * seconds);

    const ahead = unit(flat(heading, up));
    const right: Vec3 = [ahead[1] * up[2] - ahead[2] * up[1], ahead[2] * up[0] - ahead[0] * up[2], ahead[0] * up[1] - ahead[1] * up[0]];
    const push = Math.max(1, Math.hypot(steering.right, steering.forward));
    const glide = glideAt(height) / push;
    const level = add(scale(right, steering.right * glide), ahead, steering.forward * glide);
    const rise = height < -BURIED ? Math.min(200, -height * 6) : -fallAt(height) * (1 - LIFT * thrust);

    const now = dot(this.velocity, up);
    const drift = flat(this.velocity, up);
    // Quicker to answer near the ground, where a tenth of a second is most of a pebble.
    const answer = 1 - Math.exp(-seconds / clamp(height / 40, 0.15, 0.6));
    const next = add(drift, sub(level, drift), answer);
    // Too fast for this height is let go at once: high ground may come up under a fast glide.
    const speed = length(next), most = glideAt(height);
    const nextLevel = speed > most ? scale(next, most / speed) : next;
    const nextRise = Math.max(now + (rise - now) * answer, -fallAt(height) * 1.5);
    this.velocity = add(nextLevel, up, nextRise);
    this.foot = add(this.foot, this.velocity, seconds);

    const below = groundAt(this.foot);
    if (Number.isNaN(below)) return;
    this.height = length(this.foot) - below;
    if (this.height <= TOUCH && this.height > -BURIED && nextRise <= 0) {
      this.touchdown = Math.hypot(length(nextLevel), nextRise);
      this.foot = scale(unit(this.foot), below);
      this.height = 0;
      this.velocity = [0, 0, 0];
      this.landed = true;
    }
  }
}

/** Flies to the mark by itself, for tests and for `--autotest`: the same controls a player has. */
export function autopilot(descent: Descent, heading: Vec3): Steering {
  const { up, height } = descent;
  const ahead = unit(flat(heading, up));
  const right: Vec3 = [ahead[1] * up[2] - ahead[2] * up[1], ahead[2] * up[0] - ahead[0] * up[2], ahead[0] * up[1] - ahead[1] * up[0]];
  const wanted = scale(descent.offset, 1 / 0.8 / glideAt(height));
  const size = Math.max(1, length(wanted));
  return { right: dot(wanted, right) / size, forward: dot(wanted, ahead) / size, thrust: 0 };
}
