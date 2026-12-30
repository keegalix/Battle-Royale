import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, Menu, powerSaveBlocker, session } from 'electron';

const here = fileURLToPath(new URL('.', import.meta.url));
app.setName('Battle Royale');
let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600, show: false, title: 'Battle Royale', fullscreenable: true, fullscreen: true, backgroundColor: '#f1dcb8',
    // the game may start its sound from a controller press, which browsers don't count as a click
    webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => (win = null));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  void win.loadFile(join(here, 'index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (!win) createWindow(); else { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
ipcMain.on('quit', () => app.quit());

app.whenReady().then(() => {
  // the game never needs the network, so nothing gets out
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|data|blob|devtools):/.test(d.url) }));
  session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(p === 'pointerLock' || p === 'fullscreen'));
  powerSaveBlocker.start('prevent-display-sleep'); // playing on a controller does not count as activity for macOS
  app.setAboutPanelOptions({ applicationName: 'Battle Royale', applicationVersion: app.getVersion(), copyright: 'KHK Studios' });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }, ...(app.isPackaged ? [] : [{ role: 'reload' }, { role: 'toggleDevTools' }])] },
    { role: 'windowMenu' },
  ]));
  createWindow();
});
