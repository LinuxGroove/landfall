/** What is drawn over the planet: the mark, the lander's foot, the altitude ladder and the frame graph. Plain 2D canvas. */
import { project, type EyeView } from './game/eye.ts';
import { clamp, type Vec3 } from './game/vec.ts';

const CREAM = '#f7ecd4', AMBER = '#ffb545', SHADE = 'rgba(11, 13, 20, 0.55)';
const RUNGS = [10000, 1000, 100, 10, 1, 0.1, 0.01];

export function metres(value: number): string {
  if (value >= 10000) return `${(value / 1000).toFixed(1)} km`;
  if (value >= 1000) return `${(value / 1000).toFixed(2)} km`;
  if (value >= 10) return `${value.toFixed(0)} m`;
  if (value >= 1) return `${value.toFixed(1)} m`;
  if (value >= 0.1) return `${(value * 100).toFixed(0)} cm`;
  return `${(value * 1000).toFixed(0)} mm`;
}

export interface Shown {
  view: EyeView; mark: Vec3 | null; foot: Vec3 | null; distance: number; height: number; fuel: number | null; zoomed: boolean;
}

export class Overlay {
  graph = false;
  private readonly canvas: HTMLCanvasElement;
  private readonly pen: CanvasRenderingContext2D;
  private readonly gaps: number[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d')!;
  }

  hearFrame(ms: number): void { this.gaps.push(ms); if (this.gaps.length > 240) this.gaps.shift(); }

  draw(shown: Shown | null, cardMs: number, size: string): void {
    const { canvas, pen } = this, ratio = devicePixelRatio || 1, width = canvas.clientWidth, height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.lineCap = 'round';
    pen.font = '600 15px system-ui, sans-serif';
    if (shown) {
      if (shown.foot) this.foot(shown, shown.foot, width, height);
      if (shown.mark) this.mark(shown, shown.mark, width, height);
      this.ladder(shown, width, height);
    }
    if (this.graph) this.frames(cardMs, size, height);
  }

  /** Twice, dark under light, so it reads on snow and on night alike. */
  private line(path: () => void, colour: string, wide = 2): void {
    const { pen } = this;
    for (const [style, w] of [[SHADE, wide + 3], [colour, wide]] as const) {
      pen.strokeStyle = style;
      pen.lineWidth = w;
      pen.beginPath();
      path();
      pen.stroke();
    }
  }
  private words(text: string, x: number, y: number, align: CanvasTextAlign = 'left', colour = CREAM): void {
    const { pen } = this;
    pen.textAlign = align;
    pen.lineWidth = 4;
    pen.strokeStyle = SHADE;
    pen.strokeText(text, x, y);
    pen.fillStyle = colour;
    pen.fillText(text, x, y);
  }

  private mark(shown: Shown, mark: Vec3, width: number, height: number): void {
    const { pen } = this, at = project(shown.view, mark, width, height), edge = 48;
    const inside = at && at.x > edge && at.x < width - edge && at.y > edge && at.y < height - edge;
    if (inside) {
      // A ring 10 cm across on the ground, never smaller than can be seen.
      const focal = 0.5 * height / Math.tan(shown.view.fov / 2), ring = clamp(0.05 / at.far * focal, 11, height * 0.3);
      this.line(() => pen.arc(at.x, at.y, ring, 0, Math.PI * 2), AMBER);
      pen.fillStyle = AMBER;
      pen.beginPath();
      pen.arc(at.x, at.y, 2.5, 0, Math.PI * 2);
      pen.fill();
      this.words(metres(shown.distance), at.x + ring + 8, at.y + 5, 'left', AMBER);
      return;
    }
    // Out of the picture: an arrow at its edge.
    const way = project({ ...shown.view, fov: 3 }, mark, width, height);
    let x = way ? way.x - width / 2 : 0, y = way ? way.y - height / 2 : 1;
    const size = Math.max(Math.abs(x) / (width / 2 - edge), Math.abs(y) / (height / 2 - edge)) || 1;
    x = width / 2 + x / size;
    y = height / 2 + y / size;
    const angle = Math.atan2(y - height / 2, x - width / 2), tip = (turn: number, far: number): [number, number] => [x + Math.cos(angle + turn) * far, y + Math.sin(angle + turn) * far];
    this.line(() => { pen.moveTo(...tip(2.5, 16)); pen.lineTo(...tip(0, 10)); pen.lineTo(...tip(-2.5, 16)); }, AMBER, 3);
  }

  /** The ground straight under the lander: where it lands if nobody steers. */
  private foot(shown: Shown, foot: Vec3, width: number, height: number): void {
    const at = project(shown.view, foot, width, height), { pen } = this;
    if (!at) return;
    this.line(() => { for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { pen.moveTo(at.x + x * 5, at.y + y * 5); pen.lineTo(at.x + x * 14, at.y + y * 14); } }, CREAM);
  }

  private ladder(shown: Shown, width: number, height: number): void {
    const { pen } = this, x = width - 92, top = height * 0.2, long = height * 0.6;
    const at = (h: number): number => top + long * clamp((4 - Math.log10(Math.max(h, 0.01))) / 6, 0, 1);
    this.line(() => { pen.moveTo(x, top); pen.lineTo(x, top + long); }, CREAM);
    for (const rung of RUNGS) {
      this.line(() => { pen.moveTo(x - 5, at(rung)); pen.lineTo(x + 5, at(rung)); }, CREAM);
      this.words(rung >= 1000 ? `${rung / 1000} km` : rung >= 1 ? `${rung} m` : `${rung * 100} cm`, x + 14, at(rung) + 5);
    }
    if (Number.isFinite(shown.height)) {
      const y = at(shown.height);
      this.line(() => { pen.moveTo(x - 18, y - 7); pen.lineTo(x - 8, y); pen.lineTo(x - 18, y + 7); }, AMBER, 3);
      this.words(metres(Math.max(0, shown.height)), x - 26, y + 5, 'right', AMBER);
    }
    if (shown.fuel !== null) {
      const y = top + long + 34;
      this.words('Fuel', x - 26, y + 5, 'right');
      this.line(() => { pen.moveTo(x - 14, y); pen.lineTo(x + 58, y); }, 'rgba(247, 236, 212, 0.3)', 6);
      if (shown.fuel > 0) this.line(() => { pen.moveTo(x - 14, y); pen.lineTo(x - 14 + 72 * shown.fuel!, y); }, AMBER, 6);
    }
  }

  private frames(cardMs: number, size: string, height: number): void {
    const { pen, gaps } = this, x = 24, base = height - 24, tall = 90;
    pen.fillStyle = SHADE;
    pen.fillRect(x - 8, base - tall - 34, 264, tall + 44);
    gaps.forEach((ms, i) => {
      pen.fillStyle = ms > 34 ? '#ff6b5e' : ms > 18 ? AMBER : '#8fd694';
      const h = Math.min(tall, ms * tall / 50);
      pen.fillRect(x + i, base - h, 1, h);
    });
    pen.fillStyle = 'rgba(247, 236, 212, 0.4)';
    pen.fillRect(x, base - 16.7 * tall / 50, 240, 1);
    const mean = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length);
    this.words(`${(1000 / Math.max(1, mean)).toFixed(0)} fps, card ${cardMs.toFixed(1)} ms, ${size}`, x, base - tall - 14);
  }
}
