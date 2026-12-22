'use strict';
const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('desktopApp', {
  onRequestExit: callback => {
    const handler = () => {
      ipcRenderer.send('app:ack-exit-modal');
      callback();
    };
    ipcRenderer.on('app:request-exit', handler);
    return () => ipcRenderer.removeListener('app:request-exit', handler);
  },
  confirmExit: () => ipcRenderer.send('app:confirm-exit'),
  cancelExit: () => ipcRenderer.send('app:cancel-exit'),
  openFolder: dir => ipcRenderer.invoke('app:open-folder', dir),
  toggleWidget: () => ipcRenderer.invoke('widget:toggle'),
  setWidgetAlwaysOnTop: flag => ipcRenderer.invoke('widget:set-always-on-top', Boolean(flag)),
  setWidgetCollapsed: collapsed => ipcRenderer.invoke('widget:set-collapsed', Boolean(collapsed)),
  openMainRoute: routeUrl => ipcRenderer.invoke('widget:open-main-route', String(routeUrl || '/')),
  hideWidget: () => ipcRenderer.invoke('widget:hide'),
});
