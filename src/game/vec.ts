/** Vectors as plain arrays of doubles: at a planet's radius a double still counts nanometres. */
export type Vec3 = [number, number, number];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a + b * t */
export const add = (a: Vec3, b: Vec3, t = 1): Vec3 => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
export const sub = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1);
export const scale = (a: Vec3, t: number): Vec3 => [a[0] * t, a[1] * t, a[2] * t];
export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec3): Vec3 => scale(a, 1 / (length(a) || 1));
/** The part of `a` that is square to the unit vector `n`. */
export const flat = (a: Vec3, n: Vec3): Vec3 => add(a, n, -dot(a, n));
/** Any level direction at `up`. */
export const someWay = (up: Vec3): Vec3 => unit(cross(up, Math.abs(up[0]) > 0.8 ? [0, 1, 0] : [1, 0, 0]));
export const clamp = (v: number, least: number, most: number): number => Math.min(most, Math.max(least, v));
