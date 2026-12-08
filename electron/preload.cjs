const { contextBridge, ipcRenderer } = require('electron');

let supportsWindowTranslucency = false;
try {
  supportsWindowTranslucency = Boolean(ipcRenderer.sendSync('cronoblock:supports-translucency'));
} catch {
  supportsWindowTranslucency = false;
}

contextBridge.exposeInMainWorld('cronoblockDesktop', {
  isDesktop: true,
  platform: process.platform,
  supportsWindowTranslucency,
  version: '1.3.0',
  versionCode: 3,
  setWindowTheme: (payload) => {
    if (!payload || typeof payload !== 'object') return;
    ipcRenderer.send('cronoblock:set-window-theme', payload);
  },
  showNotification: (payload) =>
    ipcRenderer.invoke('cronoblock:show-notification', payload || {}),
  onNotificationClicked: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('cronoblock:notification-clicked', handler);
    return () => {
      ipcRenderer.removeListener('cronoblock:notification-clicked', handler);
    };
  },
  getAppInfo: () => ipcRenderer.invoke('cronoblock:get-app-info'),
  checkForUpdate: (options) => ipcRenderer.invoke('cronoblock:check-update', options || {}),
  installOtaUpdate: (payload) =>
    ipcRenderer.invoke('cronoblock:install-ota-update', payload || {}),
  onUpdateProgress: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('cronoblock:update-progress', handler);
    return () => {
      ipcRenderer.removeListener('cronoblock:update-progress', handler);
    };
  },
});
