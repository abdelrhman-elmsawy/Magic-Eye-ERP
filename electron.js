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
const { waitForBackendHealth } = require("./desktop/backendHealth");
const { configureFirstRun, resolveDesktopDataDirectory } = require("./desktop/firstRunSetup");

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

if (process.env.ELECTRON_DISABLE_GPU === "1") {
  app.disableHardwareAcceleration();
}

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
      spawn: () => {
        const childEnv = { ...process.env };
        const child = fork(
          backendPath(),
          [],
          {
            silent: true,
            env: childEnv
          }
        );
        // Clear one-time bootstrap secrets from the Electron main process environment after handoff.
        delete process.env.ADMIN_PASS;
        delete process.env.RESET_ADMIN_PASSWORD;
        return child;
      },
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

function checkBackendHealth() {
  return new Promise((resolve, reject) => {
    const req = http.get(
      `http://127.0.0.1:${PORT}/health`,
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => { body += chunk; });
        response.on("end", () => {
          try {
            const health = JSON.parse(body);
            resolve(response.statusCode === 200 && health.success && health.db === "ok");
          } catch {
            resolve(false);
          }
        });
      }
    );

    req.on("error", reject);
    req.setTimeout(1500, () => req.destroy(new Error("Backend health request timed out.")));
  });
}

function waitForServer(retries = 40) {
  return waitForBackendHealth({
    retries,
    retryDelayMs: 500,
    port: PORT,
    checkHealth: checkBackendHealth
  });
}

/* =====================================
   SPLASH
===================================== */

function createSplash() {
  const pkgVersion = (() => {
    try {
      return require("./package.json").version || "7.5.1";
    } catch {
      return "7.5.1";
    }
  })();

  splashWindow =
    new BrowserWindow({
      width: 500,
      height: 340,
      frame: false,
      resizable: false,
      movable: false,
      alwaysOnTop: true,
      center: true,
      show: false,
      roundedCorners: true,
      backgroundColor:
        "#0b1120",
      icon:
        iconPath(),
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    });

  splashWindow.once("ready-to-show", () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.show();
    }
  });

  splashWindow.loadURL(
    "data:text/html;charset=utf-8," +
      encodeURIComponent(`<!doctype html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="utf-8" />
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          html, body {
            width: 100%;
            height: 100%;
            overflow: hidden;
            font-family: "Segoe UI", Tahoma, Inter, Arial, sans-serif;
            color: #f8fafc;
            background:
              radial-gradient(circle at 15% 18%, rgba(99, 102, 241, 0.28), transparent 46%),
              radial-gradient(circle at 85% 88%, rgba(16, 185, 129, 0.16), transparent 42%),
              linear-gradient(145deg, #0b1120 0%, #0f172a 55%, #111c30 100%);
            display: flex;
            align-items: center;
            justify-content: center;
            user-select: none;
          }
          .shell {
            width: 100%;
            height: 100%;
            padding: 34px 40px 28px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: space-between;
            border: 1px solid rgba(148, 163, 184, 0.16);
            border-radius: 16px;
          }
          .brand {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 14px;
            margin-top: 8px;
          }
          .logo-wrap {
            position: relative;
            width: 72px;
            height: 72px;
            border-radius: 20px;
            background: linear-gradient(135deg, #4f46e5 0%, #6366f1 55%, #818cf8 100%);
            box-shadow: 0 14px 36px rgba(79, 70, 229, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.3);
            display: grid;
            place-items: center;
          }
          .logo-wrap svg {
            width: 38px;
            height: 38px;
          }
          .title {
            font-size: 24px;
            font-weight: 800;
            letter-spacing: -0.02em;
            color: #f8fafc;
            direction: ltr;
          }
          .subtitle {
            font-size: 13px;
            color: #94a3b8;
            margin-top: -8px;
          }
          .loader-zone {
            width: 100%;
            max-width: 320px;
            display: flex;
            flex-direction: column;
            gap: 12px;
            align-items: center;
          }
          .status-row {
            display: flex;
            align-items: center;
            gap: 9px;
            font-size: 13px;
            color: #cbd5e1;
          }
          .spinner {
            width: 14px;
            height: 14px;
            border-radius: 50%;
            border: 2px solid rgba(129, 140, 248, 0.25);
            border-top-color: #818cf8;
            animation: spin 0.8s linear infinite;
            flex-shrink: 0;
          }
          .track {
            width: 100%;
            height: 4px;
            border-radius: 999px;
            background: rgba(148, 163, 184, 0.16);
            overflow: hidden;
            position: relative;
          }
          .bar {
            position: absolute;
            top: 0;
            left: -45%;
            width: 45%;
            height: 100%;
            border-radius: 999px;
            background: linear-gradient(90deg, #6366f1, #a5b4fc, #34d399);
            animation: slide 1.5s ease-in-out infinite;
          }
          .status-en {
            font-size: 11px;
            color: #64748b;
            direction: ltr;
            letter-spacing: 0.02em;
          }
          .footer {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 11px;
            color: #64748b;
            direction: ltr;
          }
          .badge {
            padding: 3px 9px;
            border-radius: 999px;
            background: rgba(99, 102, 241, 0.14);
            border: 1px solid rgba(129, 140, 248, 0.26);
            color: #c7d2fe;
            font-weight: 600;
            font-size: 11px;
          }
          @keyframes spin { to { transform: rotate(360deg); } }
          @keyframes slide {
            0% { left: -45%; width: 40%; }
            50% { width: 55%; }
            100% { left: 100%; width: 40%; }
          }
        </style>
      </head>
      <body>
        <div class="shell">
          <div class="brand">
            <div class="logo-wrap" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
            </div>
            <div class="title">Magic Eye ERP</div>
            <div class="subtitle">نظام إدارة المؤسسة والمبيعات والمحاسبة</div>
          </div>

          <div class="loader-zone">
            <div class="status-row">
              <span class="spinner" aria-hidden="true"></span>
              <span>جارٍ تشغيل الخادم المحلي وتهيئة النظام...</span>
            </div>
            <div class="track" aria-hidden="true">
              <div class="bar"></div>
            </div>
            <div class="status-en">Starting local server &amp; workspace...</div>
          </div>

          <div class="footer">
            <span>Magic Eye</span>
            <span class="badge">v${pkgVersion}</span>
          </div>
        </div>
      </body>
      </html>`)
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
    // Portable builds use a sibling MagicEyeData folder so every machine starts clean.
    const dataDirectory = resolveDesktopDataDirectory({
      userDataPath: app.getPath("userData"),
      portableExecutableDir: process.env.PORTABLE_EXECUTABLE_DIR
    });
    fs.mkdirSync(dataDirectory, { recursive: true });
    const logDirectory = path.join(dataDirectory, "logs");
    fs.mkdirSync(logDirectory, { recursive: true });
    runtimeLogPath = path.join(logDirectory, "desktop.log");
    PORT = await findAvailablePort(5000);
    log(`Using local backend port ${PORT}`);

    const firstRun = configureFirstRun({
      dataDirectory,
      resourcesPath: process.resourcesPath,
      isPackaged: app.isPackaged,
      setupWizard: process.env.LEGACY_AUTO_ADMIN !== "1"
    });
    firstRunCredentials = firstRun.firstRunCredentials;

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
