const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeTheme,
  net,
  Notification,
  protocol,
  session,
  shell,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const BUNDLED_VERSION = '1.3.23';
const BUNDLED_VERSION_CODE = 26;
const BUNDLED_DIST_DIR = path.resolve(__dirname, '..', 'dist');
const ICON_PATH = path.join(__dirname, 'icon.ico');
const MAC_ICON_PATH = path.join(__dirname, 'icon.png');

const GITHUB_OWNER = 'smartagui-sys';
const GITHUB_REPO = 'CronoBlock-2';
const GITHUB_RAW_VERSION_URL = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/HEAD/public/version.json`;
const GITHUB_RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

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

function getOtaPaths() {
  const userData = app.getPath('userData');
  return {
    otaDir: path.join(userData, 'ota-live'),
    otaTempDir: path.join(userData, 'ota-live-staging'),
    otaMetaPath: path.join(userData, 'ota-meta.json'),
  };
}

function getActiveAppInfo() {
  try {
    const { otaDir, otaMetaPath } = getOtaPaths();
    if (fs.existsSync(otaMetaPath) && fs.existsSync(path.join(otaDir, 'index.html'))) {
      const meta = JSON.parse(fs.readFileSync(otaMetaPath, 'utf8'));
      const otaCode = typeof meta.versionCode === 'number' ? meta.versionCode : 0;
      if (otaCode >= BUNDLED_VERSION_CODE && typeof meta.version === 'string') {
        return {
          distDir: otaDir,
          version: meta.version,
          versionCode: otaCode,
          isOta: true,
        };
      }
    }
  } catch {
    // fallback to bundled dist
  }

  return {
    distDir: BUNDLED_DIST_DIR,
    version: BUNDLED_VERSION,
    versionCode: BUNDLED_VERSION_CODE,
    isOta: false,
  };
}

function compareSemver(a, b) {
  const pa = String(a || '0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function sendProgress(stage, percent, detail) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('cronoblock:update-progress', {
      stage,
      percent,
      detail,
    });
  }
}

function extractZipBuffer(zipBuffer, destDir) {
  // Find End of Central Directory (EOCD) signature: 0x06054b50
  const minOffset = Math.max(0, zipBuffer.length - 65557);
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= minOffset; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Archivo de actualización ZIP no válido.');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  fs.mkdirSync(destDir, { recursive: true });
  const resolvedDest = path.resolve(destDir);

  let pos = cdOffset;
  for (let entryIdx = 0; entryIdx < totalEntries; entryIdx++) {
    if (zipBuffer.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('Directorio central del paquete ZIP corrupto.');
    }

    const method = zipBuffer.readUInt16LE(pos + 10);
    const compressedSize = zipBuffer.readUInt32LE(pos + 20);
    const nameLen = zipBuffer.readUInt16LE(pos + 28);
    const extraLen = zipBuffer.readUInt16LE(pos + 30);
    const commentLen = zipBuffer.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(pos + 42);

    const fileName = zipBuffer.toString('utf8', pos + 46, pos + 46 + nameLen);
    pos += 46 + nameLen + extraLen + commentLen;

    const cleanRelative = fileName.replace(/\\/g, '/');
    if (!cleanRelative || cleanRelative.endsWith('/')) {
      continue;
    }

    const targetPath = path.resolve(resolvedDest, cleanRelative);
    if (!targetPath.startsWith(resolvedDest + path.sep)) {
      throw new Error('Ruta no permitida dentro del paquete ZIP.');
    }

    if (zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Cabecera local ZIP inválida.');
    }
    const lhNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const compressedData = zipBuffer.subarray(dataStart, dataStart + compressedSize);

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    if (method === 0) {
      fs.writeFileSync(targetPath, compressedData);
    } else if (method === 8) {
      const inflated = zlib.inflateRawSync(compressedData);
      fs.writeFileSync(targetPath, inflated);
    } else {
      throw new Error(`Método de compresión ZIP no soportado (${method}).`);
    }
  }
}

async function fetchJsonDirect(url, headers = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await net.fetch(url, {
      cache: 'no-store',
      headers: {
        'User-Agent': 'CronoBlock-Desktop',
        ...headers,
      },
      signal: controller.signal,
    });
    const text = await res.text();
    const contentType = res.headers.get('content-type') || '';
    if (
      contentType.includes('text/html') ||
      text.trim().startsWith('<!') ||
      text.includes('Cookie check')
    ) {
      return { ok: false, status: res.status, authWall: true, data: null };
    }
    if (!res.ok) {
      return { ok: false, status: res.status, authWall: false, data: null };
    }
    return { ok: true, status: res.status, authWall: false, data: JSON.parse(text) };
  } finally {
    clearTimeout(timeout);
  }
}

function supportsNativeWindowTranslucency() {
  if (process.platform === 'darwin') return true;
  if (process.platform === 'win32') {
    const parts = os
      .release()
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
    return parts[0] > 10 || (parts[0] === 10 && parts[2] >= 22000);
  }
  return false;
}

function getWindowThemePath() {
  return path.join(app.getPath('userData'), 'window-theme.json');
}

function loadSavedWindowTheme() {
  try {
    const file = getWindowThemePath();
    if (fs.existsSync(file)) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      return {
        backgroundColor:
          typeof data.backgroundColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.backgroundColor)
            ? data.backgroundColor
            : '#10131A',
        isDark: typeof data.isDark === 'boolean' ? data.isDark : true,
        translucent: Boolean(data.translucent),
      };
    }
  } catch {
    // ignore
  }
  return { backgroundColor: '#10131A', isDark: true, translucent: false };
}

function saveWindowTheme(state) {
  try {
    fs.writeFileSync(getWindowThemePath(), JSON.stringify(state));
  } catch {
    // ignore
  }
}

function applyNativeWindowAppearance(win, { backgroundColor, isDark, translucent }) {
  if (!win || win.isDestroyed()) return;
  if (typeof isDark === 'boolean') {
    nativeTheme.themeSource = isDark ? 'dark' : 'light';
  }
  const canGlass = supportsNativeWindowTranslucency();
  if (translucent && canGlass) {
    try {
      win.setBackgroundColor('#00000000');
    } catch {
      // ignore
    }
    if (process.platform === 'win32') {
      try {
        win.setBackgroundMaterial('acrylic');
      } catch {
        // ignore on unsupported builds
      }
    } else if (process.platform === 'darwin') {
      try {
        win.setVibrancy('under-window');
      } catch {
        // ignore
      }
    }
  } else {
    if (process.platform === 'win32') {
      try {
        win.setBackgroundMaterial('none');
      } catch {
        // ignore
      }
    } else if (process.platform === 'darwin') {
      try {
        win.setVibrancy(null);
      } catch {
        // ignore
      }
    }
    if (typeof backgroundColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(backgroundColor)) {
      try {
        win.setBackgroundColor(backgroundColor);
      } catch {
        // ignore
      }
    }
  }
}

function createMainWindow() {
  const savedTheme = loadSavedWindowTheme();
  const canGlass = supportsNativeWindowTranslucency();
  const useGlassAtStart = savedTheme.translucent && canGlass;
  nativeTheme.themeSource = savedTheme.isDark ? 'dark' : 'light';

  const windowOptions = {
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: 'CronoBlock — Planificador Semanal',
    backgroundColor: useGlassAtStart ? '#00000000' : savedTheme.backgroundColor,
    icon: process.platform === 'darwin' ? MAC_ICON_PATH : ICON_PATH,
    autoHideMenuBar: process.platform !== 'darwin',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  };

  if (useGlassAtStart && process.platform === 'win32') {
    windowOptions.backgroundMaterial = 'acrylic';
  } else if (useGlassAtStart && process.platform === 'darwin') {
    windowOptions.vibrancy = 'under-window';
    windowOptions.visualEffectState = 'active';
  }

  mainWindow = new BrowserWindow(windowOptions);

  mainWindow.on('focus', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.flashFrame(false);
    }
  });

  if (process.platform === 'darwin') {
    const macMenu = Menu.buildFromTemplate([
      {
        label: app.name,
        submenu: [
          { role: 'about', label: 'Acerca de CronoBlock' },
          { type: 'separator' },
          { role: 'services', label: 'Servicios' },
          { type: 'separator' },
          { role: 'hide', label: 'Ocultar CronoBlock' },
          { role: 'hideOthers', label: 'Ocultar otros' },
          { role: 'unhide', label: 'Mostrar todo' },
          { type: 'separator' },
          { role: 'quit', label: 'Salir de CronoBlock' },
        ],
      },
      {
        label: 'Edición',
        submenu: [
          { role: 'undo', label: 'Deshacer' },
          { role: 'redo', label: 'Rehacer' },
          { type: 'separator' },
          { role: 'cut', label: 'Cortar' },
          { role: 'copy', label: 'Copiar' },
          { role: 'paste', label: 'Pegar' },
          { role: 'selectAll', label: 'Seleccionar todo' },
        ],
      },
      {
        label: 'Ventana',
        submenu: [
          { role: 'minimize', label: 'Minimizar' },
          { role: 'zoom', label: 'Zoom' },
          { type: 'separator' },
          { role: 'front', label: 'Traer todo al frente' },
        ],
      },
    ]);
    Menu.setApplicationMenu(macMenu);
  } else {
    Menu.setApplicationMenu(null);
  }

  // Open external links in default system browser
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
  } else if (process.platform === 'darwin' && app.dock && fs.existsSync(MAC_ICON_PATH)) {
    try {
      app.dock.setIcon(MAC_ICON_PATH);
    } catch {
      // ignore if dock icon cannot be set in packaged/headless environment
    }
  }

  // Allow desktop notifications automatically inside the app
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'notifications') {
      callback(true);
      return;
    }
    callback(false);
  });

  // Serve active dist (either OTA-updated bundle or bundled dist) from cronoblock://app/
  protocol.handle('cronoblock', (request) => {
    const activeDistDir = getActiveAppInfo().distDir;
    try {
      const reqUrl = new URL(request.url);
      let relPath = decodeURIComponent(reqUrl.pathname || '/');
      if (relPath === '/' || relPath === '') {
        relPath = '/index.html';
      }

      const candidatePath = path.resolve(activeDistDir, relPath.replace(/^\/+/, ''));
      const withinDist =
        candidatePath === activeDistDir || candidatePath.startsWith(activeDistDir + path.sep);

      const finalPath =
        withinDist && fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()
          ? candidatePath
          : path.join(activeDistDir, 'index.html');

      return net.fetch(pathToFileURL(finalPath).toString());
    } catch {
      return net.fetch(pathToFileURL(path.join(activeDistDir, 'index.html')).toString());
    }
  });

  ipcMain.on('cronoblock:supports-translucency', (event) => {
    event.returnValue = supportsNativeWindowTranslucency();
  });

  ipcMain.on('cronoblock:set-window-theme', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return;
    const backgroundColor =
      typeof payload.backgroundColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(payload.backgroundColor)
        ? payload.backgroundColor
        : '#10131A';
    const isDark = typeof payload.isDark === 'boolean' ? payload.isDark : true;
    const translucent = Boolean(payload.translucent);

    saveWindowTheme({ backgroundColor, isDark, translucent });
    applyNativeWindowAppearance(mainWindow, { backgroundColor, isDark, translucent });
  });

  ipcMain.handle('cronoblock:get-app-info', () => {
    const info = getActiveAppInfo();
    return {
      version: info.version,
      versionCode: info.versionCode,
      isOta: info.isOta,
    };
  });

  ipcMain.handle('cronoblock:show-notification', (_event, payload = {}) => {
    const title =
      typeof payload.title === 'string' && payload.title.trim()
        ? payload.title.trim()
        : 'CronoBlock';
    const body = typeof payload.body === 'string' ? payload.body : '';
    const blockId = typeof payload.blockId === 'string' ? payload.blockId : '';
    const silent = Boolean(payload.silent);

    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isFocused()) {
      if (process.platform === 'win32' || process.platform === 'linux') {
        mainWindow.flashFrame(true);
      } else if (process.platform === 'darwin' && app.dock) {
        try {
          app.dock.bounce('informational');
        } catch {
          // ignore
        }
      }
    }

    if (!Notification.isSupported()) {
      return { ok: false, supported: false };
    }

    try {
      const notif = new Notification({
        title,
        body,
        icon: process.platform === 'darwin' ? MAC_ICON_PATH : ICON_PATH,
        silent,
        timeoutType: 'default',
      });

      notif.on('click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
          mainWindow.flashFrame(false);
          if (blockId) {
            mainWindow.webContents.send('cronoblock:notification-clicked', { blockId });
          }
        }
      });

      notif.show();
      return { ok: true, supported: true };
    } catch {
      return { ok: false, supported: true };
    }
  });

  ipcMain.handle('cronoblock:check-update', async (_event, options = {}) => {
    const current = getActiveAppInfo();
    const checkedAt = new Date().toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const customOrigin =
      typeof options.customOrigin === 'string'
        ? options.customOrigin.trim().replace(/\/+$/, '')
        : '';
    const githubToken =
      typeof options.githubToken === 'string' ? options.githubToken.trim() : '';

    const ghHeaders = githubToken ? { Authorization: `Bearer ${githubToken}` } : {};

    try {
      let remote = null;
      let bundleUrl = '';
      let installerUrl = '';
      let sourceLabel = 'GitHub';

      // 1. Optional user-configured custom server URL
      if (customOrigin) {
        sourceLabel = customOrigin;
        const customRes = await fetchJsonDirect(`${customOrigin}/version.json?t=${Date.now()}`);
        if (customRes.ok && customRes.data && typeof customRes.data.version === 'string') {
          remote = {
            version: customRes.data.version,
            versionCode:
              typeof customRes.data.versionCode === 'number' ? customRes.data.versionCode : 1,
            releasedAt: customRes.data.releasedAt,
            notes: customRes.data.notes,
          };
          bundleUrl = `${customOrigin}/${customRes.data.bundleAsset || 'CronoBlock-WebBundle.zip'}`;
        } else if (customRes.authWall) {
          return {
            status: 'private-repo',
            origin: customOrigin,
            checkedAt,
            reason:
              'La URL configurada requiere iniciar sesión en el navegador. Usa GitHub público o un servidor directo.',
          };
        }
      }

      // 2. Check GitHub Releases API + raw version.json (fast, direct, zero browser)
      if (!remote) {
        const [rawRes, releaseRes] = await Promise.all([
          fetchJsonDirect(`${GITHUB_RAW_VERSION_URL}?t=${Date.now()}`, ghHeaders).catch(
            () => null
          ),
          fetchJsonDirect(GITHUB_RELEASES_API_URL, ghHeaders).catch(() => null),
        ]);

        if (releaseRes && releaseRes.ok && releaseRes.data && Array.isArray(releaseRes.data.assets)) {
          const assets = releaseRes.data.assets;
          const bundleAsset = assets.find((a) => a.name === 'CronoBlock-WebBundle.zip');
          const setupAssetName =
            process.platform === 'darwin' ? 'CronoBlock-Mac.dmg' : 'CronoBlock-Setup.exe';
          const setupAsset = assets.find((a) => a.name === setupAssetName);
          const versionJsonAsset = assets.find((a) => a.name === 'version.json');

          if (bundleAsset) {
            bundleUrl = githubToken ? bundleAsset.url : bundleAsset.browser_download_url;
          }
          if (setupAsset) {
            installerUrl = githubToken ? setupAsset.url : setupAsset.browser_download_url;
          }

          if (versionJsonAsset) {
            const vUrl = githubToken
              ? versionJsonAsset.url
              : versionJsonAsset.browser_download_url;
            const vRes = await fetchJsonDirect(vUrl, {
              ...ghHeaders,
              Accept: 'application/octet-stream',
            }).catch(() => null);
            if (vRes && vRes.ok && vRes.data && typeof vRes.data.version === 'string') {
              remote = {
                version: vRes.data.version,
                versionCode:
                  typeof vRes.data.versionCode === 'number' ? vRes.data.versionCode : 1,
                releasedAt: vRes.data.releasedAt,
                notes: vRes.data.notes,
              };
            }
          }
        }

        if (!remote && rawRes && rawRes.ok && rawRes.data && typeof rawRes.data.version === 'string') {
          remote = {
            version: rawRes.data.version,
            versionCode:
              typeof rawRes.data.versionCode === 'number' ? rawRes.data.versionCode : 1,
            releasedAt: rawRes.data.releasedAt,
            notes: rawRes.data.notes,
          };
        }

        if (!remote) {
          const gotNotFound =
            (rawRes && (rawRes.status === 404 || rawRes.status === 401 || rawRes.status === 403)) ||
            (releaseRes &&
              (releaseRes.status === 404 ||
                releaseRes.status === 401 ||
                releaseRes.status === 403));

          if (gotNotFound) {
            return {
              status: 'private-repo',
              origin: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`,
              checkedAt,
              reason: githubToken
                ? 'El token configurado no tiene acceso al repositorio o aún no existe una compilación publicada.'
                : 'El repositorio de GitHub está en privado. Hazlo público en GitHub o agrega un token de solo lectura aquí abajo para actualizar directo dentro de la app.',
            };
          }

          return {
            status: 'error',
            origin: sourceLabel,
            errorMessage: 'No se pudo conectar con GitHub. Verifica tu conexión a internet.',
            checkedAt,
          };
        }
      }

      const hasNewer =
        remote.versionCode > current.versionCode ||
        compareSemver(remote.version, current.version) > 0;

      if (hasNewer) {
        return {
          status: 'update-available',
          origin: sourceLabel,
          remote,
          apkUrl: '',
          bundleUrl,
          installerUrl,
          canInstantUpdate: Boolean(bundleUrl),
          checkedAt,
        };
      }

      return {
        status: 'up-to-date',
        origin: sourceLabel,
        remote,
        checkedAt,
      };
    } catch {
      return {
        status: 'error',
        origin: 'GitHub',
        errorMessage: 'No se pudo consultar actualizaciones en este momento.',
        checkedAt,
      };
    }
  });

  ipcMain.handle('cronoblock:install-ota-update', async (_event, payload = {}) => {
    const { bundleUrl, installerUrl, version, versionCode, githubToken } = payload;
    const headers = {
      'User-Agent': 'CronoBlock-Desktop',
      ...(githubToken ? { Authorization: `Bearer ${githubToken}` } : {}),
    };

    try {
      if (bundleUrl) {
        sendProgress('downloading', 5, 'Descargando paquete ligero...');
        const res = await net.fetch(bundleUrl, {
          headers: {
            ...headers,
            Accept: 'application/octet-stream',
          },
        });
        if (!res.ok) {
          return { ok: false, error: `Error al descargar paquete (${res.status}).` };
        }

        const totalBytes = Number(res.headers.get('content-length')) || 0;
        const chunks = [];
        let receivedBytes = 0;

        if (res.body && typeof res.body.getReader === 'function') {
          const reader = res.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(Buffer.from(value));
              receivedBytes += value.byteLength;
              const pct = totalBytes
                ? Math.min(82, Math.max(8, Math.round((receivedBytes / totalBytes) * 82)))
                : Math.min(80, 15 + chunks.length * 5);
              sendProgress('downloading', pct, 'Descargando actualización...');
            }
          }
        } else {
          const ab = await res.arrayBuffer();
          chunks.push(Buffer.from(ab));
        }

        const zipBuffer = Buffer.concat(chunks);
        if (zipBuffer.length < 1024 || zipBuffer[0] !== 0x50 || zipBuffer[1] !== 0x4b) {
          return { ok: false, error: 'El paquete descargado no es un archivo ZIP válido.' };
        }

        sendProgress('extracting', 88, 'Aplicando actualización...');
        const { otaDir, otaTempDir, otaMetaPath } = getOtaPaths();
        fs.rmSync(otaTempDir, { recursive: true, force: true });
        extractZipBuffer(zipBuffer, otaTempDir);

        if (!fs.existsSync(path.join(otaTempDir, 'index.html'))) {
          fs.rmSync(otaTempDir, { recursive: true, force: true });
          return { ok: false, error: 'Paquete incompleto: falta index.html.' };
        }

        fs.rmSync(otaDir, { recursive: true, force: true });
        fs.renameSync(otaTempDir, otaDir);
        fs.writeFileSync(
          otaMetaPath,
          JSON.stringify(
            {
              version: String(version || BUNDLED_VERSION),
              versionCode: Number(versionCode) || BUNDLED_VERSION_CODE,
              updatedAt: new Date().toISOString(),
            },
            null,
            2
          )
        );

        sendProgress('reloading', 100, '¡Actualizado! Recargando CronoBlock...');
        setTimeout(() => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.reloadIgnoringCache();
          }
        }, 350);

        return { ok: true, mode: 'ota' };
      }

      if (installerUrl) {
        const isMac = process.platform === 'darwin';
        sendProgress(
          'downloading',
          10,
          isMac ? 'Descargando instalador para Mac (.dmg)...' : 'Descargando instalador de Windows...'
        );
        const res = await net.fetch(installerUrl, {
          headers: {
            ...headers,
            Accept: 'application/octet-stream',
          },
        });
        if (!res.ok) {
          return { ok: false, error: `Error al descargar instalador (${res.status}).` };
        }
        const ab = await res.arrayBuffer();
        const installerFileName = isMac
          ? `CronoBlock-Mac-v${version || 'latest'}.dmg`
          : `CronoBlock-Setup-v${version || 'latest'}.exe`;
        const installerPath = path.join(app.getPath('downloads'), installerFileName);
        fs.writeFileSync(installerPath, Buffer.from(ab));
        sendProgress(
          'reloading',
          100,
          isMac ? 'Abriendo imagen de disco (.dmg)...' : 'Abriendo instalador...'
        );
        await shell.openPath(installerPath);
        return { ok: true, mode: 'installer' };
      }

      return { ok: false, error: 'No se encontró archivo de actualización disponible.' };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'No se pudo completar la actualización.',
      };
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
