/** Where a drop goes: a mark on the one planet mote draws. A seed (a day, say) picks the place and the hour. */
import { add, scale, someWay, unit, type Vec3 } from './vec.ts';

export interface Drop {
  readonly name: string;
  /** The mark, as a direction from the middle of the world. */
  readonly mark: Vec3;
  /** Local time at the mark, 0 to 24. */
  readonly hours: number;
}

/** Metres over the ground, and to the side of the mark, where a drop starts. */
export const START_HEIGHT = 10000;
export const START_ASIDE = 4000;

/** A green hillside with boulders: mote's own `valley`. */
export const PRACTICE: Drop = { name: 'Practice valley', mark: unit([0.20238846, 0.58954248, -0.78197095]), hours: 15.5 };

/** The same numbers from the same words, on every machine (xmur3 and mulberry32). */
function dice(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dropFor(seed: string, name = `Drop ${seed}`): Drop {
  const roll = dice(seed);
  // Even over the globe, but away from the poles, where the sun never climbs.
  const y = (roll() * 2 - 1) * 0.85, turn = roll() * Math.PI * 2, side = Math.sqrt(1 - y * y);
  return { name, mark: [side * Math.cos(turn), y, side * Math.sin(turn)], hours: 8.5 + roll() * 8 };
}

/** One drop a day for everybody, by the date in UTC. */
export function today(now = new Date()): Drop {
  const day = now.toISOString().slice(0, 10);
  return dropFor(day, `Today, ${day}`);
}

/** Where the lander lets go: `radius` metres from the middle of the world, to one side of the mark. */
export function startOf(drop: Drop, radius: number): Vec3 {
  return scale(unit(add(scale(drop.mark, radius), someWay(drop.mark), START_ASIDE)), radius);
}
