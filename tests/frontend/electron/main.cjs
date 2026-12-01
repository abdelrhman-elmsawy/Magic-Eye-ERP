const { app, BrowserWindow, ipcMain } = require("electron");

let windowRef;
let finished = false;

function finish(code) {
  if (finished) return;
  finished = true;
  app.exit(code);
}

app.whenReady().then(() => {
  windowRef = new BrowserWindow({
    show: false,
    width: 1280,
    height: 900,
    webPreferences: {
      preload: __dirname + "/preload.cjs",
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  windowRef.webContents.on("console-message", (event) => {
    if (event.level >= 2) {
      console.error(
        "[renderer]",
        event.message,
        "source:",
        event.sourceId || "unknown",
        "line:",
        event.lineNumber ?? "unknown"
      );
    }
  });
  windowRef.webContents.on("did-finish-load", () => {
    console.log("Frontend test page loaded:", windowRef.webContents.getURL());
  });
  windowRef.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    console.error("Frontend test page failed to load:", {
      errorCode,
      errorDescription,
      validatedURL,
      isMainFrame
    });
    if (isMainFrame) finish(1);
  });
  windowRef.webContents.on("render-process-gone", (_event, details) => {
    console.error("Frontend test renderer exited:", details.reason);
    finish(1);
  });

  ipcMain.once("frontend-test-results", (_event, results) => {
    console.log("FRONTEND_TEST_RESULTS=" + JSON.stringify(results));
    const failed = results.filter((item) => item.status !== "passed");
    finish(failed.length ? 1 : 0);
  });

  windowRef.loadURL("http://127.0.0.1:4174/tests/frontend/index.html");
});

app.on("window-all-closed", () => {
  if (!finished) finish(1);
});

setTimeout(() => {
  if (!finished) {
    console.error("Frontend interaction tests timed out after 60 seconds.");
    finish(1);
  }
}, 60000);
