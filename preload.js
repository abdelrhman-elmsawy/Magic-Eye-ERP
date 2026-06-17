const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld(
  "magicEye",
  Object.freeze({
    platform: process.platform,
    runtime: "electron"
  })
);
