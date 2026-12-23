"use strict";

const { execFileSync } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

function restrictWindowsSecretPermissions(secretPath, env = process.env) {
  if (process.platform !== "win32") return;
  const username = env.USERNAME || process.env.USERNAME;
  if (!username) return;
  try {
    execFileSync(
      "icacls",
      [secretPath, "/inheritance:r", "/grant:r", `${username}:(R,W)`],
      { stdio: "ignore", windowsHide: true }
    );
  } catch (error) {
    // Non-fatal fallback: keep startup working on restricted environments, but surface ACL failure without secrets.
    console.warn(`[FirstRun] Could not restrict Windows ACLs on jwt-secret: ${error?.message || "unknown error"}`);
  }
}

/**
 * Prepare the per-user desktop data directory before the backend process starts.
 * Existing databases are never copied over or reset; credentials are generated
 * only when a new database is detected.
 */
function configureFirstRun({
  dataDirectory,
  resourcesPath,
  isPackaged,
  env = process.env,
  fileSystem = fs,
  pathApi = path,
  cryptoApi = crypto
}) {
  if (typeof dataDirectory !== "string" || dataDirectory.trim() === "") {
    throw new TypeError("A valid Electron userData directory is required");
  }

  fileSystem.mkdirSync(dataDirectory, { recursive: true });

  const databasePath = pathApi.join(dataDirectory, "database.db");
  const secretPath = pathApi.join(dataDirectory, "jwt-secret");
  const bundledDatabasePath = pathApi.join(
    resourcesPath || "",
    "app.asar",
    "backend",
    "database-seed.db"
  );

  env.DB_FILE = databasePath;
  env.APP_DATA_DIR = dataDirectory;
  env.ELECTRON_APP_ORIGIN = isPackaged
    ? "magic-eye://erp"
    : "http://127.0.0.1:3000";
  delete env.RESET_ADMIN_PASSWORD;

  // Copy a packaged legacy seed only into a new installation, never over user data.
  const isNewDatabase = !fileSystem.existsSync(databasePath);
  let firstRunCredentials = null;

  if (isNewDatabase) {
    if (isPackaged && fileSystem.existsSync(bundledDatabasePath)) {
      fileSystem.copyFileSync(bundledDatabasePath, databasePath);
      env.RESET_ADMIN_PASSWORD = "1";
    }

    firstRunCredentials = {
      username: "admin",
      password: cryptoApi.randomBytes(18).toString("base64url")
    };
    env.ADMIN_USER = firstRunCredentials.username;
    env.ADMIN_PASS = firstRunCredentials.password;
  }

  if (isNewDatabase || !fileSystem.existsSync(secretPath)) {
    env.JWT_SECRET = cryptoApi.randomBytes(48).toString("hex");
    fileSystem.writeFileSync(secretPath, env.JWT_SECRET, { mode: 0o600 });
    restrictWindowsSecretPermissions(secretPath, env);
  } else {
    env.JWT_SECRET = fileSystem.readFileSync(secretPath, "utf8").trim();
  }

  return {
    databasePath,
    secretPath,
    bundledDatabasePath,
    isNewDatabase,
    firstRunCredentials
  };
}

module.exports = { configureFirstRun };
