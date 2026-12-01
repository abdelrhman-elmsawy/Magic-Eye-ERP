const { spawn } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const vitePath = path.join(root, "node_modules", "vite", "bin", "vite.js");
const electronPath = require("electron");

let vite;
let electron;
let apiServer;
let shuttingDown = false;

function stopProcess(child) {
  if (!child || child.killed) return;
  child.kill();
}

function cleanup(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  stopProcess(electron);
  stopProcess(vite);
  apiServer?.close();
  process.exitCode = code;
}

function waitForServer(url, child, timeoutMs = 20000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const probe = () => {
      if (child.exitCode !== null) {
        reject(new Error("Vite exited before the test server became ready."));
        return;
      }
      http.get(url, (response) => {
        response.resume();
        if (response.statusCode && response.statusCode < 500) resolve();
        else retry();
      }).on("error", retry);
    };
    const retry = () => {
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error("Timed out waiting for Vite test server."));
        return;
      }
      setTimeout(probe, 250);
    };
    probe();
  });
}

async function main() {
  apiServer = http.createServer((request, response) => {
    response.setHeader("access-control-allow-origin", "http://127.0.0.1:4174");
    response.setHeader("access-control-allow-credentials", "true");
    response.setHeader("access-control-allow-methods", "GET, OPTIONS");
    response.setHeader("access-control-allow-headers", "Content-Type");
    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }
    if (request.url?.startsWith("/api/search/all/")) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({
        success: true,
        data: {
          products: [{ id: 11, name: "Keyboard", barcode: "KB-11", quantity: 4 }],
          customers: [{ id: 22, name: "Sample Customer", phone: "01000000000" }]
        }
      }));
      return;
    }
    response.writeHead(404);
    response.end();
  });
  await new Promise((resolve, reject) => {
    apiServer.once("error", reject);
    apiServer.listen(4175, "127.0.0.1", resolve);
  });

  vite = spawn(process.execPath, [vitePath, "--config", path.join(__dirname, "vite.config.mjs"), "--host", "127.0.0.1", "--port", "4174", "--strictPort"], {
    cwd: root,
    env: { ...process.env, VITE_API_URL: "http://127.0.0.1:4175/api" },
    stdio: "inherit",
    windowsHide: true
  });
  vite.once("error", (error) => {
    console.error("Could not start Vite:", error);
    cleanup(1);
  });

  await waitForServer("http://127.0.0.1:4174/tests/frontend/index.html", vite);

  const electronArgs = [path.join(__dirname, "electron")];
  if (process.platform === "linux") electronArgs.unshift("--no-sandbox", "--disable-gpu");
  electron = spawn(electronPath, electronArgs, {
    cwd: root,
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
    stdio: "inherit",
    windowsHide: true
  });

  electron.once("error", (error) => {
    console.error("Could not start Electron interaction runner:", error);
    cleanup(1);
  });
  electron.once("exit", (code) => cleanup(code ?? 1));
}

main().catch((error) => {
  console.error(error);
  cleanup(1);
});

process.on("SIGINT", () => cleanup(130));
process.on("SIGTERM", () => cleanup(143));
