const { contextBridge, ipcRenderer, webUtils } = require('electron')

contextBridge.exposeInMainWorld('sori', {
  call: (method, params = {}) => ipcRenderer.invoke('sori:call', method, params),
  drop: (files, { model, lang }) => ipcRenderer.invoke('sori:drop',
    files.map(file => webUtils.getPathForFile(file)), { model, lang }),
  onEvent: callback => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('sori:event', listener)
    return () => ipcRenderer.removeListener('sori:event', listener)
  }
})
