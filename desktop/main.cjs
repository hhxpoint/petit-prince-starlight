const { app, BrowserWindow, Menu, shell, dialog, protocol } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const isDev = !app.isPackaged;
app.setName('小王子 · 星旅');

const distDir = path.join(__dirname, '..', 'dist');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

// Vite emits ES modules, which cannot be fetched from file:// in Chromium.
// A privileged custom scheme keeps the packaged game on a normal secure origin
// while still reading from the asar archive.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function registerAppProtocol() {
  protocol.handle('app', async (request) => {
    try {
      const url = new URL(request.url);
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === '/' || pathname === '') pathname = '/index.html';
      const absolute = path.normalize(path.join(distDir, pathname));
      if (!(absolute === distDir || absolute.startsWith(distDir + path.sep))) {
        return new Response('Forbidden', { status: 403 });
      }
      const data = await fs.promises.readFile(absolute);
      const ext = path.extname(absolute).toLowerCase();
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': mime[ext] || 'application/octet-stream',
          'Cache-Control': 'no-cache',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function createWindow() {
  const icon = path.join(__dirname, 'resources', 'icon.png');
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    title: '小王子 · 星旅',
    backgroundColor: '#0b1420',
    show: false,
    autoHideMenuBar: true,
    icon: fs.existsSync(icon) ? icon : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      webgl: true,
    },
  });

  Menu.setApplicationMenu(null);

  const entry = path.join(distDir, 'index.html');
  if (!fs.existsSync(entry)) {
    dialog.showErrorBox('还没有打包网页', '请先在项目根目录运行 `npm run build`。');
    app.quit();
    return;
  }

  win.loadURL('app://b612/index.html');

  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });

  win.on('enter-full-screen', () => win.setAutoHideMenuBar(true));
  win.on('leave-full-screen', () => win.setAutoHideMenuBar(true));

  // F11 fullscreen, F12 developer tools only in unpackaged development.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
    if (input.key === 'F12' && isDev) {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('app://b612/')) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });

  win.webContents.on('render-process-gone', (_event, details) => {
    dialog.showErrorBox('星球暂时离线', `渲染进程退出：${details.reason}`);
  });
}

app.whenReady().then(() => {
  registerAppProtocol();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
