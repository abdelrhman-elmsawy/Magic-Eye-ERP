"use strict";

function tableExists(db, table) {
  return Boolean(
    db.prepare(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?"
    ).get(table)
  );
}

function columnExists(db, table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all()
    .some((item) => item.name === column);
}

function ensureCustomerId(db, table) {
  if (!tableExists(db, table)) return;
  if (!columnExists(db, table, "customer_id")) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN customer_id INTEGER`);
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_${table}_customer_id ON ${table}(customer_id)`);
}

/**
 * Link legacy history only when the customer identity is provable.
 * Sales have no historical phone field, so only unique normalized names match.
 * Installments may also use an exact phone match to disambiguate duplicate names.
 * Ambiguous/unmatched rows remain intact and unlinked for manual review.
 */
function migrateCustomerIdentity(db) {
  if (!tableExists(db, "customers")) return { salesLinked: 0, installmentsLinked: 0 };

  const run = db.transaction(() => {
    ensureCustomerId(db, "sales");
    ensureCustomerId(db, "installments");

    let salesLinked = 0;
    let installmentsLinked = 0;

    if (tableExists(db, "sales")) {
      const result = db.prepare(`
        UPDATE sales AS s
        SET customer_id = (
          SELECT MIN(c.id)
          FROM customers c
          WHERE trim(c.name) COLLATE NOCASE = trim(s.customer_name) COLLATE NOCASE
        )
        WHERE s.customer_id IS NULL
          AND trim(COALESCE(s.customer_name, '')) <> ''
          AND lower(trim(s.customer_name)) <> 'cash'
          AND (
            SELECT COUNT(*)
            FROM customers c
            WHERE trim(c.name) COLLATE NOCASE = trim(s.customer_name) COLLATE NOCASE
          ) = 1
      `).run();
      salesLinked = result.changes;
    }

    if (tableExists(db, "installments")) {
      const result = db.prepare(`
        UPDATE installments AS i
        SET customer_id = (
          SELECT MIN(c.id)
          FROM customers c
          WHERE trim(c.name) COLLATE NOCASE = trim(i.customer_name) COLLATE NOCASE
            AND (
              trim(COALESCE(i.phone, '')) = ''
              OR trim(COALESCE(c.phone, '')) = trim(i.phone)
            )
        )
        WHERE i.customer_id IS NULL
          AND trim(COALESCE(i.customer_name, '')) <> ''
          AND lower(trim(i.customer_name)) <> 'cash'
          AND (
            SELECT COUNT(*)
            FROM customers c
            WHERE trim(c.name) COLLATE NOCASE = trim(i.customer_name) COLLATE NOCASE
              AND (
                trim(COALESCE(i.phone, '')) = ''
                OR trim(COALESCE(c.phone, '')) = trim(i.phone)
              )
          ) = 1
      `).run();
      installmentsLinked = result.changes;
    }

    return { salesLinked, installmentsLinked };
  });

  return run.immediate();
}

function createPreMigrationBackup(db, backupPath) {
  const escapedPath = String(backupPath).replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escapedPath}'`);
  return backupPath;
}

module.exports = {
  migrateCustomerIdentity,
  createPreMigrationBackup
};
