"use strict";
function migrateInstallmentCollections(db) {
  const run = db.transaction(() => {
    const columns = db.prepare("PRAGMA table_info(installments)").all();
    if (!columns.some((column) => column.name === "first_due_date")) {
      db.exec("ALTER TABLE installments ADD COLUMN first_due_date TEXT");
    }
    db.exec(`
      CREATE TABLE IF NOT EXISTS installment_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER NOT NULL,
        amount REAL NOT NULL CHECK (amount > 0),
        payment_date TEXT,
        payment_type TEXT NOT NULL DEFAULT 'payment'
          CHECK (payment_type IN ('payment', 'initial_payment', 'legacy_opening_balance')),
        note TEXT,
        created_by INTEGER,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_installment_payments_branch_date ON installment_payments(branch_id, payment_date);
      CREATE INDEX IF NOT EXISTS idx_installment_payments_contract ON installment_payments(installment_id, id);
      CREATE TABLE IF NOT EXISTS installment_schedule (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER NOT NULL,
        sequence_no INTEGER NOT NULL,
        due_date TEXT NOT NULL,
        amount REAL NOT NULL CHECK (amount > 0),
        paid_amount REAL NOT NULL DEFAULT 0 CHECK (paid_amount >= 0 AND paid_amount <= amount),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(installment_id, sequence_no)
      );
      CREATE INDEX IF NOT EXISTS idx_installment_schedule_branch_due ON installment_schedule(branch_id, due_date);
      CREATE INDEX IF NOT EXISTS idx_installment_schedule_contract ON installment_schedule(installment_id, sequence_no);
      CREATE TABLE IF NOT EXISTS installment_payment_allocations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        payment_id INTEGER NOT NULL,
        schedule_id INTEGER NOT NULL,
        amount REAL NOT NULL CHECK (amount > 0),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(payment_id, schedule_id)
      );
      CREATE INDEX IF NOT EXISTS idx_installment_allocations_schedule ON installment_payment_allocations(schedule_id);
      INSERT INTO installment_payments
        (installment_id, branch_id, amount, payment_date, payment_type, note)
      SELECT i.id, i.branch_id, ROUND(i.paid, 2), NULL,
        'legacy_opening_balance',
        'Imported balance only; original payment date and individual receipts are unavailable'
      FROM installments i
      WHERE i.branch_id IS NOT NULL
        AND ROUND(COALESCE(i.paid, 0), 2) > 0
        AND NOT EXISTS (
          SELECT 1 FROM installment_payments p
          WHERE p.installment_id=i.id AND p.payment_type='legacy_opening_balance'
        );
    `);
  });
  return run.immediate();
}
module.exports = { migrateInstallmentCollections };
