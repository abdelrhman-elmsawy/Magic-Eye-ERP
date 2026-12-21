"use strict";

/**
 * Phase 11 — Manufacturing & Production (BOM & Production Orders).
 *
 * Additive, idempotent migration providing bills of material,
 * component requirements, production orders, and append-only consumptions.
 */
function migrateManufacturingCore(db) {
  const run = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS bills_of_material (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        bom_code TEXT NOT NULL UNIQUE,
        name_ar TEXT NOT NULL,
        name_en TEXT NOT NULL,
        finished_product_id INTEGER NOT NULL REFERENCES products(id),
        output_quantity REAL NOT NULL DEFAULT 1 CHECK (output_quantity > 0),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_boms_branch
        ON bills_of_material(branch_id, is_active);

      CREATE TABLE IF NOT EXISTS bom_components (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bom_id INTEGER NOT NULL REFERENCES bills_of_material(id) ON DELETE CASCADE,
        component_product_id INTEGER NOT NULL REFERENCES products(id),
        quantity_required REAL NOT NULL CHECK (quantity_required > 0),
        unit_cost_cents INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_cents >= 0),
        sort_order INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_bom_components_bom
        ON bom_components(bom_id, sort_order);

      CREATE TABLE IF NOT EXISTS production_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        order_number TEXT NOT NULL UNIQUE,
        bom_id INTEGER NOT NULL REFERENCES bills_of_material(id),
        warehouse_id INTEGER REFERENCES warehouses(id),
        planned_quantity REAL NOT NULL CHECK (planned_quantity > 0),
        actual_quantity REAL NOT NULL DEFAULT 0 CHECK (actual_quantity >= 0),
        estimated_cost_cents INTEGER NOT NULL DEFAULT 0 CHECK (estimated_cost_cents >= 0),
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_progress', 'completed', 'cancelled')),
        started_at TEXT,
        completed_at TEXT,
        notes TEXT NOT NULL DEFAULT '',
        actor_id INTEGER,
        actor_name TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_production_orders_branch
        ON production_orders(branch_id, status, id DESC);

      CREATE TABLE IF NOT EXISTS production_consumptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL REFERENCES production_orders(id),
        branch_id INTEGER NOT NULL,
        component_product_id INTEGER NOT NULL REFERENCES products(id),
        quantity_consumed REAL NOT NULL CHECK (quantity_consumed > 0),
        unit_cost_cents INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_cents >= 0),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_production_consumptions_order
        ON production_consumptions(order_id);

      CREATE TRIGGER IF NOT EXISTS trg_prod_consumptions_no_update
        BEFORE UPDATE ON production_consumptions
        BEGIN
          SELECT RAISE(ABORT, 'Production consumption records are append-only');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_prod_consumptions_no_delete
        BEFORE DELETE ON production_consumptions
        BEGIN
          SELECT RAISE(ABORT, 'Production consumption records are append-only');
        END;

      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    db.prepare(`
      INSERT OR IGNORE INTO app_migrations (name)
      VALUES ('manufacturing_core_v1')
    `).run();
  });

  run();
}

module.exports = { migrateManufacturingCore };
