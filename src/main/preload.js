const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  setGrindLock: (enabled) => ipcRenderer.send('set-grind-lock', enabled),
  releaseGrindLock: () => ipcRenderer.send('release-grind-lock'),
  onCloseBlocked: (cb) => ipcRenderer.on('grind-close-blocked', cb),
  offCloseBlocked: (cb) => ipcRenderer.removeListener('grind-close-blocked', cb),
});
