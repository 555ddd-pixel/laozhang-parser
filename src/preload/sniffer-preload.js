'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('snifferAPI', {
  onMedia: (cb) => ipcRenderer.on('sniffer:media', (_e, item) => cb(item)),
  onDownloaded: (cb) => ipcRenderer.on('sniffer:downloaded', (_e, res) => cb(res)),
  download: (item) => ipcRenderer.send('sniffer:download', item),
  setPage: (page, webContentsId) => ipcRenderer.send('sniffer:page', { page, webContentsId }),
});
