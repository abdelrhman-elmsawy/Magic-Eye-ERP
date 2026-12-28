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
 * Resolve the per-install desktop data directory.
 * Portable Windows executables store their data in a sibling MagicEyeData
 * directory so every fresh machine/USB starts completely isolated and clean.
 */
function resolveDesktopDataDirectory({
  userDataPath,
  portableExecutableDir = process.env.PORTABLE_EXECUTABLE_DIR,
  pathApi = path
}) {
  if (typeof portableExecutableDir === "string" && portableExecutableDir.trim() !== "") {
    return pathApi.join(portableExecutableDir.trim(), "MagicEyeData");
  }
  return userDataPath;
}

/**
 * Prepare the per-user desktop data directory before the backend process starts.
 * Existing databases are never copied over or reset; new installs can either
 * launch into the Clean-Slate Setup Wizard (setupWizard: true) or generate
 * legacy one-time admin credentials.
 */
function configureFirstRun({
  dataDirectory,
  resourcesPath,
  isPackaged,
  setupWizard = false,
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
  delete env.CLEAN_SLATE_SETUP;

  const isNewDatabase = !fileSystem.existsSync(databasePath);
  let firstRunCredentials = null;

  if (isNewDatabase) {
    if (setupWizard) {
      // Fresh zeroed-out database: user creates company, branch, currency, and
      // owner credentials interactively in the First-Run Setup Wizard.
      env.CLEAN_SLATE_SETUP = "1";
      delete env.ADMIN_USER;
      delete env.ADMIN_PASS;
    } else {
      // Copy a packaged legacy seed only into a new installation, never over user data.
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
    setupWizard: Boolean(isNewDatabase && setupWizard),
    firstRunCredentials
  };
}

module.exports = { configureFirstRun, resolveDesktopDataDirectory };
