/** One set of controls for keyboard, mouse and gamepad. Everything the game reads goes through here. */
export interface Controls { steer: [number, number]; look: [number, number]; thrust: number; chute: boolean; zoom: boolean; point: boolean }
const keys = new Set<string>();
addEventListener('keydown', e => keys.add(e.code));
addEventListener('keyup', e => keys.delete(e.code));
let mdx = 0, mdy = 0, mouse = false;
addEventListener('mousemove', e => { if (e.buttons & 1) { mdx += e.movementX; mdy += e.movementY; } });
addEventListener('mousedown', e => { if (e.button === 0) mouse = true; });
addEventListener('mouseup', e => { if (e.button === 0) mouse = false; });
const dz = (v: number) => (Math.abs(v) < 0.12 ? 0 : v);
let chuteHeld = false;

/** Read the controls for this frame. The right stick and mouse drag turn the view; A or Space is thrust. */
export function read(): Controls {
  const pad = (navigator.getGamepads?.() ?? []).find(p => p) ?? null;
  const k = (c: string) => (keys.has(c) ? 1 : 0);
  const steer: [number, number] = [k('KeyD') - k('KeyA') + dz(pad?.axes[0] ?? 0), k('KeyS') - k('KeyW') + dz(pad?.axes[1] ?? 0)];
  const look: [number, number] = [mdx * 0.01 + dz(pad?.axes[2] ?? 0), mdy * 0.01 + dz(pad?.axes[3] ?? 0)];
  mdx = mdy = 0;
  const thrust = Math.max(k('Space'), mouse ? 1 : 0, pad?.buttons[0]?.pressed ? 1 : 0, pad?.buttons[7]?.value ?? 0);
  const chuteNow = keys.has('KeyC') || !!pad?.buttons[1]?.pressed;
  const chute = chuteNow && !chuteHeld; chuteHeld = chuteNow; // edge: toggles
  return { steer, look, thrust, chute, zoom: keys.has('KeyZ') || !!pad?.buttons[2]?.pressed, point: keys.has('KeyF') || !!pad?.buttons[3]?.pressed };
}
