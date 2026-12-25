import { checkGpu } from './gpucheck';
import { read } from './input';

const hud = document.getElementById('hud')!;
const report = await checkGpu();
const lines = [`Landfall (placeholder)`, report.message, `adapter: ${report.adapter}`,
  `missing: ${report.missing.join(', ') || 'none'}`, `workgroup memory: ${report.workgroupBytes} bytes`];
function frame() {
  const c = read();
  hud.textContent = [...lines, '', `steer ${c.steer.map(v => v.toFixed(2))}  look ${c.look.map(v => v.toFixed(2))}`,
    `thrust ${c.thrust.toFixed(2)}  chute ${c.chute}  zoom ${c.zoom}  point ${c.point}`].join('\n');
  requestAnimationFrame(frame);
}
frame();
// Next (M0): load mote.gs, free-fly camera, fall and land using its ground rays.
