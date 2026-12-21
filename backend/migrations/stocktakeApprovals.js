"use strict";

/**
 * Adds append-only stocktake approvals/adjustments and extends
 * inventory_movements.movement_type to allow 'stocktake_adjustment'
 * without altering existing stocktakes or fabricating history.
 */
function migrateStocktakeApprovals(db) {
  const run = db.transaction(() => {
    const movementsTable = db
      .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='inventory_movements'")
      .get();

    if (movementsTable && !String(movementsTable.sql || "").includes("'stocktake_adjustment'")) {
      const existingCount = Number(
        db.prepare("SELECT COUNT(*) AS total FROM inventory_movements").get()?.total || 0
      );

      db.exec(`
        DROP TRIGGER IF EXISTS trg_inventory_movements_no_update;
        DROP TRIGGER IF EXISTS trg_inventory_movements_no_delete;
        DROP INDEX IF EXISTS idx_inventory_movements_product_branch_id;
        DROP INDEX IF EXISTS idx_inventory_movements_branch_created;

        CREATE TABLE inventory_movements_v2 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          product_id INTEGER NOT NULL,
          branch_id INTEGER NOT NULL,
          product_name TEXT NOT NULL,
          movement_type TEXT NOT NULL CHECK (movement_type IN (
            'opening_balance', 'purchase_receipt', 'purchase_reversal',
            'sale_issue', 'sale_reversal', 'manual_receipt', 'product_retirement',
            'stocktake_adjustment'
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

        INSERT INTO inventory_movements_v2 (
          id, product_id, branch_id, product_name, movement_type,
          quantity_delta, quantity_before, quantity_after, source_type,
          source_id, actor_id, actor_name, note, created_at
        )
        SELECT
          id, product_id, branch_id, product_name, movement_type,
          quantity_delta, quantity_before, quantity_after, source_type,
          source_id, actor_id, actor_name, note, created_at
        FROM inventory_movements
        ORDER BY id ASC;

        DROP TABLE inventory_movements;
        ALTER TABLE inventory_movements_v2 RENAME TO inventory_movements;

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
      `);

      const copiedCount = Number(
        db.prepare("SELECT COUNT(*) AS total FROM inventory_movements").get()?.total || 0
      );
      if (copiedCount !== existingCount) {
        throw new Error("Inventory movements rebuild row count mismatch");
      }
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS stocktake_approvals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stocktake_id INTEGER NOT NULL UNIQUE REFERENCES stocktakes(id) ON DELETE RESTRICT,
        branch_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'approved' CHECK (status='approved'),
        reason TEXT NOT NULL DEFAULT '',
        line_count INTEGER NOT NULL CHECK (line_count >= 0),
        adjusted_line_count INTEGER NOT NULL CHECK (adjusted_line_count >= 0),
        approved_by INTEGER,
        approved_by_name TEXT,
        approved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_stocktake_approvals_branch_id
        ON stocktake_approvals(branch_id, stocktake_id DESC);

      CREATE TABLE IF NOT EXISTS stocktake_adjustments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        approval_id INTEGER NOT NULL REFERENCES stocktake_approvals(id) ON DELETE RESTRICT,
        stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id) ON DELETE RESTRICT,
        branch_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        counted_quantity REAL NOT NULL CHECK (counted_quantity >= 0 AND counted_quantity <= 999999),
        expected_book_quantity REAL NOT NULL CHECK (expected_book_quantity >= 0),
        variance REAL NOT NULL,
        movement_id INTEGER REFERENCES inventory_movements(id) ON DELETE RESTRICT,
        reason TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_stocktake_adjustments_stocktake_id
        ON stocktake_adjustments(stocktake_id, product_id);

      CREATE TRIGGER IF NOT EXISTS trg_stocktake_approvals_no_update
        BEFORE UPDATE ON stocktake_approvals
        BEGIN SELECT RAISE(ABORT, 'Stocktake approvals are append-only'); END;
      CREATE TRIGGER IF NOT EXISTS trg_stocktake_approvals_no_delete
        BEFORE DELETE ON stocktake_approvals
        BEGIN SELECT RAISE(ABORT, 'Stocktake approvals are append-only'); END;
      CREATE TRIGGER IF NOT EXISTS trg_stocktake_adjustments_no_update
        BEFORE UPDATE ON stocktake_adjustments
        BEGIN SELECT RAISE(ABORT, 'Stocktake adjustments are append-only'); END;
      CREATE TRIGGER IF NOT EXISTS trg_stocktake_adjustments_no_delete
        BEFORE DELETE ON stocktake_adjustments
        BEGIN SELECT RAISE(ABORT, 'Stocktake adjustments are append-only'); END;

      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const name = "stocktake_approvals_v2";
    const alreadyApplied = Boolean(
      db.prepare("SELECT 1 FROM app_migrations WHERE name=?").get(name)
    );
    if (!alreadyApplied) {
      db.prepare("INSERT INTO app_migrations (name) VALUES (?)").run(name);
    }
    return { alreadyApplied };
  });

  return run.immediate();
}

module.exports = { migrateStocktakeApprovals };
