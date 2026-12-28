"use strict";

require("dotenv").config();

const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { AsyncLocalStorage } = require("async_hooks");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");

const { migrateCustomerIdentity, isCustomerIdentityMigrationApplied, createPreMigrationBackup } = require("./migrations/customerIdentity");
const { migrateBranchFoundation } = require("./migrations/branchFoundation");
const { migrateBusinessActivities } = require("./migrations/businessActivities");
const { migrateInventoryMovements } = require("./migrations/inventoryMovements");
const { migrateStocktakes } = require("./migrations/stocktakes");
const { migrateStocktakeApprovals } = require("./migrations/stocktakeApprovals");
const { migrateAccountingCore } = require("./migrations/accountingCore");
const { migrateTreasuryCore } = require("./migrations/treasuryCore");
const { migrateWarehouseInventory } = require("./migrations/warehouseInventory");
const { migrateCommercialDocuments } = require("./migrations/commercialDocuments");
const { migrateFinancialSubledgers } = require("./migrations/financialSubledgers");
const { migrateAssetsChecksExpenses } = require("./migrations/assetsChecksExpenses");
const { migrateManufacturingCore } = require("./migrations/manufacturingCore");
const { migrateUsernames } = require("./migrations/usernames");

/* ==========================================
   MULTI-TENANT REQUEST CONTEXT (SAAS)
========================================== */

const tenantDbStore = new AsyncLocalStorage();

function log(...msg) {
  console.log("SQLite:", ...msg);
}

/* ==========================================
   SCHEMA & MIGRATION HELPERS
========================================== */

function tableExists(db, table) {
  const row = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name=?"
  ).get(table);
  return !!row;
}

function columnExists(db, table, column) {
  if (!tableExists(db, table)) return false;
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  return cols.some((c) => c.name === column);
}

function addColumn(db, table, sql, column) {
  try {
    if (!columnExists(db, table, column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${sql}`);
      log(`Added ${table}.${column}`);
    }
  } catch (err) {
    if (columnExists(db, table, column)) return;
    err.message = `Database migration failed for ${table}.${column}: ${err.message}`;
    throw err;
  }
}

function createTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'staff',
      branch_id INTEGER DEFAULT 1,
      is_active INTEGER DEFAULT 1,
      last_seen TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      barcode TEXT UNIQUE,
      category TEXT,
      price REAL DEFAULT 0,
      cost_price REAL DEFAULT 0,
      quantity REAL DEFAULT 0,
      min_quantity REAL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER,
      product_name TEXT,
      customer_name TEXT,
      quantity REAL DEFAULT 0,
      unit_price REAL DEFAULT 0,
      total REAL DEFAULT 0,
      profit REAL DEFAULT 0,
      created_by INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS purchases (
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

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      phone TEXT,
      address TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      phone TEXT,
      company TEXT,
      address TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS installments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT,
      phone TEXT,
      product_name TEXT,
      total REAL DEFAULT 0,
      paid REAL DEFAULT 0,
      remaining REAL DEFAULT 0,
      months INTEGER DEFAULT 1,
      note TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS installment_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      installment_id INTEGER NOT NULL,
      branch_id INTEGER,
      amount REAL NOT NULL CHECK (amount > 0),
      paid_before REAL NOT NULL,
      paid_after REAL NOT NULL,
      remaining_after REAL NOT NULL,
      entry_type TEXT NOT NULL CHECK (entry_type IN ('opening', 'payment')),
      created_by INTEGER,
      created_by_username TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (installment_id) REFERENCES installments(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT,
      action TEXT,
      details TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
    CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
    CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);

    CREATE INDEX IF NOT EXISTS idx_sales_created ON sales(created_at);
    CREATE INDEX IF NOT EXISTS idx_sales_product ON sales(product_id);
    CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales(customer_name);

    CREATE INDEX IF NOT EXISTS idx_purchase_product ON purchases(product_name);
    CREATE INDEX IF NOT EXISTS idx_installment_payments_contract
      ON installment_payments(branch_id, installment_id, id DESC);

    CREATE INDEX IF NOT EXISTS idx_logs_created ON logs(created_at);

    CREATE TRIGGER IF NOT EXISTS prevent_installment_payment_update
    BEFORE UPDATE ON installment_payments
    BEGIN
      SELECT RAISE(ABORT, 'Installment payment ledger entries are immutable');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_installment_payment_delete
    BEFORE DELETE ON installment_payments
    BEGIN
      SELECT RAISE(ABORT, 'Installment payment ledger entries are immutable');
    END;
  `);

  log("Tables Ready");
}

function runColumnMigrations(db) {
  addColumn(db, "users", "is_active INTEGER DEFAULT 1", "is_active");
  addColumn(db, "users", "last_seen TEXT", "last_seen");
  addColumn(db, "users", "token_version INTEGER NOT NULL DEFAULT 0", "token_version");

  addColumn(db, "products", "min_quantity REAL DEFAULT 0", "min_quantity");
  addColumn(db, "products", "barcode TEXT", "barcode");
  addColumn(db, "products", "category TEXT", "category");
  addColumn(db, "products", "cost_price REAL DEFAULT 0", "cost_price");

  addColumn(db, "sales", "created_by INTEGER", "created_by");
  addColumn(db, "sales", "profit REAL DEFAULT 0", "profit");
  addColumn(db, "sales", "customer_name TEXT", "customer_name");

  addColumn(db, "purchases", "supplier_name TEXT", "supplier_name");
  addColumn(db, "purchases", "supplier_id INTEGER", "supplier_id");
  addColumn(db, "purchases", "product_id INTEGER", "product_id");
  addColumn(db, "purchases", "previous_price REAL", "previous_price");
  addColumn(db, "purchases", "previous_cost_price REAL", "previous_cost_price");
  addColumn(db, "purchases", "applied_price REAL", "applied_price");
  addColumn(db, "purchases", "applied_cost_price REAL", "applied_cost_price");
  addColumn(db, "purchases", "created_product INTEGER", "created_product");

  addColumn(db, "installments", "note TEXT", "note");

  addColumn(db, "logs", "username TEXT", "username");
  addColumn(db, "logs", "ip_address TEXT", "ip_address");
}

function createDefaultAdmin(db) {
  const user = process.env.ADMIN_USER || "admin";
  const configuredPass = process.env.ADMIN_PASS;
  const pass = configuredPass || crypto.randomBytes(18).toString("base64url");

  const matchingAdmins = db.prepare(`
    SELECT id, username
    FROM users
    WHERE LOWER(username)=LOWER(?)
    ORDER BY CASE WHEN username=? THEN 0 ELSE 1 END, id ASC
    LIMIT 2
  `).all(user, user);

  const row = matchingAdmins.length > 1 && matchingAdmins[0].username !== user
    ? null
    : matchingAdmins[0];

  if (matchingAdmins.length > 1 && !row) {
    log("Default admin bootstrap skipped: case-insensitive username conflicts require review");
    return;
  }

  if (!row) {
    const hash = bcrypt.hashSync(pass, 10);
    db.prepare(`
      INSERT INTO users (username, password, role, branch_id, is_active)
      VALUES (?, ?, 'admin', 1, 1)
    `).run(user, hash);

    log("Default admin created");
    if (!configuredPass) {
      log(
        `Generated initial admin password for ${user} (redacted from logs; set ADMIN_PASS to configure explicitly)`
      );
    }
    return;
  }

  if (process.env.RESET_ADMIN_PASSWORD === "1" && configuredPass) {
    const hash = bcrypt.hashSync(configuredPass, 10);
    db.prepare("UPDATE users SET password=?, is_active=1 WHERE id=?").run(hash, row.id);
    log("First-run admin password configured");
  }
}

function ensureInitialOwner(db) {
  if (process.env.NODE_ENV === "test") return;

  const owner = db.prepare(`
    SELECT id
    FROM users
    WHERE LOWER(role) IN ('owner', 'superadmin')
      AND is_active = 1
    ORDER BY id ASC
    LIMIT 1
  `).get();

  if (owner) return;

  const primary = db.prepare(`
    SELECT id, username, role, is_active
    FROM users
    ORDER BY id ASC
    LIMIT 1
  `).get();

  if (
    !primary ||
    Number(primary.is_active) !== 1 ||
    String(primary.role || "").trim().toLowerCase() !== "admin"
  ) {
    log("Initial owner bootstrap skipped: no primary administrator is available");
    return;
  }

  const result = db.prepare(`
    UPDATE users
    SET role = 'owner',
        token_version = COALESCE(token_version, 0) + 1
    WHERE id = ?
      AND LOWER(role) = 'admin'
      AND NOT EXISTS (
        SELECT 1
        FROM users
        WHERE LOWER(role) IN ('owner', 'superadmin')
          AND is_active = 1
      )
  `).run(primary.id);

  if (result.changes === 1) {
    log(`Primary administrator "${primary.username}" promoted to the initial owner. Sign in with the same username and password.`);
  }
}

function createDbWrapper(rawDb, resolvedDbPath) {
  const backupDirectory = path.join(path.dirname(resolvedDbPath), "backups");

  async function backup() {
    if (!fs.existsSync(backupDirectory)) {
      fs.mkdirSync(backupDirectory, { recursive: true });
    }

    const file = path.join(backupDirectory, `backup_${Date.now()}.db`);
    await rawDb.backup(file);

    let artifactPath = file;
    if (process.env.BACKUP_ENCRYPTION_KEY) {
      try {
        const { encryptBackupFile } = require("./utils/encryptedBackup");
        artifactPath = encryptBackupFile(
          file,
          `${file}.enc`,
          process.env.BACKUP_ENCRYPTION_KEY
        );
        try {
          if (fs.existsSync(file)) fs.unlinkSync(file);
        } catch {}
        log("Encrypted backup copy created");
      } catch (err) {
        try {
          if (fs.existsSync(file)) fs.unlinkSync(file);
        } catch {}
        log("Encrypted backup failed:", err.message);
        throw new Error("Encrypted backup failed; unencrypted snapshot was removed");
      }
    }

    if (process.env.BACKUP_SECONDARY_DIR) {
      try {
        const secondaryDir = path.resolve(process.env.BACKUP_SECONDARY_DIR);
        fs.mkdirSync(secondaryDir, { recursive: true });
        const target = path.join(secondaryDir, path.basename(artifactPath));
        fs.copyFileSync(artifactPath, target);
        log("Secondary backup copy written");
      } catch (err) {
        log("Secondary backup copy failed:", err.message);
      }
    }

    log("Backup created");
    return artifactPath;
  }

  return {
    get: (sql, params = []) => rawDb.prepare(sql).get(...params),
    query: (sql, params = []) => rawDb.prepare(sql).all(...params),
    run: (sql, params = []) => rawDb.prepare(sql).run(...params),
    exec: (...a) => rawDb.exec(...a),
    prepare: (...a) => rawDb.prepare(...a),
    pragma: (...a) => rawDb.pragma(...a),
    transaction: (...a) => rawDb.transaction(...a),
    backup,
    backupDirectory,
    dbPath: resolvedDbPath,
    raw: rawDb
  };
}

/**
 * Open and run all additive migrations on a SQLite database file.
 * Reused both by the standalone desktop database and by Database-per-Tenant SaaS.
 */
function openAndBootstrapDatabase(targetDbPath, options = {}) {
  const {
    cleanSlate = false,
    skipDefaultAdmin = cleanSlate,
    currencyCode = "EGP",
    handlePendingStartupOps = false
  } = options;

  const resolvedPath = path.resolve(targetDbPath);
  const dbDir = path.dirname(resolvedPath);
  const backupDir = path.join(dbDir, "backups");
  fs.mkdirSync(dbDir, { recursive: true });

  let effectiveCleanSlate = cleanSlate;

  if (handlePendingStartupOps) {
    // 1. Apply any owner-confirmed Factory Reset cleanly before opening SQLite/WAL.
    const factoryResetFlag = path.join(dbDir, "factory-reset-pending.flag");
    if (fs.existsSync(factoryResetFlag)) {
      try {
        for (const suffix of ["", "-wal", "-shm"]) {
          const target = `${resolvedPath}${suffix}`;
          if (fs.existsSync(target)) fs.unlinkSync(target);
        }
        fs.unlinkSync(factoryResetFlag);
        effectiveCleanSlate = true;
        log("Applied owner-confirmed factory reset cleanly; starting fresh clean-slate database");
      } catch (resetErr) {
        console.error("SQLite: Failed to apply factory reset:", resetErr.message);
      }
    }

    // 2. Apply any owner-verified staged restore cleanly before opening SQLite/WAL.
    const pendingRestorePath = path.join(dbDir, "restore-pending.db");
    if (fs.existsSync(pendingRestorePath)) {
      try {
        for (const suffix of ["-wal", "-shm"]) {
          const sidecar = `${resolvedPath}${suffix}`;
          if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar);
        }
        fs.renameSync(pendingRestorePath, resolvedPath);
        effectiveCleanSlate = false;
        log("Applied staged backup restore cleanly");
      } catch (restoreErr) {
        console.error("SQLite: Failed to apply staged restore:", restoreErr.message);
      }
    }
  }

  const rawDb = new Database(resolvedPath);
  rawDb.pragma("journal_mode = WAL");
  rawDb.pragma("foreign_keys = ON");
  rawDb.pragma("synchronous = NORMAL");
  rawDb.pragma("temp_store = MEMORY");
  rawDb.pragma("cache_size = -64000");

  createTables(rawDb);
  runColumnMigrations(rawDb);

  const customerIdentityMigrationPending = !isCustomerIdentityMigrationApplied(rawDb);
  if (customerIdentityMigrationPending) {
    const hasHistory = rawDb.prepare(`
      SELECT
        EXISTS(SELECT 1 FROM sales) OR
        EXISTS(SELECT 1 FROM installments)
        AS has_history
    `).get().has_history;

    if (hasHistory) {
      fs.mkdirSync(backupDir, { recursive: true });
      const backupName = `pre_customer_identity_${new Date().toISOString().replace(/[:.]/g, "-")}.db`;
      const backupPath = path.join(backupDir, backupName);
      createPreMigrationBackup(rawDb, backupPath);
      log("Pre-migration customer history backup created:", backupPath);
    }
  }

  migrateCustomerIdentity(rawDb);
  migrateBranchFoundation(rawDb, { cleanSlate: effectiveCleanSlate });
  migrateBusinessActivities(rawDb);
  migrateInventoryMovements(rawDb);
  migrateStocktakes(rawDb);
  migrateStocktakeApprovals(rawDb);
  migrateAccountingCore(rawDb, { cleanSlate: effectiveCleanSlate, currencyCode });
  migrateTreasuryCore(rawDb);
  migrateWarehouseInventory(rawDb);
  migrateCommercialDocuments(rawDb);
  migrateFinancialSubledgers(rawDb);
  migrateAssetsChecksExpenses(rawDb);
  migrateManufacturingCore(rawDb);

  const usernameMigration = migrateUsernames(rawDb);
  if (usernameMigration.legacyConflictGroups > 0) {
    log(
      "Existing case-insensitive username conflict groups were preserved for owner review:",
      usernameMigration.legacyConflictGroups
    );
  }

  const userCount = Number(rawDb.prepare("SELECT COUNT(*) AS total FROM users").get()?.total || 0);
  const shouldSkipAdmin = skipDefaultAdmin || effectiveCleanSlate;
  if (!shouldSkipAdmin) {
    createDefaultAdmin(rawDb);
    ensureInitialOwner(rawDb);
  } else if (userCount > 0) {
    ensureInitialOwner(rawDb);
  }

  return createDbWrapper(rawDb, resolvedPath);
}

/* ==========================================
   DEFAULT INSTANCE INITIALIZATION
========================================== */

const DB_FILE = process.env.DB_FILE || "database.db";
const defaultDbPath = path.isAbsolute(DB_FILE)
  ? DB_FILE
  : path.join(__dirname, DB_FILE);

const isCleanSlateEnv =
  process.env.CLEAN_SLATE_SETUP === "1" ||
  process.env.SAAS_MODE === "true";

const defaultDb = openAndBootstrapDatabase(defaultDbPath, {
  cleanSlate: isCleanSlateEnv,
  skipDefaultAdmin: isCleanSlateEnv,
  handlePendingStartupOps: true
});

function activeDb() {
  return tenantDbStore.getStore()?.db || defaultDb;
}

/* ==========================================
   TENANT-AWARE PROXY EXPORT
========================================== */

module.exports = {
  get: (sql, params = []) => activeDb().get(sql, params),
  query: (sql, params = []) => activeDb().query(sql, params),
  run: (sql, params = []) => activeDb().run(sql, params),
  exec: (...a) => activeDb().exec(...a),
  prepare: (...a) => activeDb().prepare(...a),
  pragma: (...a) => activeDb().pragma(...a),
  transaction: (...a) => activeDb().transaction(...a),
  backup: () => activeDb().backup(),

  get backupDirectory() {
    return activeDb().backupDirectory;
  },
  get dbPath() {
    return activeDb().dbPath;
  },
  get raw() {
    return activeDb().raw;
  },

  // Reusable multi-tenant & clean-slate primitives
  defaultDb,
  tenantDbStore,
  openAndBootstrapDatabase,
  createDbWrapper
};
