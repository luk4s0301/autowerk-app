const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('autowerkDesktop', {
  getConfig: () => ipcRenderer.invoke('desktop:get-config'),
  testConnection: (url) => ipcRenderer.invoke('desktop:test-connection', url),
  connectRemote: (url) => ipcRenderer.invoke('desktop:connect-remote', url),
  startLocalMode: () => ipcRenderer.invoke('desktop:start-local'),
  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', url),
  getAppInfo: () => ipcRenderer.invoke('desktop:app-info'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-updates'),
});
