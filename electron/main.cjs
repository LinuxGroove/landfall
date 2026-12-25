// Desktop shell. Electron ships one pinned Chromium on Linux, Windows and macOS,
// which is what mote.gs's WebGPU features need (the system webview would not do).
const { app, BrowserWindow } = require('electron');
const path = require('path');
const dev = process.argv.includes('--dev');

// mote needs WebGPU features Chromium keeps behind flags on some platforms.
app.commandLine.appendSwitch('enable-unsafe-webgpu');
app.commandLine.appendSwitch('enable-features', 'Vulkan,WebGPUExperimentalFeatures');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

function create() {
  const win = new BrowserWindow({ width: 1280, height: 720, backgroundColor: '#0b0d14', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true } });
  win.setFullScreenable(true);
  win.webContents.on('before-input-event', (e, i) => { if (i.key === 'F11' && i.type === 'keyDown') win.setFullScreen(!win.isFullScreen()); });
  if (dev) win.loadURL('http://localhost:5173'); else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
