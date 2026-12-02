"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { configureFirstRun } = require("../../desktop/firstRunSetup");

function makeDirectory(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("fresh install generates one-time credentials and a private per-install JWT secret", () => {
  const root = makeDirectory("magic-eye-first-run-");
  const dataDirectory = path.join(root, "user-data");
  const env = {
    RESET_ADMIN_PASSWORD: "1",
    JWT_SECRET: "inherited-secret",
    ADMIN_USER: "legacy-user",
    ADMIN_PASS: "legacy-password"
  };

  try {
    const result = configureFirstRun({
      dataDirectory,
      resourcesPath: path.join(root, "resources"),
      isPackaged: false,
      env
    });

    assert.equal(result.isNewDatabase, true);
    assert.equal(result.databasePath, path.join(dataDirectory, "database.db"));
    assert.equal(env.DB_FILE, result.databasePath);
    assert.equal(env.APP_DATA_DIR, dataDirectory);
    assert.equal(env.ELECTRON_APP_ORIGIN, "http://127.0.0.1:3000");
    assert.equal(result.firstRunCredentials.username, "admin");
    assert.equal(result.firstRunCredentials.password, env.ADMIN_PASS);
    assert.equal(result.firstRunCredentials.password.length, 24);
    assert.equal(env.ADMIN_USER, "admin");
    assert.equal("RESET_ADMIN_PASSWORD" in env, false);
    assert.equal(fs.existsSync(result.databasePath), false, "the backend creates SQLite after this setup");
    assert.equal(fs.readFileSync(result.secretPath, "utf8"), env.JWT_SECRET);
    assert.match(env.JWT_SECRET, /^[a-f0-9]{96}$/);
    if (process.platform !== "win32") {
      assert.equal(fs.statSync(result.secretPath).mode & 0o777, 0o600);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("packaged legacy seed is copied only for a new database", () => {
  const root = makeDirectory("magic-eye-seed-bootstrap-");
  const dataDirectory = path.join(root, "user-data");
  const resourcesPath = path.join(root, "resources");
  const seedPath = path.join(resourcesPath, "app.asar", "backend", "database-seed.db");
  const env = {};

  try {
    fs.mkdirSync(path.dirname(seedPath), { recursive: true });
    fs.writeFileSync(seedPath, "DISPOSABLE_SEED_FIXTURE");

    const result = configureFirstRun({
      dataDirectory,
      resourcesPath,
      isPackaged: true,
      env
    });

    assert.equal(result.isNewDatabase, true);
    assert.equal(fs.readFileSync(result.databasePath, "utf8"), "DISPOSABLE_SEED_FIXTURE");
    assert.equal(env.RESET_ADMIN_PASSWORD, "1");
    assert.equal(env.ELECTRON_APP_ORIGIN, "magic-eye://erp");
    assert.equal(result.firstRunCredentials.username, "admin");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("existing installs preserve database and reuse the stored JWT secret without showing first-run credentials", () => {
  const root = makeDirectory("magic-eye-existing-install-");
  const dataDirectory = path.join(root, "user-data");
  const databasePath = path.join(dataDirectory, "database.db");
  const secretPath = path.join(dataDirectory, "jwt-secret");
  const env = {
    RESET_ADMIN_PASSWORD: "1",
    ADMIN_USER: "existing-admin",
    ADMIN_PASS: "existing-admin-password"
  };

  try {
    fs.mkdirSync(dataDirectory, { recursive: true });
    fs.writeFileSync(databasePath, "EXISTING_DATABASE_FIXTURE");
    fs.writeFileSync(secretPath, "previous-install-secret\n");

    const result = configureFirstRun({
      dataDirectory,
      resourcesPath: root,
      isPackaged: true,
      env
    });

    assert.equal(result.isNewDatabase, false);
    assert.equal(result.firstRunCredentials, null);
    assert.equal(fs.readFileSync(databasePath, "utf8"), "EXISTING_DATABASE_FIXTURE");
    assert.equal(env.JWT_SECRET, "previous-install-secret");
    assert.equal(env.ADMIN_USER, "existing-admin");
    assert.equal(env.ADMIN_PASS, "existing-admin-password");
    assert.equal("RESET_ADMIN_PASSWORD" in env, false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("an existing database with a missing JWT secret receives a new secret but no new administrator", () => {
  const root = makeDirectory("magic-eye-missing-secret-");
  const dataDirectory = path.join(root, "user-data");
  const env = { ADMIN_USER: "preserved-admin", ADMIN_PASS: "preserved-password" };

  try {
    fs.mkdirSync(dataDirectory, { recursive: true });
    fs.writeFileSync(path.join(dataDirectory, "database.db"), "EXISTING_DATABASE_FIXTURE");

    const result = configureFirstRun({
      dataDirectory,
      resourcesPath: root,
      isPackaged: false,
      env
    });

    assert.equal(result.isNewDatabase, false);
    assert.equal(result.firstRunCredentials, null);
    assert.equal(env.ADMIN_USER, "preserved-admin");
    assert.equal(env.ADMIN_PASS, "preserved-password");
    assert.match(env.JWT_SECRET, /^[a-f0-9]{96}$/);
    assert.equal(fs.readFileSync(result.secretPath, "utf8"), env.JWT_SECRET);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
