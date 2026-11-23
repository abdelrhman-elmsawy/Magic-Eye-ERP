const { contextBridge } = require("electron");

const apiPortArgument = process.argv.find((argument) =>
  argument.startsWith("--magic-eye-api-port=")
);
const apiPort = Number(apiPortArgument?.split("=").pop());

contextBridge.exposeInMainWorld(
  "magicEye",
  Object.freeze({
    platform: process.platform,
    runtime: "electron",
    apiBaseUrl: Number.isInteger(apiPort) && apiPort > 0
      ? `http://127.0.0.1:${apiPort}/api`
      : null
  })
);
