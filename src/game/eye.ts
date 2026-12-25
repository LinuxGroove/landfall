/**
 * The lander's window. The horizon stays level and nothing shakes. It keeps the mark in view by itself until the player
 * looks elsewhere; Point at the mark gives it back.
 */
import { add, clamp, cross, dot, flat, length, scale, someWay, sub, unit, type Vec3 } from './vec.ts';

export interface EyeView { eye: Vec3; right: Vec3; up: Vec3; ahead: Vec3; fov: number }

const STEEPEST = 1.5;
const FOV = Math.PI / 3;
const ZOOMED = Math.PI / 9;

export class Eye {
  heading: Vec3 = [0, 0, 1];
  pitch = -0.5;
  fov = FOV;
  tracking = true;
  /** Of the gaze, a second: mote makes the ground ahead of a turn first. */
  readonly swing: Vec3 = [0, 0, 0];
  private last: Vec3 | null = null;

  /** Straight at a place, at once. */
  face(from: Vec3, to: Vec3): void {
    const up = unit(from), way = sub(to, from), level = flat(way, up);
    this.heading = length(level) > 1e-6 ? unit(level) : someWay(up);
    this.pitch = clamp(Math.atan2(dot(way, up), length(level)), -STEEPEST, STEEPEST);
    this.tracking = true;
    this.last = null;
  }

  /** Metres of the window over the lander's foot: it kneels as the ground comes near. */
  static over(height: number): number { return 0.45 + 1.25 * clamp((height - 0.5) / 20, 0, 1); }

  step(seconds: number, eye: Vec3, look: readonly [number, number], zoom: boolean, target: Vec3 | null): void {
    const up = unit(eye);
    const kept = flat(this.heading, up);
    this.heading = length(kept) > 1e-6 ? unit(kept) : someWay(up);
    if (look[0] !== 0 || look[1] !== 0) {
      this.tracking = false;
      // Zoomed in, the same push turns less.
      const slow = this.fov / FOV;
      this.yaw(look[0] * slow, up);
      this.pitch = clamp(this.pitch - look[1] * slow, -STEEPEST, STEEPEST);
    } else if (this.tracking && target) {
      const way = sub(target, eye), level = flat(way, up), high = dot(way, up), out = length(level);
      const follow = 1 - Math.exp(-seconds * 3);
      this.pitch += (clamp(Math.atan2(high, out), -STEEPEST, STEEPEST) - this.pitch) * follow;
      // Right over the mark its bearing means nothing, and following it would spin the view.
      const trust = clamp(out / (Math.abs(high) * 0.25 + 1e-6) - 0.2, 0, 1);
      if (trust > 0) {
        const right = cross(this.heading, up);
        this.yaw(Math.atan2(dot(level, right), dot(level, this.heading)) * follow * trust, up);
      }
    }
    this.fov += ((zoom ? ZOOMED : FOV) - this.fov) * (1 - Math.exp(-seconds * 8));
    const { ahead } = this.view(eye);
    if (this.last && seconds > 0) for (let k = 0; k < 3; k++) this.swing[k]! += ((ahead[k]! - this.last[k]!) / seconds - this.swing[k]!) * Math.min(1, seconds * 20);
    this.last = ahead;
  }

  private yaw(angle: number, up: Vec3): void {
    this.heading = unit(add(scale(this.heading, Math.cos(angle)), cross(this.heading, up), Math.sin(angle)));
  }

  view(eye: Vec3): EyeView {
    const up = unit(eye), c = Math.cos(this.pitch), s = Math.sin(this.pitch);
    return {
      eye, fov: this.fov, right: cross(this.heading, up),
      ahead: add(scale(this.heading, c), up, s), up: add(scale(up, c), this.heading, -s),
    };
  }
}

/** Where a place falls in the picture, pixels, or null behind the eye. */
export function project(view: EyeView, place: Vec3, width: number, height: number): { x: number; y: number; far: number } | null {
  const way = sub(place, view.eye), far = dot(way, view.ahead);
  if (far <= 0) return null;
  const focal = 0.5 * height / Math.tan(view.fov / 2);
  return { x: width / 2 + dot(way, view.right) / far * focal, y: height / 2 - dot(way, view.up) / far * focal, far };
}
