/**
 * The desktop shell. Electron brings one pinned Chromium to Linux, Windows and macOS: mote.gs needs 157 or newer, so this
 * needs Electron 46 (Chromium 160) or newer. The game itself knows nothing of Electron.
 *
 *   electron .                      play
 *   electron . --windowed           in a window
 *   electron . --dev                from `npm run dev`
 *   electron . --autotest=FOLDER    fly one drop with nobody at the controls, write report.json and pictures there, and quit.
 *                                   Drawn off the screen, so a locked or blank one doesn't stop it; --onscreen opens a window
 */
const { app, BrowserWindow, Menu, net, protocol } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const DIST = path.join(__dirname, '..', 'dist');
const value = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const has = (name) => process.argv.includes(`--${name}`);
const autotest = value('autotest');
const offscreen = Boolean(autotest) && !has('onscreen');

if (process.platform === 'linux') {
  // Chromium on Linux keeps WebGPU for some cards behind these.
  app.commandLine.appendSwitch('enable-unsafe-webgpu');
  app.commandLine.appendSwitch('enable-features', 'Vulkan');
}
app.commandLine.appendSwitch('ignore-gpu-blocklist');
// On laptops with two graphics cards, the fast one.
app.commandLine.appendSwitch('force_high_performance_gpu');

// An address of its own rather than file://, where modules and storage are restricted.
protocol.registerSchemesAsPrivileged([{ scheme: 'landfall', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function serve(request) {
  const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(request.url).pathname)));
  if (file !== DIST && !file.startsWith(DIST + path.sep)) return new Response('', { status: 404 });
  return net.fetch(pathToFileURL(file).toString());
}

function open() {
  const window = new BrowserWindow({
    width: 1280, height: 720, backgroundColor: '#0b0d14', title: 'Landfall',
    show: !offscreen,
    fullscreen: !has('windowed') && !has('dev') && !autotest,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: !autotest, offscreen },
  });
  if (offscreen) window.webContents.setFrameRate(Number(value('fps')) || 60);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('before-input-event', (event, key) => {
    if (key.type !== 'keyDown') return;
    if (key.key === 'F11') { window.setFullScreen(!window.isFullScreen()); event.preventDefault(); }
    if (key.key === 'F12') window.webContents.toggleDevTools();
  });
  const query = new URLSearchParams({ ...(autotest ? { auto: '1' } : {}), ...(value('seed') ? { seed: value('seed') } : {}), ...(value('room') ? { room: value('room') } : {}) });
  void window.loadURL(`${has('dev') ? 'http://localhost:5200/' : 'landfall://game/index.html'}?${query}`);
  if (autotest) void test(window, path.resolve(autotest));
}

/** Follows a drop that flies itself, with a picture at each height, and says how it went. */
async function test(window, folder) {
  fs.mkdirSync(folder, { recursive: true });
  const heights = [9000, 3000, 1000, 300, 100, 30, 10, 3, 1, 0.3, 0.1];
  // A page nobody shows may never answer, and the report has to be written all the same.
  const within = (promise, ms) => Promise.race([promise, new Promise((r) => setTimeout(r, ms, null))]).catch(() => null);
  const ask = (code) => within(window.webContents.executeJavaScript(code), 5000);
  const missed = [];
  const shoot = async (name) => {
    const picture = await within(window.webContents.capturePage(), 5000);
    if (picture && !picture.isEmpty()) fs.writeFileSync(path.join(folder, `${name}.jpg`), picture.toJPEG(88));
    else missed.push(name);
  };
  const began = Date.now();
  let report = null;
  while (Date.now() - began < 5 * 60000) {
    await new Promise((r) => setTimeout(r, 100));
    report = await ask('window.landfall ? { ...window.landfall, frames: null } : null');
    if (!report) continue;
    if (report.mode === 'drop' && report.height < heights[0]) {
      let height;
      while (report.height < heights[0]) height = heights.shift();
      await shoot(`at-${height}m`);
    }
    if (report.done) break;
  }
  await shoot('end');
  const frames = (await ask('window.landfall.frames')) ?? [];
  const share = (list, p) => (list.length ? list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] : null);
  const bands = [[3000, Infinity], [300, 3000], [30, 300], [3, 30], [0, 3]].map(([from, to]) => {
    const here = frames.filter((f) => f.height >= from && f.height < to);
    return { from, to: to === Infinity ? null : to, frames: here.length, median: share(here.map((f) => f.ms), 0.5), p95: share(here.map((f) => f.ms), 0.95), worst: share(here.map((f) => f.ms), 1), card: share(here.map((f) => f.card), 0.5) };
  });
  const out = { ...report, frames: undefined, chrome: process.versions.chrome, electron: process.versions.electron, size: window.getContentSize(), offscreen, seconds: (Date.now() - began) / 1000, missed, bands };
  fs.writeFileSync(path.join(folder, 'report.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log(JSON.stringify(out, null, 2));
  app.exit(report?.done && report.result && report.errors.length === 0 && missed.length === 0 ? 0 : 1);
}

void app.whenReady().then(() => {
  protocol.handle('landfall', serve);
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  open();
});
app.on('window-all-closed', () => app.quit());
