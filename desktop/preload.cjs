const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("nexaDesktop", Object.freeze({
  platform: process.platform,
  isDesktop: true,
}));
