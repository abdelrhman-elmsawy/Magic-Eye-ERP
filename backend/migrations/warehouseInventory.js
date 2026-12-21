"use strict";

/**
 * Phase 7 — Multi-Warehouse Inventory & Multiple Units/Barcodes Foundation.
 *
 * Additive, idempotent migration. Does not alter existing products.quantity
 * or fabricate historical warehouse balances.
 */
function migrateWarehouseInventory(db) {
  const run = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS warehouses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        code TEXT NOT NULL UNIQUE,
        name_ar TEXT NOT NULL,
        name_en TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_warehouses_branch
        ON warehouses(branch_id, is_active);

      CREATE TABLE IF NOT EXISTS warehouse_stock (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
        product_id INTEGER NOT NULL REFERENCES products(id),
        branch_id INTEGER NOT NULL,
        quantity REAL NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (warehouse_id, product_id)
      );

      CREATE INDEX IF NOT EXISTS idx_warehouse_stock_branch
        ON warehouse_stock(branch_id, warehouse_id);

      CREATE TABLE IF NOT EXISTS warehouse_transfers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transfer_number TEXT NOT NULL UNIQUE,
        branch_id INTEGER NOT NULL,
        from_warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
        to_warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
        product_id INTEGER NOT NULL REFERENCES products(id),
        quantity REAL NOT NULL CHECK (quantity > 0),
        note TEXT NOT NULL DEFAULT '',
        actor_id INTEGER,
        actor_name TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CHECK (from_warehouse_id <> to_warehouse_id)
      );

      CREATE INDEX IF NOT EXISTS idx_warehouse_transfers_branch
        ON warehouse_transfers(branch_id, id DESC);

      CREATE TRIGGER IF NOT EXISTS trg_warehouse_transfers_no_update
        BEFORE UPDATE ON warehouse_transfers
        BEGIN
          SELECT RAISE(ABORT, 'Warehouse transfers are append-only');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_warehouse_transfers_no_delete
        BEFORE DELETE ON warehouse_transfers
        BEGIN
          SELECT RAISE(ABORT, 'Warehouse transfers are append-only');
        END;

      CREATE TABLE IF NOT EXISTS product_units (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        branch_id INTEGER NOT NULL,
        unit_name TEXT NOT NULL,
        barcode TEXT NOT NULL UNIQUE,
        conversion_factor REAL NOT NULL DEFAULT 1 CHECK (conversion_factor > 0),
        sale_price_cents INTEGER CHECK (sale_price_cents IS NULL OR sale_price_cents >= 0),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_product_units_product
        ON product_units(product_id, is_active);

      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    db.prepare(`
      INSERT OR IGNORE INTO app_migrations (name)
      VALUES ('warehouse_inventory_v1')
    `).run();
  });

  run();
}

module.exports = { migrateWarehouseInventory };
