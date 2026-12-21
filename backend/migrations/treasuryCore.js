"use strict";

/**
 * Phase 6 — Cashboxes, Banks & Treasury Core.
 *
 * Additive, idempotent migration linking branch-scoped cashboxes/bank accounts
 * to the accrual-basis double-entry accounting core (EGP base currency).
 * Does not fabricate historical cash/bank balances.
 */
function migrateTreasuryCore(db) {
  const run = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS treasury_accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        code TEXT NOT NULL UNIQUE,
        name_ar TEXT NOT NULL,
        name_en TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('cashbox', 'bank')),
        gl_account_id INTEGER REFERENCES accounting_accounts(id),
        bank_name TEXT NOT NULL DEFAULT '',
        account_number TEXT NOT NULL DEFAULT '',
        currency_code TEXT NOT NULL DEFAULT 'EGP',
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_treasury_accounts_branch
        ON treasury_accounts(branch_id, is_active, kind);

      CREATE TABLE IF NOT EXISTS treasury_movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        treasury_account_id INTEGER NOT NULL REFERENCES treasury_accounts(id),
        branch_id INTEGER NOT NULL,
        movement_type TEXT NOT NULL CHECK (movement_type IN ('receipt', 'payment', 'transfer_in', 'transfer_out')),
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        balance_before_cents INTEGER NOT NULL CHECK (balance_before_cents >= 0),
        balance_after_cents INTEGER NOT NULL CHECK (balance_after_cents >= 0),
        counter_account_id INTEGER REFERENCES accounting_accounts(id),
        journal_entry_id INTEGER REFERENCES journal_entries(id),
        reference TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        actor_id INTEGER,
        actor_name TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_treasury_movements_account
        ON treasury_movements(treasury_account_id, id DESC);
      CREATE INDEX IF NOT EXISTS idx_treasury_movements_branch
        ON treasury_movements(branch_id, id DESC);

      CREATE TRIGGER IF NOT EXISTS trg_treasury_movements_no_update
        BEFORE UPDATE ON treasury_movements
        BEGIN
          SELECT RAISE(ABORT, 'Treasury movements are append-only');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_treasury_movements_no_delete
        BEFORE DELETE ON treasury_movements
        BEGIN
          SELECT RAISE(ABORT, 'Treasury movements are append-only');
        END;

      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    db.prepare(`
      INSERT OR IGNORE INTO app_migrations (name)
      VALUES ('treasury_core_v1')
    `).run();
  });

  run();
}

module.exports = { migrateTreasuryCore };
