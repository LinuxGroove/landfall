# Landfall

Fall from orbit. Land on the pebble. Idea 32 in [game-ideas](https://github.com/LinuxGroove/game-ideas/blob/main/ideas/32-landfall.md); research in `research/32-mote-gs-stack.md` there.

TypeScript on [mote.gs](https://github.com/3merillon/mote) (WebGPU). Desktop first: Electron on Linux, Windows and macOS. Android and iOS wait until mote runs there; keep game code independent of the shell.

```sh
npm install
npm run typecheck
npm run dev            # in a Chrome 157+ with WebGPU
npm run desktop        # build, then open in Electron
```

Controls (keyboard, mouse and gamepad all work): WASD or left stick steer, mouse drag or right stick look, Space or A thrust, C or B chute, Z or X zoom, F or Y point at the mark.
