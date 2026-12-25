# mote.gs, vendored

From [3merillon/mote](https://github.com/3merillon/mote) (MIT, see `LICENSE`) at commit `3e4bf52c18e40f9cafe2e410666ef82bb8c74f64` (2026-12-24). Only the renderer and the world are here: not its page, panel, walker, marbles, checks or benchmarks.

Local changes: none. List any here, so an update can carry them over. The author asks that no `f16` arrays, ninth storage buffer or rounding change is added to the shaders (mote's `AGENTS.md`).

The upscaler is derived from work by Dennis Smolek (`src/gpu/LICENSE-pmndrs-upscaler.txt`, MIT).

To update: copy the same files from a newer commit, run `npm run check`, then `npm run autotest` on a real graphics card.
