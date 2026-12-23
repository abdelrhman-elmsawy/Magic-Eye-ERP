require("dotenv").config();

const path =
  require("path");

const fs =
  require("fs");

const crypto =
  require("crypto");

const bcrypt =
  require("bcryptjs");

const Database =
  require(
    "better-sqlite3"
  );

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
   CONFIG
========================================== */

const DB_FILE =
  process.env.DB_FILE ||
  "database.db";

const dbPath =
  path.isAbsolute(DB_FILE)
    ? DB_FILE
    : path.join(__dirname, DB_FILE);

fs.mkdirSync(
  path.dirname(dbPath),
  { recursive: true }
);

const db =
  new Database(
    dbPath
  );

const BACKUP_DIR = path.join(path.dirname(dbPath), "backups");

/* ==========================================
   SQLITE SETTINGS
========================================== */

db.pragma(
  "journal_mode = WAL"
);

db.pragma(
  "foreign_keys = ON"
);

db.pragma(
  "synchronous = NORMAL"
);

db.pragma(
  "temp_store = MEMORY"
);

db.pragma(
  "cache_size = -64000"
);

/* ==========================================
   HELPERS
========================================== */

function log(...msg) {
  console.log(
    "SQLite:",
    ...msg
  );
}

function tableExists(
  table
) {
  const row =
    db.prepare(
      `
      SELECT name
      FROM sqlite_master
      WHERE type='table'
      AND name=?
      `
    ).get(table);

  return !!row;
}

function columnExists(
  table,
  column
) {
  if (
    !tableExists(
      table
    )
  ) {
    return false;
  }

  const cols =
    db.prepare(
      `PRAGMA table_info(${table})`
    ).all();

  return cols.some(
    (c) =>
      c.name ===
      column
  );
}

function addColumn(
  table,
  sql,
  column
) {
  try {
    if (
      !columnExists(
        table,
        column
      )
    ) {
      db.exec(
        `ALTER TABLE ${table} ADD COLUMN ${sql}`
      );

      log(
        `Added ${table}.${column}`
      );
    }
  } catch (err) {
    // Another process may have completed the same additive migration after
    // our initial column check. Ignore only that already-applied case.
    if (columnExists(table, column)) return;
    err.message = `Database migration failed for ${table}.${column}: ${err.message}`;
    throw err;
  }
}

/* ==========================================
   CREATE TABLES
========================================== */

function createTables() {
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

  log(
    "Tables Ready"
  );
}

/* ==========================================
   MIGRATIONS
========================================== */

function migrations() {
  /* =========================
     USERS
  ========================= */

  addColumn(
    "users",
    "is_active INTEGER DEFAULT 1",
    "is_active"
  );

  addColumn(
    "users",
    "last_seen TEXT",
    "last_seen"
  );

  // Incremented whenever a user's sessions must be revoked.
  addColumn(
    "users",
    "token_version INTEGER NOT NULL DEFAULT 0",
    "token_version"
  );

  /* =========================
     PRODUCTS
  ========================= */

  addColumn(
    "products",
    "min_quantity REAL DEFAULT 0",
    "min_quantity"
  );

  addColumn(
    "products",
    "barcode TEXT",
    "barcode"
  );

  addColumn(
    "products",
    "category TEXT",
    "category"
  );

  addColumn(
    "products",
    "cost_price REAL DEFAULT 0",
    "cost_price"
  );

  /* =========================
     SALES
  ========================= */

  addColumn(
    "sales",
    "created_by INTEGER",
    "created_by"
  );

  addColumn(
    "sales",
    "profit REAL DEFAULT 0",
    "profit"
  );

  addColumn(
    "sales",
    "customer_name TEXT",
    "customer_name"
  );

  /* =========================
     PURCHASES
  ========================= */

  addColumn(
    "purchases",
    "supplier_name TEXT",
    "supplier_name"
  );

  addColumn(
    "purchases",
    "supplier_id INTEGER",
    "supplier_id"
  );

  addColumn(
    "purchases",
    "product_id INTEGER",
    "product_id"
  );

  // Snapshot product prices so new purchase reversals never guess prior values.
  addColumn(
    "purchases",
    "previous_price REAL",
    "previous_price"
  );

  addColumn(
    "purchases",
    "previous_cost_price REAL",
    "previous_cost_price"
  );

  addColumn(
    "purchases",
    "applied_price REAL",
    "applied_price"
  );

  addColumn(
    "purchases",
    "applied_cost_price REAL",
    "applied_cost_price"
  );

  addColumn(
    "purchases",
    "created_product INTEGER",
    "created_product"
  );

  /* =========================
     INSTALLMENTS
  ========================= */

  addColumn(
    "installments",
    "note TEXT",
    "note"
  );

  /* =========================
     LOGS
  ========================= */

  addColumn(
    "logs",
    "username TEXT",
    "username"
  );

  addColumn(
    "logs",
    "ip_address TEXT",
    "ip_address"
  );
}

/* ==========================================
   DEFAULT ADMIN
========================================== */

function createDefaultAdmin() {
  const user =
    process.env
      .ADMIN_USER ||
    "admin";

  const configuredPass =
    process.env
      .ADMIN_PASS;

  const pass =
    configuredPass ||
    crypto
      .randomBytes(18)
      .toString("base64url");

  const matchingAdmins = db.prepare(`
    SELECT id, username
    FROM users
    WHERE LOWER(username)=LOWER(?)
    ORDER BY CASE WHEN username=? THEN 0 ELSE 1 END, id ASC
    LIMIT 2
  `).all(user, user);

  // Prefer an exact legacy match when historical case variants exist. If the
  // requested name is ambiguous, do not create or reset an arbitrary account.
  const row = matchingAdmins.length > 1 && matchingAdmins[0].username !== user
    ? null
    : matchingAdmins[0];

  if (matchingAdmins.length > 1 && !row) {
    log("Default admin bootstrap skipped: case-insensitive username conflicts require review");
    return;
  }

  if (!row) {
    const hash =
      bcrypt.hashSync(
        pass,
        10
      );

    db.prepare(`
      INSERT INTO users
      (
        username,
        password,
        role,
        branch_id,
        is_active
      )
      VALUES (?, ?, 'admin', 1, 1)
    `).run(
      user,
      hash
    );

    log(
      "Default admin created"
    );

    if (!configuredPass) {
      log(
        `Generated initial admin password for ${user} (redacted from logs; set ADMIN_PASS to configure explicitly)`
      );
    }
    return;
  }

  // Reset only the admin in a copied release seed on its first launch.
  if (
    process.env.RESET_ADMIN_PASSWORD === "1" &&
    configuredPass
  ) {
    const hash = bcrypt.hashSync(
      configuredPass,
      10
    );

    db.prepare(`
      UPDATE users
      SET password=?, is_active=1
      WHERE id=?
    `).run(hash, row.id);

    log(
      "First-run admin password configured"
    );
  }
}

/* ==========================================
   INITIAL OWNER BOOTSTRAP
========================================== */

// A fresh installation starts with a primary administrator. If no active
// owner exists, that trusted primary account becomes the initial owner.
// Its username and password are unchanged; old sessions are revoked.
function ensureInitialOwner() {
  // Test suites intentionally create isolated administrator fixtures and
  // assert role-specific behavior. Never rewrite those fixtures at module load.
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

/* ==========================================
   BACKUP
========================================== */

async function backup() {
  const dir = BACKUP_DIR;

  if (
    !fs.existsSync(
      dir
    )
  ) {
    fs.mkdirSync(
      dir,
      {
        recursive: true
      }
    );
  }

  const file =
    path.join(
      dir,
      `backup_${Date.now()}.db`
    );

  await db.backup(file);

  let artifactPath = file;
  if (process.env.BACKUP_ENCRYPTION_KEY) {
    try {
      const { encryptBackupFile } = require("./utils/encryptedBackup");
      artifactPath = encryptBackupFile(
        file,
        `${file}.enc`,
        process.env.BACKUP_ENCRYPTION_KEY
      );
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

  log(
    "Backup created"
  );

  return artifactPath;
}

/* ==========================================
   INIT
========================================== */

createTables();
migrations();

// Preserve a consistent pre-migration snapshot before adding customer IDs
// to a database that already contains sales or installment records.
const customerIdentityMigrationPending =
  !isCustomerIdentityMigrationApplied(db);

if (customerIdentityMigrationPending) {
  const hasHistory = db.prepare(`
    SELECT
      EXISTS(SELECT 1 FROM sales) OR
      EXISTS(SELECT 1 FROM installments)
      AS has_history
  `).get().has_history;

  if (hasHistory) {
    const backupDir = BACKUP_DIR;
    fs.mkdirSync(backupDir, { recursive: true });
    const backupName = `pre_customer_identity_${new Date().toISOString().replace(/[:.]/g, "-")}.db`;
    const backupPath = path.join(backupDir, backupName);
    createPreMigrationBackup(db, backupPath);
    log("Pre-migration customer history backup created:", backupPath);
  }
}

migrateCustomerIdentity(db);
// Add branch ownership columns and a registry without assigning legacy records.
migrateBranchFoundation(db);
migrateBusinessActivities(db);
migrateInventoryMovements(db);
migrateStocktakes(db);
migrateStocktakeApprovals(db);
migrateAccountingCore(db);
migrateTreasuryCore(db);
migrateWarehouseInventory(db);
migrateCommercialDocuments(db);
migrateFinancialSubledgers(db);
migrateAssetsChecksExpenses(db);
migrateManufacturingCore(db);

// Enforce case-insensitive username identity while preserving any legacy collisions.
const usernameMigration = migrateUsernames(db);
if (usernameMigration.legacyConflictGroups > 0) {
  log(
    "Existing case-insensitive username conflict groups were preserved for owner review:",
    usernameMigration.legacyConflictGroups
  );
}

createDefaultAdmin();
ensureInitialOwner();

/* ==========================================
   EXPORT
========================================== */

module.exports = {
  get: (
    sql,
    params = []
  ) =>
    db.prepare(sql).get(
      ...params
    ),

  query: (
    sql,
    params = []
  ) =>
    db.prepare(sql).all(
      ...params
    ),

  run: (
    sql,
    params = []
  ) =>
    db.prepare(sql).run(
      ...params
    ),

  exec: (...a) =>
    db.exec(...a),

  prepare: (...a) =>
    db.prepare(...a),

  pragma: (...a) =>
    db.pragma(...a),

  transaction:
    (...a) =>
      db.transaction(
        ...a
      ),

  backup,
  backupDirectory: BACKUP_DIR,

  raw: db
};
