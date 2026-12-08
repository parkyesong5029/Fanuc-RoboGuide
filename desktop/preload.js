'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ElectronBridge', {
  isDesktop: true,
  version: '10.0.0',
  exportTpFolder: (files) => ipcRenderer.invoke('export-tp-folder', files)
});
