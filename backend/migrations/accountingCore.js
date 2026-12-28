"use strict";

/**
 * Phase 3 & 4 — Double-entry Accounting Core Foundation (accrual basis, EGP base).
 *
 * Owner-confirmed policy:
 * - Basis: Accrual.
 * - Currency: Single base currency ('EGP') with currency_code / exchange_rate columns ready for multi-currency.
 * - Posting mode: Customizable default Chart of Accounts + manual journal entries (draft -> posted -> reversed).
 * - Legacy data: Zero automatic posting of historical sales, purchases, or installments.
 */
const DEFAULT_ACCOUNTS = [
  // Assets (1xxx)
  { code: "1000", name_ar: "الأصول", name_en: "Assets", account_type: "asset", normal_balance: "debit", parent_code: null, allow_manual_posting: 0, is_system: 1 },
  { code: "1100", name_ar: "النقدية بالصندوق", name_en: "Cash on Hand", account_type: "asset", normal_balance: "debit", parent_code: "1000", allow_manual_posting: 1, is_system: 1 },
  { code: "1110", name_ar: "البنك", name_en: "Bank Accounts", account_type: "asset", normal_balance: "debit", parent_code: "1000", allow_manual_posting: 1, is_system: 1 },
  { code: "1200", name_ar: "العملاء (الذمم المدينة)", name_en: "Accounts Receivable", account_type: "asset", normal_balance: "debit", parent_code: "1000", allow_manual_posting: 1, is_system: 1 },
  { code: "1300", name_ar: "المخزون", name_en: "Inventory", account_type: "asset", normal_balance: "debit", parent_code: "1000", allow_manual_posting: 1, is_system: 1 },
  { code: "1400", name_ar: "مصروفات مدفوعة مقدمًا", name_en: "Prepaid Expenses", account_type: "asset", normal_balance: "debit", parent_code: "1000", allow_manual_posting: 1, is_system: 0 },
  { code: "1500", name_ar: "الأصول الثابتة", name_en: "Fixed Assets", account_type: "asset", normal_balance: "debit", parent_code: "1000", allow_manual_posting: 1, is_system: 0 },

  // Liabilities (2xxx)
  { code: "2000", name_ar: "الخصوم (الالتزامات)", name_en: "Liabilities", account_type: "liability", normal_balance: "credit", parent_code: null, allow_manual_posting: 0, is_system: 1 },
  { code: "2100", name_ar: "الموردون (الذمم الدائنة)", name_en: "Accounts Payable", account_type: "liability", normal_balance: "credit", parent_code: "2000", allow_manual_posting: 1, is_system: 1 },
  { code: "2200", name_ar: "مصروفات مستحقة", name_en: "Accrued Expenses", account_type: "liability", normal_balance: "credit", parent_code: "2000", allow_manual_posting: 1, is_system: 0 },
  { code: "2300", name_ar: "ضرائب مستحقة", name_en: "Taxes Payable", account_type: "liability", normal_balance: "credit", parent_code: "2000", allow_manual_posting: 1, is_system: 0 },

  // Equity (3xxx)
  { code: "3000", name_ar: "حقوق الملكية", name_en: "Equity", account_type: "equity", normal_balance: "credit", parent_code: null, allow_manual_posting: 0, is_system: 1 },
  { code: "3100", name_ar: "رأس المال", name_en: "Owner's Capital", account_type: "equity", normal_balance: "credit", parent_code: "3000", allow_manual_posting: 1, is_system: 1 },
  { code: "3200", name_ar: "الأرباح المحتجزة", name_en: "Retained Earnings", account_type: "equity", normal_balance: "credit", parent_code: "3000", allow_manual_posting: 1, is_system: 1 },

  // Revenue (4xxx)
  { code: "4000", name_ar: "الإيرادات", name_en: "Revenue", account_type: "revenue", normal_balance: "credit", parent_code: null, allow_manual_posting: 0, is_system: 1 },
  { code: "4100", name_ar: "إيرادات المبيعات", name_en: "Sales Revenue", account_type: "revenue", normal_balance: "credit", parent_code: "4000", allow_manual_posting: 1, is_system: 1 },
  { code: "4200", name_ar: "إيرادات أخرى", name_en: "Other Income", account_type: "revenue", normal_balance: "credit", parent_code: "4000", allow_manual_posting: 1, is_system: 0 },

  // Expenses (5xxx)
  { code: "5000", name_ar: "المصروفات", name_en: "Expenses", account_type: "expense", normal_balance: "debit", parent_code: null, allow_manual_posting: 0, is_system: 1 },
  { code: "5100", name_ar: "تكلفة البضاعة المباعة", name_en: "Cost of Goods Sold", account_type: "expense", normal_balance: "debit", parent_code: "5000", allow_manual_posting: 1, is_system: 1 },
  { code: "5200", name_ar: "الرواتب والأجور", name_en: "Salaries & Wages", account_type: "expense", normal_balance: "debit", parent_code: "5000", allow_manual_posting: 1, is_system: 0 },
  { code: "5300", name_ar: "الإيجار", name_en: "Rent Expense", account_type: "expense", normal_balance: "debit", parent_code: "5000", allow_manual_posting: 1, is_system: 0 },
  { code: "5400", name_ar: "المرافق والتشغيل", name_en: "Utilities & Operations", account_type: "expense", normal_balance: "debit", parent_code: "5000", allow_manual_posting: 1, is_system: 0 },
  { code: "5500", name_ar: "مصروفات عامة وإدارية", name_en: "General & Admin Expenses", account_type: "expense", normal_balance: "debit", parent_code: "5000", allow_manual_posting: 1, is_system: 0 }
];

function seedDefaultAccounts(db, currencyCode = "EGP") {
  const normalizedCurrency = String(currencyCode || "EGP").trim().toUpperCase().slice(0, 8) || "EGP";
  const countRow = db.prepare("SELECT COUNT(*) AS total FROM accounting_accounts").get();
  if (Number(countRow?.total || 0) > 0) return 0;

  const insert = db.prepare(`
    INSERT OR IGNORE INTO accounting_accounts (
      code, name_ar, name_en, account_type, normal_balance,
      parent_id, currency_code, allow_manual_posting, is_active, is_system
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const findByCode = db.prepare("SELECT id FROM accounting_accounts WHERE code = ?");

  let inserted = 0;
  for (const acc of DEFAULT_ACCOUNTS) {
    const parentId = acc.parent_code ? (findByCode.get(acc.parent_code)?.id || null) : null;
    const res = insert.run(
      acc.code,
      acc.name_ar,
      acc.name_en,
      acc.account_type,
      acc.normal_balance,
      parentId,
      normalizedCurrency,
      acc.allow_manual_posting,
      acc.is_system
    );
    inserted += Number(res.changes || 0);
  }
  return inserted;
}

function migrateAccountingCore(db, options = {}) {
  const { cleanSlate = false, currencyCode = "EGP" } = options;
  const run = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS accounting_accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL UNIQUE,
        name_ar TEXT NOT NULL,
        name_en TEXT NOT NULL,
        account_type TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
        normal_balance TEXT NOT NULL CHECK (normal_balance IN ('debit', 'credit')),
        parent_id INTEGER REFERENCES accounting_accounts(id),
        currency_code TEXT NOT NULL DEFAULT 'EGP',
        allow_manual_posting INTEGER NOT NULL DEFAULT 1 CHECK (allow_manual_posting IN (0, 1)),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_accounting_accounts_type
        ON accounting_accounts(account_type, is_active);

      CREATE TABLE IF NOT EXISTS journal_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_number TEXT NOT NULL UNIQUE,
        branch_id INTEGER NOT NULL,
        entry_date TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'reversed')),
        source_type TEXT NOT NULL DEFAULT 'manual',
        source_id INTEGER,
        currency_code TEXT NOT NULL DEFAULT 'EGP',
        exchange_rate REAL NOT NULL DEFAULT 1 CHECK (exchange_rate > 0),
        reversed_entry_id INTEGER REFERENCES journal_entries(id),
        reversal_reason TEXT,
        created_by INTEGER,
        created_by_name TEXT,
        posted_by INTEGER,
        posted_by_name TEXT,
        posted_at TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_journal_entries_branch_date
        ON journal_entries(branch_id, entry_date DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_journal_entries_status
        ON journal_entries(branch_id, status);

      CREATE TABLE IF NOT EXISTS journal_lines (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_id INTEGER NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
        account_id INTEGER NOT NULL REFERENCES accounting_accounts(id),
        branch_id INTEGER NOT NULL,
        debit_cents INTEGER NOT NULL DEFAULT 0 CHECK (debit_cents >= 0),
        credit_cents INTEGER NOT NULL DEFAULT 0 CHECK (credit_cents >= 0),
        currency_code TEXT NOT NULL DEFAULT 'EGP',
        exchange_rate REAL NOT NULL DEFAULT 1 CHECK (exchange_rate > 0),
        line_memo TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CHECK ((debit_cents > 0 AND credit_cents = 0) OR (credit_cents > 0 AND debit_cents = 0))
      );

      CREATE INDEX IF NOT EXISTS idx_journal_lines_entry
        ON journal_lines(entry_id);
      CREATE INDEX IF NOT EXISTS idx_journal_lines_account_branch
        ON journal_lines(account_id, branch_id);

      -- Protect posted and reversed entries from deletion or content tampering
      CREATE TRIGGER IF NOT EXISTS trg_journal_entries_no_delete_posted
        BEFORE DELETE ON journal_entries
        WHEN OLD.status IN ('posted', 'reversed')
        BEGIN
          SELECT RAISE(ABORT, 'Posted or reversed journal entries cannot be deleted');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_journal_entries_immutable_posted
        BEFORE UPDATE ON journal_entries
        WHEN OLD.status = 'reversed'
          OR (
            OLD.status = 'posted'
            AND (
              NEW.status <> 'reversed'
              OR NEW.entry_number <> OLD.entry_number
              OR NEW.branch_id <> OLD.branch_id
              OR NEW.entry_date <> OLD.entry_date
              OR NEW.description <> OLD.description
              OR NEW.currency_code <> OLD.currency_code
              OR NEW.exchange_rate <> OLD.exchange_rate
            )
          )
        BEGIN
          SELECT RAISE(ABORT, 'Posted journal entries are immutable except posting a reversal');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_journal_lines_no_insert_posted
        BEFORE INSERT ON journal_lines
        WHEN (SELECT status FROM journal_entries WHERE id = NEW.entry_id) IN ('posted', 'reversed')
        BEGIN
          SELECT RAISE(ABORT, 'Cannot insert lines into a posted or reversed journal entry');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_journal_lines_no_update_posted
        BEFORE UPDATE ON journal_lines
        WHEN (SELECT status FROM journal_entries WHERE id = OLD.entry_id) IN ('posted', 'reversed')
          OR (SELECT status FROM journal_entries WHERE id = NEW.entry_id) IN ('posted', 'reversed')
        BEGIN
          SELECT RAISE(ABORT, 'Cannot modify lines of a posted or reversed journal entry');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_journal_lines_no_delete_posted
        BEFORE DELETE ON journal_lines
        WHEN (SELECT status FROM journal_entries WHERE id = OLD.entry_id) IN ('posted', 'reversed')
        BEGIN
          SELECT RAISE(ABORT, 'Cannot delete lines from a posted or reversed journal entry');
        END;
    `);

    if (!cleanSlate) {
      seedDefaultAccounts(db, currencyCode);
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    db.prepare(`
      INSERT OR IGNORE INTO app_migrations (name)
      VALUES ('accounting_core_v1')
    `).run();
  });

  run();
}

module.exports = {
  migrateAccountingCore,
  seedDefaultAccounts,
  DEFAULT_ACCOUNTS
};
