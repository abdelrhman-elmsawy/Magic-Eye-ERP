"use strict";

/** Adds draft count sessions without a policy for posting stock variances. */
function migrateStocktakes(db) {
  const run = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS stocktakes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'counting' CHECK (status='counting'),
        note TEXT NOT NULL DEFAULT '',
        created_by INTEGER,
        created_by_name TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_stocktakes_branch_id
        ON stocktakes(branch_id, id DESC);

      CREATE TABLE IF NOT EXISTS stocktake_counts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id) ON DELETE RESTRICT,
        branch_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        counted_quantity REAL NOT NULL CHECK (counted_quantity >= 0 AND counted_quantity <= 999999),
        book_quantity_at_count REAL NOT NULL CHECK (book_quantity_at_count >= 0),
        movement_id_at_count INTEGER NOT NULL DEFAULT 0 CHECK (movement_id_at_count >= 0),
        note TEXT NOT NULL DEFAULT '',
        counted_by INTEGER,
        counted_by_name TEXT,
        counted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_stocktake_counts_session_product
        ON stocktake_counts(stocktake_id, product_id, id DESC);
      CREATE TRIGGER IF NOT EXISTS trg_stocktakes_no_update
        BEFORE UPDATE ON stocktakes
        BEGIN SELECT RAISE(ABORT, 'Stocktake sessions are append-only'); END;
      CREATE TRIGGER IF NOT EXISTS trg_stocktakes_no_delete
        BEFORE DELETE ON stocktakes
        BEGIN SELECT RAISE(ABORT, 'Stocktake sessions are append-only'); END;
      CREATE TRIGGER IF NOT EXISTS trg_stocktake_counts_no_update
        BEFORE UPDATE ON stocktake_counts
        BEGIN SELECT RAISE(ABORT, 'Stocktake counts are append-only'); END;
      CREATE TRIGGER IF NOT EXISTS trg_stocktake_counts_no_delete
        BEFORE DELETE ON stocktake_counts
        BEGIN SELECT RAISE(ABORT, 'Stocktake counts are append-only'); END;
      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const name = "stocktakes_v1";
    const alreadyApplied = Boolean(db.prepare("SELECT 1 FROM app_migrations WHERE name=?").get(name));
    if (!alreadyApplied) db.prepare("INSERT INTO app_migrations (name) VALUES (?)").run(name);
    return { alreadyApplied };
  });
  return run.immediate();
}

module.exports = { migrateStocktakes };
