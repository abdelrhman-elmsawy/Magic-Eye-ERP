"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-clean-slate-"));
process.env.DB_FILE = path.join(directory, "clean.db");
process.env.APP_DATA_DIR = directory;
process.env.JWT_SECRET = "clean-slate-setup-test-secret-32-chars-minimum";
process.env.CLEAN_SLATE_SETUP = "1";
process.env.NODE_ENV = "test";

const { configureFirstRun, resolveDesktopDataDirectory } = require("../../desktop/firstRunSetup");
const db = require("../db");

const app = express();
app.use(express.json());
app.use("/api/setup", require("../routes/setupRoutes"));
app.use("/api/system", require("../routes/systemRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});

async function apiReq(pathname, method = "GET", body, token) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      ...(token ? { authorization: "Bearer " + token } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { response, body: await response.json() };
}

test("Portable executable uses isolated MagicEyeData sibling directory while installer uses userData", () => {
  const portableDir = resolveDesktopDataDirectory({
    userDataPath: "C:\\Users\\Demo\\AppData\\Roaming\\Magic Eye ERP",
    portableExecutableDir: "D:\\USB\\MagicEyePortable",
    pathApi: path.win32
  });
  assert.equal(portableDir, "D:\\USB\\MagicEyePortable\\MagicEyeData");

  const installedDir = resolveDesktopDataDirectory({
    userDataPath: "C:\\Users\\Demo\\AppData\\Roaming\\Magic Eye ERP",
    portableExecutableDir: "",
    pathApi: path.win32
  });
  assert.equal(installedDir, "C:\\Users\\Demo\\AppData\\Roaming\\Magic Eye ERP");
});

test("configureFirstRun with setupWizard=true launches clean-slate without auto credentials or seed copy", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-wizard-cfg-"));
  const env = { ADMIN_USER: "old", ADMIN_PASS: "old-pass" };
  try {
    const result = configureFirstRun({
      dataDirectory: path.join(tmp, "data"),
      resourcesPath: tmp,
      isPackaged: true,
      setupWizard: true,
      env
    });
    assert.equal(result.isNewDatabase, true);
    assert.equal(result.setupWizard, true);
    assert.equal(result.firstRunCredentials, null);
    assert.equal(env.CLEAN_SLATE_SETUP, "1");
    assert.equal("ADMIN_USER" in env, false);
    assert.equal("ADMIN_PASS" in env, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("Clean-slate database starts with zero records, initializes via Setup Wizard, blocks replay, and stages factory reset", async () => {
  for (const table of [
    "users",
    "branches",
    "accounting_accounts",
    "products",
    "customers",
    "suppliers",
    "sales",
    "purchases",
    "installments"
  ]) {
    const count = Number(db.get(`SELECT COUNT(*) AS c FROM ${table}`).c);
    assert.equal(count, 0, `${table} must start completely empty on clean-slate install`);
  }

  const statusBefore = await apiReq("/setup/status");
  assert.equal(statusBefore.response.status, 200);
  assert.equal(statusBefore.body.needsSetup, true);

  // Initialize with empty COA + SAR currency + custom company & branch
  const init = await apiReq("/setup/initialize", "POST", {
    companyName: "Al-Noor Store",
    branchName: "الفرع الرئيسي",
    branchCode: "HQ1",
    currency: "SAR",
    language: "ar",
    ownerUsername: "al_noor_owner",
    ownerPassword: "StrongPassword123",
    coaMode: "empty",
    loadDemoData: false
  });
  assert.equal(init.response.status, 201);
  assert.ok(init.body.token);
  assert.equal(init.body.user.role, "owner");
  assert.equal(init.body.user.username, "al_noor_owner");
  assert.equal(init.body.seededAccounts, 0);

  // Verify database state matches exact user choices
  assert.equal(Number(db.get("SELECT COUNT(*) AS c FROM accounting_accounts").c), 0);
  assert.equal(Number(db.get("SELECT COUNT(*) AS c FROM products").c), 0);
  assert.equal(db.get("SELECT name, code FROM branches WHERE is_default=1").name, "الفرع الرئيسي");
  assert.equal(db.get("SELECT value FROM settings WHERE key='currency'").value, "SAR");

  // Re-running setup after initialization must be rejected with 409
  const replay = await apiReq("/setup/initialize", "POST", {
    companyName: "Hijack Co",
    ownerUsername: "attacker",
    ownerPassword: "StrongPassword123"
  });
  assert.equal(replay.response.status, 409);

  const statusAfter = await apiReq("/setup/status");
  assert.equal(statusAfter.body.needsSetup, false);

  // Factory reset requires exact company name, phrase, and valid owner password
  const badReset = await apiReq("/system/factory-reset", "POST", {
    password: "StrongPassword123",
    confirmCompanyName: "Wrong Name",
    confirmPhrase: "RESET_ALL_DATA"
  }, init.body.token);
  assert.equal(badReset.response.status, 400);

  const stagedReset = await apiReq("/system/factory-reset", "POST", {
    password: "StrongPassword123",
    confirmCompanyName: "Al-Noor Store",
    confirmPhrase: "RESET_ALL_DATA"
  }, init.body.token);
  assert.equal(stagedReset.response.status, 200);
  assert.equal(stagedReset.body.staged, true);
  assert.ok(stagedReset.body.safetyBackup);
  assert.equal(fs.existsSync(path.join(db.backupDirectory, stagedReset.body.safetyBackup)), true);
  assert.equal(fs.existsSync(path.join(directory, "factory-reset-pending.flag")), true);

  // Verify startup factory-reset handler produces a brand-new 0-user database
  const resetDir = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-reset-apply-"));
  const resetDbPath = path.join(resetDir, "target.db");
  try {
    const first = db.openAndBootstrapDatabase(resetDbPath, { cleanSlate: false });
    assert.ok(Number(first.get("SELECT COUNT(*) AS c FROM users").c) >= 1);
    first.raw.close();

    fs.writeFileSync(path.join(resetDir, "factory-reset-pending.flag"), "{}");
    const afterReset = db.openAndBootstrapDatabase(resetDbPath, {
      cleanSlate: false,
      handlePendingStartupOps: true
    });
    assert.equal(Number(afterReset.get("SELECT COUNT(*) AS c FROM users").c), 0);
    assert.equal(Number(afterReset.get("SELECT COUNT(*) AS c FROM branches").c), 0);
    assert.equal(Number(afterReset.get("SELECT COUNT(*) AS c FROM accounting_accounts").c), 0);
    afterReset.raw.close();
  } finally {
    fs.rmSync(resetDir, { recursive: true, force: true });
  }
});
