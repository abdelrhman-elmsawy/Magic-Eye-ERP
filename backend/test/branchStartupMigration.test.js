"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const Database = require("better-sqlite3");

function createPreBranchDatabase(filePath) {
  const db = new Database(filePath);
  try {
    db.exec(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'staff',
        branch_id INTEGER DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        barcode TEXT,
        category TEXT,
        price REAL DEFAULT 0,
        cost_price REAL DEFAULT 0,
        quantity REAL DEFAULT 0,
        min_quantity REAL DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        phone TEXT,
        address TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE suppliers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        phone TEXT,
        company TEXT,
        address TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER,
        product_name TEXT,
        customer_name TEXT,
        customer_id INTEGER,
        quantity REAL DEFAULT 0,
        unit_price REAL DEFAULT 0,
        total REAL DEFAULT 0,
        profit REAL DEFAULT 0,
        created_by INTEGER,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE purchases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        supplier_id INTEGER,
        supplier_name TEXT,
        product_id INTEGER,
        product_name TEXT,
        quantity REAL DEFAULT 0,
        unit_price REAL DEFAULT 0,
        total REAL DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE installments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_name TEXT,
        customer_id INTEGER,
        phone TEXT,
        product_name TEXT,
        total REAL DEFAULT 0,
        paid REAL DEFAULT 0,
        remaining REAL DEFAULT 0,
        months INTEGER DEFAULT 1,
        note TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        username TEXT,
        action TEXT,
        details TEXT,
        ip_address TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      INSERT INTO app_migrations (name) VALUES ('customer_identity_v1');
      INSERT INTO users (id, username, password, role, branch_id)
        VALUES (7, 'admin', 'existing-test-hash', 'admin', 2);
      INSERT INTO products (id, name, price, cost_price, quantity)
        VALUES (11, 'Legacy Product', 25, 10, 8);
      INSERT INTO customers (id, name, phone)
        VALUES (12, 'Legacy Customer', '01000000000');
      INSERT INTO suppliers (id, name, phone)
        VALUES (13, 'Legacy Supplier', '01000000001');
      INSERT INTO sales
        (id, product_id, product_name, customer_name, customer_id, quantity, unit_price, total)
        VALUES (14, 11, 'Legacy Product', 'Legacy Customer', 12, 2, 25, 50);
      INSERT INTO purchases
        (id, supplier_id, supplier_name, product_id, product_name, quantity, unit_price, total)
        VALUES (15, 13, 'Legacy Supplier', 11, 'Legacy Product', 5, 10, 50);
      INSERT INTO installments
        (id, customer_name, customer_id, phone, product_name, total, paid, remaining)
        VALUES (16, 'Legacy Customer', 12, '01000000000', 'Legacy Product', 100, 25, 75);
      INSERT INTO logs (id, user_id, username, action, details)
        VALUES (17, 7, 'admin', 'LEGACY_EVENT', 'Preserve this history');
      INSERT INTO settings (key, value) VALUES ('company_name', 'Legacy Company');
    `);
  } finally {
    db.close();
  }
}

test("file-backed legacy database upgrade, integrity, backup, and restore are safe", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-branch-upgrade-"));
  const legacyPath = path.join(tempDir, "legacy-before-upgrade.db");
  const preUpgradeBackupPath = path.join(tempDir, "pre-upgrade-backup.db");
  const workingPath = path.join(tempDir, "working-upgrade.db");
  const restoredPath = path.join(tempDir, "restored-from-app-backup.db");
  const dbModulePath = path.resolve(__dirname, "../db.js");
  let preUpgradeDb;
  let upgradedDb;
  let restoredDb;

  try {
    createPreBranchDatabase(legacyPath);

    preUpgradeDb = new Database(legacyPath);
    await preUpgradeDb.backup(preUpgradeBackupPath);
    preUpgradeDb.close();
    preUpgradeDb = null;

    fs.copyFileSync(preUpgradeBackupPath, workingPath);

    const script = `
      (async () => {
        const db = require(${JSON.stringify(dbModulePath)});
        try {
          const file = await db.backup();
          process.stdout.write("DB_BACKUP_PATH=" + file + "\\n");
        } finally {
          db.raw.close();
        }
      })().catch((error) => {
        console.error(error);
        process.exitCode = 1;
      });
    `;
    const env = { ...process.env, DB_FILE: workingPath, ADMIN_USER: "Admin" };
    delete env.RESET_ADMIN_PASSWORD;
    const run = spawnSync(process.execPath, ["-e", script], {
      env,
      encoding: "utf8",
      timeout: 30000
    });

    assert.equal(run.error, undefined, run.error?.message);
    assert.equal(run.status, 0, run.stderr || run.stdout);
    const backupLine = run.stdout.split(/\r?\n/).find((line) => line.startsWith("DB_BACKUP_PATH="));
    assert.ok(backupLine, "application backup function should report its backup file");
    const appBackupPath = backupLine.slice("DB_BACKUP_PATH=".length);
    assert.ok(fs.existsSync(appBackupPath), "application backup file should exist");

    upgradedDb = new Database(workingPath);
    assert.equal(upgradedDb.pragma("integrity_check", { simple: true }), "ok");
    assert.equal(
      upgradedDb.prepare("SELECT branch_id FROM users WHERE id=7").get().branch_id,
      2,
      "existing user branch assignment must be preserved"
    );
    assert.equal(
      upgradedDb.prepare("SELECT COUNT(*) AS total FROM users").get().total,
      1,
      "case-insensitive default-admin lookup must not create a duplicate account"
    );
    assert.equal(
      upgradedDb.prepare("SELECT username FROM users WHERE id=7").get().username,
      "admin",
      "startup must preserve the exact legacy username"
    );
    assert.deepEqual(
      upgradedDb.prepare("SELECT id, name, price, cost_price, quantity, branch_id FROM products WHERE id=11").get(),
      { id: 11, name: "Legacy Product", price: 25, cost_price: 10, quantity: 8, branch_id: null }
    );
    assert.equal(upgradedDb.prepare("SELECT branch_id FROM sales WHERE id=14").get().branch_id, null);
    assert.equal(upgradedDb.prepare("SELECT customer_id FROM sales WHERE id=14").get().customer_id, 12);
    assert.equal(upgradedDb.prepare("SELECT branch_id FROM purchases WHERE id=15").get().branch_id, null);
    assert.equal(upgradedDb.prepare("SELECT branch_id FROM customers WHERE id=12").get().branch_id, null);
    assert.equal(upgradedDb.prepare("SELECT branch_id FROM suppliers WHERE id=13").get().branch_id, null);
    assert.equal(upgradedDb.prepare("SELECT branch_id FROM installments WHERE id=16").get().branch_id, null);
    assert.equal(
      upgradedDb.prepare("SELECT details FROM logs WHERE id=17").get().details,
      "Preserve this history"
    );
    assert.equal(
      upgradedDb.prepare("SELECT value FROM settings WHERE key='company_name'").get().value,
      "Legacy Company"
    );
    assert.equal(
      upgradedDb.prepare("SELECT COUNT(*) AS count FROM branches").get().count,
      2
    );
    assert.equal(
      upgradedDb.prepare("SELECT is_active FROM branches WHERE id=2").get().is_active,
      0,
      "legacy user branch IDs must remain unverified/inactive"
    );
    upgradedDb.close();
    upgradedDb = null;

    fs.copyFileSync(appBackupPath, restoredPath);
    restoredDb = new Database(restoredPath);
    assert.equal(restoredDb.pragma("integrity_check", { simple: true }), "ok");
    assert.equal(restoredDb.prepare("SELECT COUNT(*) AS count FROM branches").get().count, 2);
    assert.equal(restoredDb.prepare("SELECT branch_id FROM sales WHERE id=14").get().branch_id, null);
    assert.equal(restoredDb.prepare("SELECT details FROM logs WHERE id=17").get().details, "Preserve this history");
    restoredDb.close();
    restoredDb = null;

    const originalBackup = new Database(preUpgradeBackupPath);
    try {
      assert.equal(originalBackup.pragma("integrity_check", { simple: true }), "ok");
      assert.equal(
        originalBackup.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table' AND name='branches'").get().count,
        0,
        "pre-upgrade backup must remain an untouched legacy snapshot"
      );
      assert.equal(originalBackup.prepare("SELECT branch_id FROM users WHERE id=7").get().branch_id, 2);
      assert.equal(
        originalBackup.prepare("SELECT COUNT(*) AS count FROM pragma_table_info('products') WHERE name='branch_id'").get().count,
        0
      );
    } finally {
      originalBackup.close();
    }
  } finally {
    preUpgradeDb?.close();
    upgradedDb?.close();
    restoredDb?.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
