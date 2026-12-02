const { app, BrowserWindow, Menu, net, protocol, session, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const ICON_PATH = path.join(__dirname, 'icon.ico');

// Register secure custom origin so localStorage and native Windows Notifications work reliably
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'cronoblock',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: 'CronoBlock — Planificador Semanal',
    backgroundColor: '#10131A',
    icon: ICON_PATH,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  Menu.setApplicationMenu(null);

  // Open external links in Windows default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('cronoblock://')) {
      event.preventDefault();
      if (url.startsWith('https://') || url.startsWith('http://')) {
        void shell.openExternal(url);
      }
    }
  });

  void mainWindow.loadURL('cronoblock://app/index.html');

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  // Set Windows AppUserModelId so toast notifications show "CronoBlock"
  if (process.platform === 'win32') {
    app.setAppUserModelId('app.cronoblock.planner');
  }

  // Allow desktop notifications automatically inside the app
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'notifications') {
      callback(true);
      return;
    }
    callback(false);
  });

  // Serve built Vite bundle cleanly from cronoblock://app/
  protocol.handle('cronoblock', (request) => {
    try {
      const reqUrl = new URL(request.url);
      let relPath = decodeURIComponent(reqUrl.pathname || '/');
      if (relPath === '/' || relPath === '') {
        relPath = '/index.html';
      }

      const candidatePath = path.resolve(DIST_DIR, relPath.replace(/^\/+/, ''));
      const withinDist =
        candidatePath === DIST_DIR || candidatePath.startsWith(DIST_DIR + path.sep);

      const finalPath =
        withinDist && fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()
          ? candidatePath
          : path.join(DIST_DIR, 'index.html');

      return net.fetch(pathToFileURL(finalPath).toString());
    } catch {
      return net.fetch(pathToFileURL(path.join(DIST_DIR, 'index.html')).toString());
    }
  });

  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
