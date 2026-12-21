"use strict";

/**
 * Phase 9 — Customers, Suppliers & Financial Subledgers.
 *
 * Additive, idempotent migration providing credit-limit profiles,
 * append-only party subledger statements, and dated installment schedules.
 */
function migrateFinancialSubledgers(db) {
  const run = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS party_profiles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        party_type TEXT NOT NULL CHECK (party_type IN ('customer', 'supplier')),
        party_id INTEGER NOT NULL,
        credit_limit_cents INTEGER NOT NULL DEFAULT 0 CHECK (credit_limit_cents >= 0),
        opening_balance_cents INTEGER NOT NULL DEFAULT 0,
        opening_balance_date TEXT,
        payment_terms_days INTEGER NOT NULL DEFAULT 0 CHECK (payment_terms_days >= 0),
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (branch_id, party_type, party_id)
      );

      CREATE TABLE IF NOT EXISTS party_ledger_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        party_type TEXT NOT NULL CHECK (party_type IN ('customer', 'supplier')),
        party_id INTEGER NOT NULL,
        entry_date TEXT NOT NULL,
        entry_type TEXT NOT NULL CHECK (entry_type IN (
          'opening_balance',
          'invoice',
          'return',
          'payment',
          'receipt',
          'adjustment'
        )),
        reference_type TEXT NOT NULL DEFAULT '',
        reference_id INTEGER,
        debit_cents INTEGER NOT NULL DEFAULT 0 CHECK (debit_cents >= 0),
        credit_cents INTEGER NOT NULL DEFAULT 0 CHECK (credit_cents >= 0),
        description TEXT NOT NULL DEFAULT '',
        actor_id INTEGER,
        actor_name TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CHECK (debit_cents > 0 OR credit_cents > 0),
        CHECK (NOT (debit_cents > 0 AND credit_cents > 0))
      );

      CREATE INDEX IF NOT EXISTS idx_party_ledger_lookup
        ON party_ledger_entries(branch_id, party_type, party_id, entry_date, id);

      CREATE TRIGGER IF NOT EXISTS trg_party_ledger_no_update
        BEFORE UPDATE ON party_ledger_entries
        BEGIN
          SELECT RAISE(ABORT, 'Party subledger entries are append-only');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_party_ledger_no_delete
        BEFORE DELETE ON party_ledger_entries
        BEGIN
          SELECT RAISE(ABORT, 'Party subledger entries are append-only');
        END;

      CREATE TABLE IF NOT EXISTS installment_schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NOT NULL,
        party_type TEXT NOT NULL CHECK (party_type IN ('customer', 'supplier')),
        party_id INTEGER NOT NULL,
        document_id INTEGER,
        due_date TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        paid_cents INTEGER NOT NULL DEFAULT 0 CHECK (paid_cents >= 0 AND paid_cents <= amount_cents),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid', 'overdue')),
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_installment_schedules_branch
        ON installment_schedules(branch_id, party_type, party_id, due_date);

      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    db.prepare(`
      INSERT OR IGNORE INTO app_migrations (name)
      VALUES ('financial_subledgers_v1')
    `).run();
  });

  run();
}

module.exports = { migrateFinancialSubledgers };
