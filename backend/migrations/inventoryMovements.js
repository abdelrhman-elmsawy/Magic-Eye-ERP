"use strict";

/** Adds an append-only quantity ledger without inventing legacy stock history. */
function migrateInventoryMovements(db) {
  const run = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS inventory_movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        branch_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        movement_type TEXT NOT NULL CHECK (movement_type IN (
          'opening_balance', 'purchase_receipt', 'purchase_reversal',
          'sale_issue', 'sale_reversal', 'manual_receipt', 'product_retirement'
        )),
        quantity_delta REAL NOT NULL CHECK (quantity_delta <> 0),
        quantity_before REAL NOT NULL CHECK (quantity_before >= 0),
        quantity_after REAL NOT NULL CHECK (quantity_after >= 0),
        source_type TEXT NOT NULL,
        source_id INTEGER,
        actor_id INTEGER,
        actor_name TEXT,
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CHECK (ABS(quantity_before + quantity_delta - quantity_after) < 0.000001)
      );
      CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_branch_id
        ON inventory_movements(product_id, branch_id, id DESC);
      CREATE INDEX IF NOT EXISTS idx_inventory_movements_branch_created
        ON inventory_movements(branch_id, id DESC);
      CREATE TRIGGER IF NOT EXISTS trg_inventory_movements_no_update
        BEFORE UPDATE ON inventory_movements
        BEGIN SELECT RAISE(ABORT, 'Inventory movements are append-only'); END;
      CREATE TRIGGER IF NOT EXISTS trg_inventory_movements_no_delete
        BEFORE DELETE ON inventory_movements
        BEGIN SELECT RAISE(ABORT, 'Inventory movements are append-only'); END;
      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const migrationName = "inventory_movements_v1";
    const alreadyApplied = Boolean(
      db.prepare("SELECT 1 FROM app_migrations WHERE name=?").get(migrationName)
    );
    if (!alreadyApplied) {
      db.prepare("INSERT INTO app_migrations (name) VALUES (?)").run(migrationName);
    }
    return { alreadyApplied };
  });

  return run.immediate();
}

module.exports = { migrateInventoryMovements };
