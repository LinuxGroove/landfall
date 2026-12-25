# Landfall

A calm precision lander: fall from ten kilometers over a planet with detail down to the sand, and land on the mark, scored in millimeters. The concept is idea 32 in [game-ideas](https://github.com/LinuxGroove/game-ideas/blob/main/ideas/32-landfall.md).

TypeScript on WebGPU, drawn by [mote](https://github.com/3merillon/mote) (vendored in `vendor/mote`), in Electron on Linux, Windows and macOS. Phones come once mote runs on them.

## Running it

```sh
npm ci
npm start               # the game, full screen (F11 changes that)
npm run dev             # the page at http://localhost:5200, for Chrome 157 or newer
npm run start:dev       # Electron on that page
npm run check           # types, build and tests: run before every commit
npm run autotest        # flies a drop by itself, off the screen; report.json and pictures in build/autotest
snapcraft pack          # the snap, on core26
```

It needs a graphics card with subgroups, `texture-formats-tier1` and about 4 GB of memory; `--room=1` or `--room=0.5` uses less. Electron has to be 46 or newer, since mote needs Chromium 157: 45 has 156. It's pinned exactly, so every player has the same browser.

On Linux the scripts and the snap ask Electron for X11 (`--ozone-platform=x11`), since its Wayland side hung at the start in the one place it was tried, a machine with no monitor.

Measured on amd-halo (Radeon, RDNA 3), 2026-12-25: whole drops at a steady 60 frames a second. At most 4.4 ms a frame on the card at 720p, 6.7 at 1080p and 10.3 at 1440p, and less than a second to load. The snap does the same.

Until the store connects it by itself, a controller in the snap needs `sudo snap connect landfall:joystick`.

## Controls

| | Keyboard and mouse | Controller |
|---|---|---|
| Steer, fly | WASD or arrows | Left stick |
| Thrust, up | Space or left button | A or right trigger |
| Down (free flight) | C | B or left trigger |
| Look | Mouse | Right stick |
| Zoom | Shift or Z | X |
| Face the mark | F | Y |
| Menu | Esc | Start |
| Frame graph | F3 | Select |

## Layout

| Path | What |
|---|---|
| `src/game/` | The rules, with no screen and no mote: the lander (`descent.ts`), drops from seeds, what's known of the ground (`sounder.ts`), the view |
| `src/planet.ts` | The only file that knows mote |
| `src/main.ts`, `menu.ts`, `overlay.ts`, `input.ts` | The loop, the menus, what's drawn over the planet, the controls |
| `electron/main.cjs` | The desktop shell, and `--autotest` |
| `vendor/mote/` | mote, unchanged (see its `VENDORED.md`) |
| `snap/`, `tools/pack.sh`, `tools/version.sh` | The snap, putting the game and Electron together, versions from git |

The camera never shakes, bobs or rolls. Keep it so.
