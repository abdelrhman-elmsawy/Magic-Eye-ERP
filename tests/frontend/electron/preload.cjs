const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("testBridge", Object.freeze({
  report(results) {
    ipcRenderer.send("frontend-test-results", results);
  }
}));
