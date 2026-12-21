"use strict";

/**
 * Phase 10 — Fixed Assets, Checks & Expenses.
 *
 * Additive, idempotent migration providing fixed assets with append-only
 * depreciation entries, receivable/payable check register, and operational expenses.
 */
function migrateAssetsChecksExpenses(db) {
  const run = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS fixed_assets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        asset_code TEXT NOT NULL UNIQUE,
        name_ar TEXT NOT NULL,
        name_en TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        purchase_date TEXT NOT NULL,
        cost_cents INTEGER NOT NULL CHECK (cost_cents > 0),
        salvage_cents INTEGER NOT NULL DEFAULT 0 CHECK (salvage_cents >= 0 AND salvage_cents <= cost_cents),
        useful_life_months INTEGER NOT NULL CHECK (useful_life_months > 0),
        accumulated_depreciation_cents INTEGER NOT NULL DEFAULT 0 CHECK (accumulated_depreciation_cents >= 0),
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disposed', 'fully_depreciated')),
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_fixed_assets_branch
        ON fixed_assets(branch_id, status);

      CREATE TABLE IF NOT EXISTS asset_depreciation_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        asset_id INTEGER NOT NULL REFERENCES fixed_assets(id),
        branch_id INTEGER NOT NULL,
        period_date TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        note TEXT NOT NULL DEFAULT '',
        actor_id INTEGER,
        actor_name TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_asset_depr_asset
        ON asset_depreciation_entries(asset_id, period_date);

      CREATE TRIGGER IF NOT EXISTS trg_asset_depr_no_update
        BEFORE UPDATE ON asset_depreciation_entries
        BEGIN
          SELECT RAISE(ABORT, 'Asset depreciation entries are append-only');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_asset_depr_no_delete
        BEFORE DELETE ON asset_depreciation_entries
        BEGIN
          SELECT RAISE(ABORT, 'Asset depreciation entries are append-only');
        END;

      CREATE TABLE IF NOT EXISTS checks_register (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        check_number TEXT NOT NULL,
        direction TEXT NOT NULL CHECK (direction IN ('receivable', 'payable')),
        bank_name TEXT NOT NULL DEFAULT '',
        party_type TEXT NOT NULL DEFAULT 'none' CHECK (party_type IN ('customer', 'supplier', 'none')),
        party_id INTEGER,
        party_name TEXT NOT NULL DEFAULT '',
        issue_date TEXT NOT NULL,
        due_date TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'deposited', 'cleared', 'bounced', 'cancelled')),
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (branch_id, check_number, direction)
      );

      CREATE INDEX IF NOT EXISTS idx_checks_register_branch
        ON checks_register(branch_id, direction, status, due_date);

      CREATE TABLE IF NOT EXISTS operational_expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        expense_number TEXT NOT NULL UNIQUE,
        category TEXT NOT NULL DEFAULT 'general',
        expense_date TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        account_id INTEGER,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'void')),
        actor_id INTEGER,
        actor_name TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_operational_expenses_branch
        ON operational_expenses(branch_id, status, expense_date);

      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    db.prepare(`
      INSERT OR IGNORE INTO app_migrations (name)
      VALUES ('assets_checks_expenses_v1')
    `).run();
  });

  run();
}

module.exports = { migrateAssetsChecksExpenses };
