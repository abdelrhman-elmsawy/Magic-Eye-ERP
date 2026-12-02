"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const Database = require("better-sqlite3");

test("application backup works with spaces and non-ASCII DB paths independently of APP_DATA_DIR", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "Magic Eye ERP - phase14 - "));
  const databaseDirectory = path.join(tempRoot, "بيانات المتجر", "Shop Data");
  const appDataDirectory = path.join(tempRoot, "Different App Data");
  const databasePath = path.join(databaseDirectory, "database.db");
  const backupDirectory = path.join(databaseDirectory, "backups");
  const dbModulePath = path.resolve(__dirname, "../db.js");
  const marker = "phase14-backup-path-check";

  try {
    fs.mkdirSync(databaseDirectory, { recursive: true });
    fs.mkdirSync(appDataDirectory, { recursive: true });

    const childScript = [
      "const marker = " + JSON.stringify(marker) + ";",
      "const db = require(" + JSON.stringify(dbModulePath) + ");",
      "(async () => {",
      "  try {",
      "    db.run(\"INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)\", ['phase14_backup_marker', marker]);",
      "    const file = await db.backup();",
      "    process.stdout.write('PHASE14_BACKUP_PATH=' + file + '\\n');",
      "  } finally {",
      "    db.raw.close();",
      "  }",
      "})().catch((error) => { console.error(error.stack || error); process.exitCode = 1; });"
    ].join("\n");

    const env = {
      ...process.env,
      DB_FILE: databasePath,
      APP_DATA_DIR: appDataDirectory,
      JWT_SECRET: "phase14-backup-test-secret-with-enough-entropy",
      ADMIN_USER: "phase14-admin",
      ADMIN_PASS: "Phase14BackupPassword123",
      NODE_ENV: "test"
    };
    delete env.RESET_ADMIN_PASSWORD;

    const run = spawnSync(process.execPath, ["-e", childScript], {
      env,
      encoding: "utf8",
      timeout: 30000,
      windowsHide: true
    });

    assert.equal(run.error, undefined, run.error?.message);
    assert.equal(run.status, 0, run.stderr || run.stdout);

    const backupLine = run.stdout.split(/\r?\n/).find((line) =>
      line.startsWith("PHASE14_BACKUP_PATH=")
    );
    assert.ok(backupLine, "application backup helper should report the created file");

    const backupPath = backupLine.slice("PHASE14_BACKUP_PATH=".length);
    assert.equal(path.dirname(backupPath), backupDirectory);
    assert.ok(fs.existsSync(backupPath), "backup should exist beside the selected database");
    assert.ok(fs.existsSync(backupDirectory), "canonical backup directory should be created");
    fs.accessSync(backupDirectory, fs.constants.R_OK | fs.constants.W_OK);

    const backupDb = new Database(backupPath, { readonly: true, fileMustExist: true });
    try {
      assert.equal(backupDb.pragma("integrity_check", { simple: true }), "ok");
      assert.equal(
        backupDb.prepare("SELECT value FROM settings WHERE key=?").get("phase14_backup_marker").value,
        marker
      );
    } finally {
      backupDb.close();
    }

    assert.notEqual(
      backupDirectory,
      path.join(appDataDirectory, "backups"),
      "the test must prove backup placement follows DB_FILE, not APP_DATA_DIR"
    );
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
