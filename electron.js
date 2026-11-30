const {
  app,
  BrowserWindow,
  dialog,
  shell,
  protocol,
  net: electronNet
} = require("electron");

const path =
  require("path");

const fs =
  require("fs");

const http =
  require("http");

const nodeNet =
  require("net");

const crypto =
  require("crypto");

const { pathToFileURL } =
  require("url");

const { resolvePackagedAssetPath, isAllowedAppNavigation, isAllowedExternalUrl } = require("./desktop/runtimeSafety");
const { createBackendSupervisor } = require("./desktop/backendSupervisor");

const {
  fork
} = require("child_process");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "magic-eye",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
]);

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
let backendSupervisor = null;
let backendHasStarted = false;
let quitRequested = false;
let quitApproved = false;
let firstRunCredentials = null;
let runtimeLogPath = null;

let PORT = 5000;
const isDev = !app.isPackaged;

let failCount = 0;

/* =====================================
   HELPERS
===================================== */

function log(...msg) {
  const line = `[${new Date().toISOString()}] [Electron] ${msg.map((part) => part instanceof Error ? part.stack || part.message : String(part)).join(" ")}`;
  console.log(
    line
  );
  try {
    if (runtimeLogPath) fs.appendFileSync(runtimeLogPath, `${line}\n`);
  } catch {}
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const probe = nodeNet.createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => {
      probe.close(() => resolve(true));
    });
  });
}

async function findAvailablePort(start = 5000, attempts = 100) {
  for (let offset = 0; offset < attempts; offset += 1) {
    const candidate = start + offset;
    if (await isPortAvailable(candidate)) return candidate;
  }
  throw new Error("No free local port is available for the app server.");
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

function frontendURL() {
  if (isDev) {
    return "http://127.0.0.1:3000";
  }
  return "magic-eye://erp/index.html";
}

function backendPath() {
  if (app.isPackaged) {
    return path.join(
      process.resourcesPath,
      "app.asar",
      "backend",
      "server.js"
    );
  }

  return path.join(
    __dirname,
    "backend",
    "server.js"
  );
}

/* =====================================
   BACKEND
===================================== */

function startBackend() {
  process.env.PORT = String(PORT);

  if (!backendSupervisor) {
    backendSupervisor = createBackendSupervisor({
      spawn: () => fork(
        backendPath(),
        [],
        {
          silent: true,
          env: { ...process.env }
        }
      ),
      onSpawn: (child) => {
        backendProcess = child;
        child.stdout?.on("data", (chunk) => log("Backend:", chunk.toString().trimEnd()));
        child.stderr?.on("data", (chunk) => log("Backend error:", chunk.toString().trimEnd()));
        log("Backend started");
        if (backendHasStarted) {
          waitForServer()
            .then(() => backendSupervisor?.markHealthy())
            .catch((error) => log("Backend recovery health check failed:", error));
        }
      },
      onError: (error) => log("Backend process error:", error),
      onExit: ({ code, signal, restartScheduled }) => {
        backendProcess = null;
        log("Backend exited:", code, signal || "", restartScheduled ? "(restart scheduled)" : "");
      },
      onFatal: (error) => {
        log("Backend restart budget exhausted:", error);
        dialog.showErrorBox(
          "Backend Error",
          "The application server stopped unexpectedly and could not be restarted. Save any open work and restart Magic Eye ERP."
        );
        app.quit();
      },
      log
    });
  }

  backendSupervisor.start();
}

function stopBackend() {
  return backendSupervisor
    ? backendSupervisor.stop()
    : Promise.resolve();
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
        if (backendProcess && (backendProcess.exitCode !== null || backendProcess.signalCode !== null)) {
          reject(new Error(`Backend process exited during startup (code: ${backendProcess.exitCode}, signal: ${backendProcess.signalCode}).`));
          return;
        }

        const req =
          http.get(
            `http://127.0.0.1:${PORT}/health`,
            (response) => {
              let body = "";
              response.setEncoding("utf8");
              response.on("data", (chunk) => { body += chunk; });
              response.on("end", () => {
                try {
                  const health = JSON.parse(body);
                  if (response.statusCode === 200 && health.success && health.db === "ok") {
                    resolve();
                    return;
                  }
                } catch {}
                retry();
              });
            }
          );

        req.on(
          "error",
          retry
        );

        req.setTimeout(
          1500,
          () =>
            req.destroy()
        );
      }

      function retry() {
        tries++;
        if (tries >= retries) {
          reject(new Error(`Backend failed to become healthy on port ${PORT}. Check the app logs for details.`));
          return;
        }
        setTimeout(check, 500);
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
        sandbox: true,
        contextIsolation: true, // Explicitly set for splash window
        nodeIntegration: false  // Explicitly set for splash window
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
        additionalArguments: [`--magic-eye-api-port=${PORT}`],
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        devTools: isDev
      }
    });

  mainWindow.webContents.on("will-redirect", (event, url) => {
    if (isAllowedAppNavigation(url, isDev)) return;
    event.preventDefault();
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url).catch((error) => log("External redirect failed:", error));
    }
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (isAllowedAppNavigation(url, isDev)) return;
    event.preventDefault();
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url).catch((error) => log("External navigation failed:", error));
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      if (isAllowedExternalUrl(url)) {
        shell.openExternal(url).catch((error) => log("External navigation failed:", error));
      }
    } catch {}
    return { action: "deny" };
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

function waitForMainWindowReady(window, timeoutMs = 15000) {
  if (!window || window.isDestroyed()) {
    return Promise.reject(new Error("Main window is unavailable."));
  }

  if (window.isVisible()) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const finish = (error) => {
      clearTimeout(timeout);
      window.removeListener("ready-to-show", onReady);
      window.removeListener("closed", onClosed);
      if (error) reject(error);
      else resolve();
    };

    const onReady = () => finish();
    const onClosed = () => finish(new Error("Main window closed before it became ready."));
    const timeout = setTimeout(
      () => finish(new Error("Main window did not become ready in time.")),
      timeoutMs
    );

    window.once("ready-to-show", onReady);
    window.once("closed", onClosed);
  });
}

/* =====================================
   READY
===================================== */

app.whenReady().then(
  async () => {
    if (app.isPackaged) {
      const buildDirectory = path.join(
        process.resourcesPath,
        "app.asar",
        "build"
      );

      protocol.handle("magic-eye", async (request) => {
        let filePath;
        try {
          filePath = resolvePackagedAssetPath(buildDirectory, request.url);
        } catch (error) {
          log("Rejected packaged asset request:", error.message);
          return new Response("Not found", { status: 404 });
        }

        try {
          const response = await electronNet.fetch(pathToFileURL(filePath).href);
          if (!response.ok) {
            return new Response("Not found", { status: response.status === 404 ? 404 : 500 });
          }
          return response;
        } catch (error) {
          log("Packaged asset load failed:", error);
          return new Response("Asset unavailable", { status: 500 });
        }
      });
    }

    // Keep SQLite outside app.asar so packaged builds can write and retain data.
    const dataDirectory = app.getPath("userData");
    fs.mkdirSync(dataDirectory, { recursive: true });
    const logDirectory = path.join(dataDirectory, "logs");
    fs.mkdirSync(logDirectory, { recursive: true });
    runtimeLogPath = path.join(logDirectory, "desktop.log");
    PORT = await findAvailablePort(5000);
    log(`Using local backend port ${PORT}`);
    process.env.DB_FILE = path.join(dataDirectory, "database.db");
    process.env.APP_DATA_DIR = dataDirectory;
    process.env.ELECTRON_APP_ORIGIN = app.isPackaged
      ? "magic-eye://erp"
      : "http://127.0.0.1:3000";
    delete process.env.RESET_ADMIN_PASSWORD;

    const bundledDatabase = path.join(
      process.resourcesPath,
      "app.asar",
      "backend",
      "database-seed.db"
    );

    // Seed a new installation with the reviewed store data. A missing database
    // also means any token issued against an earlier database must be revoked.
    const isNewDatabase = !fs.existsSync(process.env.DB_FILE);
    if (isNewDatabase) {
      if (app.isPackaged && fs.existsSync(bundledDatabase)) {
        fs.copyFileSync(
          bundledDatabase,
          process.env.DB_FILE
        );
        process.env.RESET_ADMIN_PASSWORD = "1";
      }

      firstRunCredentials = {
        username: "admin",
        password: crypto.randomBytes(18).toString("base64url")
      };
      process.env.ADMIN_USER = firstRunCredentials.username;
      process.env.ADMIN_PASS = firstRunCredentials.password;
    }

    const secretPath = path.join(dataDirectory, "jwt-secret");
    if (isNewDatabase || !fs.existsSync(secretPath)) {
      process.env.JWT_SECRET = crypto.randomBytes(48).toString("hex");
      fs.writeFileSync(secretPath, process.env.JWT_SECRET, { mode: 0o600 });
    } else {
      process.env.JWT_SECRET = fs.readFileSync(secretPath, "utf8").trim();
    }

    createSplash();

    startBackend();

    try {
      await waitForServer();
      backendSupervisor?.markHealthy();
      backendHasStarted = true;

      createMainWindow();

      if (firstRunCredentials) {
        await waitForMainWindowReady(mainWindow);
        log("Displaying first-run admin credentials dialog");
        await dialog.showMessageBox(mainWindow, {
          type: "info",
          title: "بيانات دخول المدير لأول تشغيل",
          message: "تم إنشاء حساب المدير. احفظ كلمة المرور في مكان آمن؛ لن تظهر مرة أخرى.",
          detail: `اسم المستخدم: ${firstRunCredentials.username}\nكلمة المرور: ${firstRunCredentials.password}`,
          buttons: ["فهمت، افتح البرنامج"]
        });
        log("First-run admin credentials dialog acknowledged");
        firstRunCredentials = null;
      }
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
  (event) => {
    if (quitApproved) return;

    event.preventDefault();
    if (quitRequested) return;
    quitRequested = true;

    stopBackend().finally(() => {
      quitApproved = true;
      app.quit();
    });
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
