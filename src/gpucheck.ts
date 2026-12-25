/** The WebGPU features mote.gs needs (see research/32-mote-gs-stack.md in game-ideas). */
export const NEEDED = ['atomic-vec2u-min-max', 'subgroups', 'texture-formats-tier1', 'float32-filterable'] as const;
export interface GpuReport { ok: boolean; adapter: string; missing: string[]; workgroupBytes: number; message: string }

export async function checkGpu(): Promise<GpuReport> {
  const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
  if (!gpu) return { ok: false, adapter: '', missing: [...NEEDED], workgroupBytes: 0, message: 'No WebGPU in this browser.' };
  const a = await gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!a) return { ok: false, adapter: '', missing: [...NEEDED], workgroupBytes: 0, message: 'No graphics adapter.' };
  const missing = NEEDED.filter(f => !a.features.has(f));
  const workgroupBytes = a.limits.maxComputeWorkgroupStorageSize;
  const ok = missing.length === 0 && workgroupBytes >= 25 * 1024;
  const info = (a as GPUAdapter & { info?: { vendor: string; architecture: string } }).info;
  return { ok, adapter: info ? `${info.vendor} ${info.architecture}` : 'unknown', missing, workgroupBytes,
    message: ok ? 'This graphics card can run Landfall.' : 'This graphics card is missing what Landfall needs.' };
}
