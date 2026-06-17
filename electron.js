const {
  app,
  BrowserWindow,
  dialog
} = require("electron");

const path =
  require("path");

const fs =
  require("fs");

const http =
  require("http");

const crypto =
  require("crypto");

const {
  fork
} = require("child_process");

/* =====================================
   SINGLE INSTANCE
===================================== */

const gotLock =
  app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
}

app.disableHardwareAcceleration();

/* =====================================
   GLOBALS
===================================== */

let mainWindow = null;
let splashWindow = null;
let backendProcess = null;

const PORT = 5000;
const isDev = !app.isPackaged;

let failCount = 0;

/* =====================================
   HELPERS
===================================== */

function log(...msg) {
  console.log(
    "[Electron]",
    ...msg
  );
}

function iconPath() {
  return path.join(
    __dirname,
    "public",
    "favicon.ico"
  );
}

function preloadPath() {
  return path.join(
    __dirname,
    "preload.js"
  );
}

function backendPath() {
  return isDev
    ? path.join(
        __dirname,
        "backend",
        "server.js"
      )
    : path.join(
        process.resourcesPath,
        "backend",
        "server.js"
      );
}

function ensureJwtSecret() {
  if (
    process.env.JWT_SECRET &&
    process.env.JWT_SECRET !==
      "CHANGE_THIS_SECRET"
  ) {
    return;
  }

  const dir =
    app.getPath("userData");

  const file =
    path.join(
      dir,
      "auth.secret"
    );

  try {
    if (
      fs.existsSync(file)
    ) {
      process.env.JWT_SECRET =
        fs
          .readFileSync(
            file,
            "utf8"
          )
          .trim();
    }

    if (
      !process.env.JWT_SECRET
    ) {
      process.env.JWT_SECRET =
        crypto
          .randomBytes(48)
          .toString("hex");

      fs.mkdirSync(
        dir,
        {
          recursive: true
        }
      );

      fs.writeFileSync(
        file,
        process.env.JWT_SECRET,
        {
          encoding: "utf8",
          mode: 0o600
        }
      );
    }
  } catch (err) {
    dialog.showErrorBox(
      "Security Error",
      `Failed to initialize authentication secret: ${err.message}`
    );

    app.quit();
  }
}

function frontendURL() {
  if (isDev) {
    return "http://localhost:3000";
  }

  const p = path.join(
    process.resourcesPath,
    "app.asar",
    "build",
    "index.html"
  );

  return `file://${p}`;
}

/* =====================================
   BACKEND
===================================== */

function startBackend() {
  process.env.PORT =
    String(PORT);

  ensureJwtSecret();

  try {
    backendProcess =
      fork(
        backendPath(),
        [],
        {
          silent: false
        }
      );

    backendProcess.on(
      "exit",
      (code) =>
        log(
          "Backend exited:",
          code
        )
    );

    backendProcess.on(
      "error",
      (err) =>
        dialog.showErrorBox(
          "Backend Error",
          err.message
        )
    );

    log(
      "Backend started"
    );
  } catch (err) {
    dialog.showErrorBox(
      "Backend Error",
      err.message
    );

    app.quit();
  }
}

function stopBackend() {
  try {
    if (
      backendProcess &&
      !backendProcess.killed
    ) {
      backendProcess.kill(
        "SIGTERM"
      );
    }
  } catch {}
}

/* =====================================
   WAIT SERVER
===================================== */

function waitForServer(
  retries = 40
) {
  return new Promise(
    (
      resolve,
      reject
    ) => {
      let tries = 0;

      function check() {
        const req =
          http.get(
            `http://127.0.0.1:${PORT}`,
            () =>
              resolve()
          );

        req.on(
          "error",
          () => {
            tries++;

            if (
              tries >=
              retries
            ) {
              reject(
                new Error(
                  "Backend failed to start"
                )
              );
              return;
            }

            setTimeout(
              check,
              500
            );
          }
        );

        req.setTimeout(
          1500,
          () =>
            req.destroy()
        );
      }

      check();
    }
  );
}

/* =====================================
   SPLASH
===================================== */

function createSplash() {
  splashWindow =
    new BrowserWindow({
      width: 460,
      height: 300,
      frame: false,
      resizable: false,
      movable: false,
      alwaysOnTop: true,
      center: true,
      backgroundColor:
        "#0f172a",
      icon:
        iconPath(),
      webPreferences: {
        sandbox: true
      }
    });

  splashWindow.loadURL(
    "data:text/html;charset=utf-8," +
      encodeURIComponent(`
      <html>
      <body style="margin:0;background:#0f172a;color:#fff;display:flex;justify-content:center;align-items:center;height:100vh;font-family:Arial">
      <div style="text-align:center">
      <div style="width:74px;height:74px;background:#6366f1;border-radius:22px;display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:bold;margin:auto">M</div>
      <h2>Magic Eye ERP</h2>
      <p style="opacity:.7">Loading system...</p>
      </div>
      </body>
      </html>
      `)
  );
}

/* =====================================
   MAIN
===================================== */

function createMainWindow() {
  mainWindow =
    new BrowserWindow({
      width: 1450,
      height: 920,
      minWidth: 1100,
      minHeight: 700,
      show: false,
      autoHideMenuBar: true,
      backgroundColor:
        "#0f172a",
      icon:
        iconPath(),

      webPreferences: {
        preload:
          preloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        devTools: isDev
      }
    });

  mainWindow.loadURL(
    frontendURL()
  );

  if (isDev) {
    mainWindow.webContents.openDevTools({
      mode: "detach"
    });
  }

  mainWindow.once(
    "ready-to-show",
    () => {
      splashWindow?.close();
      splashWindow = null;

      mainWindow.maximize();
      mainWindow.show();
      mainWindow.focus();
    }
  );

  mainWindow.webContents.on(
    "did-fail-load",
    () => {
      failCount++;

      if (
        failCount <= 5
      ) {
        setTimeout(
          () =>
            mainWindow?.reload(),
          1500
        );
      } else {
        dialog.showErrorBox(
          "Load Error",
          "Frontend failed to load."
        );
      }
    }
  );

  mainWindow.on(
    "closed",
    () => {
      mainWindow = null;
    }
  );
}

/* =====================================
   READY
===================================== */

app.whenReady().then(
  async () => {
    createSplash();

    startBackend();

    try {
      await waitForServer();

      createMainWindow();
    } catch (err) {
      splashWindow?.close();

      dialog.showErrorBox(
        "Startup Error",
        err.message
      );

      app.quit();
    }
  }
);

/* =====================================
   EVENTS
===================================== */

app.on(
  "second-instance",
  () => {
    if (mainWindow) {
      if (
        mainWindow.isMinimized()
      ) {
        mainWindow.restore();
      }

      mainWindow.focus();
    }
  }
);

app.on(
  "window-all-closed",
  () => {
    if (
      process.platform !==
      "darwin"
    ) {
      app.quit();
    }
  }
);

app.on(
  "before-quit",
  () => {
    stopBackend();
  }
);

app.on(
  "activate",
  () => {
    if (
      BrowserWindow.getAllWindows()
        .length === 0
    ) {
      createMainWindow();
    }
  }
);

app.on(
  "render-process-gone",
  (
    _e,
    _wc,
    details
  ) => {
    dialog.showErrorBox(
      "Renderer Error",
      details.reason ||
        "Renderer crashed."
    );
  }
);
