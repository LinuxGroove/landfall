import assert from 'node:assert/strict';
import { test } from 'node:test';
import { autopilot, Descent, fallAt, glideAt } from '../src/game/descent.ts';
import { dropFor, PRACTICE, START_ASIDE, startOf, today } from '../src/game/drops.ts';
import { Eye, project } from '../src/game/eye.ts';
import { Sounder } from '../src/game/sounder.ts';
import { cross, dot, length, scale, someWay, unit, add, type Vec3 } from '../src/game/vec.ts';

const RADIUS = 6371000;
const mark = PRACTICE.mark;
const east = someWay(mark), north = cross(mark, east);
/** Hills, boulders and gravel in one made-up ground, about the mark. */
const hills = (place: Vec3): number => {
  const p = scale(place, RADIUS / length(place)), x = dot(p, east), y = dot(p, north);
  return RADIUS + 1200 + 300 * Math.sin(x / 900) * Math.cos(y / 700) + 0.6 * Math.sin(x / 3) * Math.sin(y / 2) + 0.01 * Math.sin(x * 20);
};

/** Flies one drop with the ground answering `late` frames after it was asked, as the card does. */
function fly(ground: (p: Vec3) => number, late: number, rate = 60) {
  const sounder = new Sounder(RADIUS);
  const descent = new Descent(startOf(PRACTICE, ground(mark) + 10000), mark);
  const heading = someWay(descent.up);
  const waiting: { q: { at: Vec3; down: Vec3 }; heights: Float32Array }[] = [];
  let deepest = 0;
  for (let i = 0; i < rate * 600 && !descent.landed; i++) {
    const q = sounder.ask(descent.foot, descent.velocity, mark);
    const side = unit(cross(q.down, Math.abs(q.down[0]) > 0.8 ? [0, 1, 0] : [1, 0, 0])), other = cross(q.down, side);
    const heights = new Float32Array(256);
    for (let k = 0; k < 25; k++) {
      const at = add(add(q.at, side, (k % 5 - 2) * 0.25), other, (Math.floor(k / 5) - 2) * 0.25);
      const high = ground(at) - length(q.at);
      heights[k] = high > 0 ? 1e9 : high;
    }
    waiting.push({ q, heights });
    if (waiting.length > late) { const a = waiting.shift()!; sounder.hear(a.q, a.heights); }
    if (i > late * 4) descent.step(1 / rate, autopilot(descent, heading), heading, sounder.groundAt);
    deepest = Math.min(deepest, length(descent.foot) - ground(descent.foot));
  }
  return { descent, sounder, deepest };
}

test('a drop onto flat ground ends on the mark', () => {
  const { descent } = fly(() => RADIUS + 500, 3);
  assert.ok(descent.landed);
  assert.ok(descent.distance < 0.005, `${descent.distance * 1000} mm`);
  assert.ok(descent.touchdown < 0.2, `${descent.touchdown} m/s`);
  assert.ok(descent.time > 60 && descent.time < 150, `${descent.time} s`);
});

test('hills, boulders and a slow card still end on the mark, and never deep in the ground', () => {
  for (const [late, rate] of [[3, 60], [5, 30], [6, 144]] as const) {
    const { descent, sounder, deepest } = fly(hills, late, rate);
    assert.ok(descent.landed, `late ${late}`);
    assert.ok(descent.distance < 0.02, `${descent.distance * 1000} mm`);
    assert.ok(deepest > -0.1, `${deepest} m`);
    assert.ok(Math.abs(length(sounder.markAt(mark)!) - hills(mark)) < 0.02);
  }
});

test('thrust holds the lander up until the tank is dry', () => {
  const descent = new Descent(scale(mark, RADIUS + 100), mark), heading = someWay(mark);
  for (let i = 0; i < 60 * 10; i++) descent.step(1 / 60, { right: 0, forward: 0, thrust: 1 }, heading, () => RADIUS);
  assert.ok(descent.height > 100);
  for (let i = 0; i < 60 * 200 && !descent.landed; i++) descent.step(1 / 60, { right: 0, forward: 0, thrust: 1 }, heading, () => RADIUS);
  assert.equal(descent.fuel, 0);
  assert.ok(descent.landed);
});

test('right is right and forward is forward', () => {
  const descent = new Descent(scale(mark, RADIUS + 100), mark), eye = new Eye();
  eye.heading = someWay(mark);
  const { right } = eye.view(descent.foot);
  descent.step(0.1, { right: 1, forward: 0, thrust: 0 }, eye.heading, () => RADIUS);
  assert.ok(dot(descent.velocity, right) > 0.5);
  descent.velocity = [0, 0, 0];
  descent.step(0.1, { right: 0, forward: 1, thrust: 0 }, eye.heading, () => RADIUS);
  assert.ok(dot(descent.velocity, eye.heading) > 0.5);
});

test('speeds only grow with height', () => {
  for (let h = 0.001; h < 20000; h *= 2) { assert.ok(fallAt(h * 2) >= fallAt(h)); assert.ok(glideAt(h * 2) >= glideAt(h)); }
});

test('the eye finds the mark and shows it in the middle, and looking away lets go', () => {
  const from = startOf(PRACTICE, RADIUS + 10000), to = scale(mark, RADIUS), eye = new Eye();
  eye.heading = someWay(unit(from));
  for (let i = 0; i < 300; i++) eye.step(1 / 60, from, [0, 0], false, to);
  const at = project(eye.view(from), to, 1280, 720)!;
  assert.ok(Math.hypot(at.x - 640, at.y - 360) < 5, `${at.x}, ${at.y}`);
  const { right, up, ahead } = eye.view(from);
  assert.ok(Math.abs(dot(right, up)) < 1e-9 && Math.abs(dot(up, ahead)) < 1e-9);
  eye.step(1 / 60, from, [0.1, 0], false, to);
  assert.ok(!eye.tracking);
  assert.ok(project(eye.view(from), to, 1280, 720)!.x < 640, 'turning right moves the mark left');
});

test('a seed always gives the same drop, in daylight, at its own place', () => {
  assert.deepEqual(dropFor('2026-12-25'), dropFor('2026-12-25'));
  assert.notDeepEqual(dropFor('2026-12-25').mark, dropFor('2026-12-26').mark);
  assert.equal(today(new Date('2026-12-25T23:59:00Z')).name, 'Today, 2026-12-25');
  for (let i = 0; i < 200; i++) {
    const d = dropFor(String(i));
    assert.ok(Math.abs(length(d.mark) - 1) < 1e-9 && d.hours >= 8.5 && d.hours <= 16.5);
  }
  const start = startOf(PRACTICE, RADIUS);
  assert.ok(Math.abs(new Descent(start, mark).distance - START_ASIDE) < 5);
});
