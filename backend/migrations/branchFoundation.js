"use strict";

const OPERATIONAL_TABLES = [
  "products",
  "sales",
  "purchases",
  "customers",
  "suppliers",
  "installments",
  "logs"
];

function tableExists(db, table) {
  return Boolean(
    db.prepare(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?"
    ).get(table)
  );
}

function columnExists(db, table, column) {
  if (!tableExists(db, table)) return false;
  return db.prepare("PRAGMA table_info(" + table + ")").all()
    .some((item) => item.name === column);
}

function ensureBranchColumn(db, table) {
  if (!tableExists(db, table) || columnExists(db, table, "branch_id")) return false;
  db.exec("ALTER TABLE " + table + " ADD COLUMN branch_id INTEGER");
  return true;
}

function createBranchRegistry(db, options = {}) {
  const { cleanSlate = false } = options;
  db.exec(
    "CREATE TABLE IF NOT EXISTS branches (" +
    "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
    "code TEXT NOT NULL UNIQUE, " +
    "name TEXT NOT NULL, " +
    "is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)), " +
    "is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)), " +
    "created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, " +
    "updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" +
    ")"
  );

  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_branches_single_default " +
    "ON branches(is_default) WHERE is_default=1"
  );

  // In clean-slate first-run mode, leave branches empty so the owner creates
  // their own main branch during the Setup Wizard.
  if (!cleanSlate) {
    // Existing installs already default users to branch_id=1.
    // This registry row does not assign any historical operational records.
    db.prepare(
      "INSERT OR IGNORE INTO branches (id, code, name, is_active, is_default) " +
      "VALUES (1, 'MAIN', 'Main Branch', 1, 1)"
    ).run();
  }

  // Preserve existing user branch references, but require verification for
  // branch IDs other than the existing default.
  if (tableExists(db, "users") && columnExists(db, "users", "branch_id")) {
    const ids = db.prepare(
      "SELECT DISTINCT branch_id FROM users " +
      "WHERE branch_id IS NOT NULL AND branch_id > 1"
    ).all();

    const insertPlaceholder = db.prepare(
      "INSERT OR IGNORE INTO branches " +
      "(id, code, name, is_active, is_default) VALUES (?, ?, ?, 0, 0)"
    );

    for (const row of ids) {
      const id = Number(row.branch_id);
      if (!Number.isSafeInteger(id) || id <= 1) continue;
      insertPlaceholder.run(id, "LEGACY-" + id, "Unverified branch #" + id);
    }
  }
}

function createBranchReferenceGuards(db, table) {
  if (!tableExists(db, table) || !columnExists(db, table, "branch_id")) return;

  db.exec(
    "CREATE TRIGGER IF NOT EXISTS trg_" + table + "_branch_id_insert " +
    "BEFORE INSERT ON " + table + " " +
    "WHEN NEW.branch_id IS NOT NULL AND NOT EXISTS (" +
      "SELECT 1 FROM branches WHERE id=NEW.branch_id AND is_active=1" +
    ") " +
    "BEGIN SELECT RAISE(ABORT, 'Unknown or inactive branch_id'); END"
  );

  db.exec(
    "CREATE TRIGGER IF NOT EXISTS trg_" + table + "_branch_id_update " +
    "BEFORE UPDATE OF branch_id ON " + table + " " +
    "WHEN NEW.branch_id IS NOT NULL AND NEW.branch_id <> OLD.branch_id AND NOT EXISTS (" +
      "SELECT 1 FROM branches WHERE id=NEW.branch_id AND is_active=1" +
    ") " +
    "BEGIN SELECT RAISE(ABORT, 'Unknown or inactive branch_id'); END"
  );
}

function createRelationshipGuards(db) {
  const definitions = [
    {
      table: "sales",
      columns: ["product_id", "customer_id"],
      checks: [
        "NEW.product_id IS NOT NULL AND NOT EXISTS (" +
          "SELECT 1 FROM products p WHERE p.id=NEW.product_id " +
          "AND p.branch_id=NEW.branch_id)",
        "NEW.customer_id IS NOT NULL AND NOT EXISTS (" +
          "SELECT 1 FROM customers c WHERE c.id=NEW.customer_id " +
          "AND c.branch_id=NEW.branch_id)"
      ]
    },
    {
      table: "purchases",
      columns: ["product_id", "supplier_id"],
      checks: [
        "NEW.product_id IS NOT NULL AND NOT EXISTS (" +
          "SELECT 1 FROM products p WHERE p.id=NEW.product_id " +
          "AND p.branch_id=NEW.branch_id)",
        "NEW.supplier_id IS NOT NULL AND NOT EXISTS (" +
          "SELECT 1 FROM suppliers s WHERE s.id=NEW.supplier_id " +
          "AND s.branch_id=NEW.branch_id)"
      ]
    },
    {
      table: "installments",
      columns: ["customer_id"],
      checks: [
        "NEW.customer_id IS NOT NULL AND NOT EXISTS (" +
          "SELECT 1 FROM customers c WHERE c.id=NEW.customer_id " +
          "AND c.branch_id=NEW.branch_id)"
      ]
    }
  ];

  for (const item of definitions) {
    if (!tableExists(db, item.table) ||
        !columnExists(db, item.table, "branch_id")) continue;

    const checks = item.checks.filter((_, index) =>
      columnExists(db, item.table, item.columns[index])
    );
    if (!checks.length) continue;

    const condition = "NEW.branch_id IS NOT NULL AND (" +
      checks.join(" OR ") + ")";

    db.exec(
      "CREATE TRIGGER IF NOT EXISTS trg_" + item.table + "_branch_links_insert " +
      "BEFORE INSERT ON " + item.table + " WHEN " + condition + " " +
      "BEGIN SELECT RAISE(ABORT, 'Cross-branch relationship is not allowed'); END"
    );

    const updateColumns = ["branch_id", ...item.columns]
      .filter((column) => columnExists(db, item.table, column));
    db.exec(
      "CREATE TRIGGER IF NOT EXISTS trg_" + item.table + "_branch_links_update " +
      "BEFORE UPDATE OF " + updateColumns.join(", ") + " ON " + item.table +
      " WHEN " + condition + " " +
      "BEGIN SELECT RAISE(ABORT, 'Cross-branch relationship is not allowed'); END"
    );
  }
}

/**
 * Additive schema foundation only.
 * Existing business rows intentionally keep branch_id=NULL until an owner
 * explicitly reviews and maps their historical ownership.
 */
function migrateBranchFoundation(db, options = {}) {
  const run = db.transaction(() => {
    db.exec(
      "CREATE TABLE IF NOT EXISTS app_migrations (" +
      "name TEXT PRIMARY KEY, " +
      "applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" +
      ")"
    );

    createBranchRegistry(db, options);

    const addedColumns = [];
    for (const table of OPERATIONAL_TABLES) {
      if (ensureBranchColumn(db, table)) addedColumns.push(table);
      if (columnExists(db, table, "branch_id")) {
        db.exec(
          "CREATE INDEX IF NOT EXISTS idx_" + table + "_branch_id " +
          "ON " + table + "(branch_id)"
        );
      }
    }

    createBranchReferenceGuards(db, "users");
    for (const table of OPERATIONAL_TABLES) {
      createBranchReferenceGuards(db, table);
    }
    createRelationshipGuards(db);

    const migrationName = "branch_foundation_v1";
    const alreadyApplied = Boolean(
      db.prepare("SELECT 1 FROM app_migrations WHERE name=?").get(migrationName)
    );
    if (!alreadyApplied) {
      db.prepare("INSERT INTO app_migrations (name) VALUES (?)").run(migrationName);
    }

    return { alreadyApplied, addedColumns };
  });

  return run.immediate();
}

module.exports = {
  migrateBranchFoundation
};
