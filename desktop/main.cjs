// Windows desktop shell: shows the same game full screen, with no internet needed.
const { app, BrowserWindow, protocol, Menu } = require('electron'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, 'app'), MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('ignore-gpu-blocklist'); app.commandLine.appendSwitch('enable-unsafe-swiftshader'); // the last one lets PCs without a graphics card still run it
if (!app.requestSingleInstanceLock()) app.quit();
let win; app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  protocol.handle('app', async req => {
    const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname))); if (!file.startsWith(ROOT + path.sep)) return new Response('', { status: 403 });
    try { return new Response(await fs.promises.readFile(file), { headers: { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' } }); } catch { return new Response('', { status: 404 }); }
  });
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({ width: 1280, height: 800, fullscreen: !process.argv.includes('--windowed'), backgroundColor: '#081237', title: 'Sky Adventure', icon: path.join(ROOT, 'img/icon-512.png'), autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: true } });
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e, u) => { if (!u.startsWith('app://game/')) e.preventDefault(); });
  win.loadURL('app://game/index.html');
});
app.on('window-all-closed', () => app.quit());
