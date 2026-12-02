const test = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { applyInstallmentPayment } = require("../utils/installmentPayment");

test("installment payments update the balance atomically", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE installment_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER,
        amount REAL NOT NULL,
        paid_before REAL NOT NULL,
        paid_after REAL NOT NULL,
        remaining_after REAL NOT NULL,
        entry_type TEXT NOT NULL,
        created_by INTEGER,
        created_by_username TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    db.exec(`
      CREATE TABLE installments (
        id INTEGER PRIMARY KEY,
        total REAL NOT NULL,
        paid REAL NOT NULL,
        remaining REAL NOT NULL,
        months INTEGER NOT NULL,
        branch_id INTEGER
      );
      INSERT INTO installments VALUES (1, 100, 0, 100, 4, 1);
    `);

    assert.deepEqual(applyInstallmentPayment(db, 1, 40, 1, {
      id: 7,
      username: "test-cashier"
    }), {
      amount: 40,
      paid: 40,
      remaining: 60
    });
    assert.deepEqual(
      db.prepare("SELECT amount, paid_before, paid_after, remaining_after, entry_type, branch_id, created_by, created_by_username FROM installment_payments WHERE id=1").get(),
      {
        amount: 40,
        paid_before: 0,
        paid_after: 40,
        remaining_after: 60,
        entry_type: "payment",
        branch_id: 1,
        created_by: 7,
        created_by_username: "test-cashier"
      }
    );

    assert.throws(
      () => applyInstallmentPayment(db, 1, 70),
      (error) => error.status === 400
    );
    assert.deepEqual(db.prepare("SELECT paid, remaining FROM installments WHERE id=1").get(), {
      paid: 40,
      remaining: 60
    });

    assert.deepEqual(applyInstallmentPayment(db, 1, undefined), {
      amount: 15,
      paid: 55,
      remaining: 45
    });
  } finally {
    db.close();
  }
});

test("two payments cannot spend the same remaining balance twice", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE installment_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER,
        amount REAL NOT NULL,
        paid_before REAL NOT NULL,
        paid_after REAL NOT NULL,
        remaining_after REAL NOT NULL,
        entry_type TEXT NOT NULL,
        created_by INTEGER,
        created_by_username TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    db.exec(`
      CREATE TABLE installments (
        id INTEGER PRIMARY KEY,
        total REAL NOT NULL,
        paid REAL NOT NULL,
        remaining REAL NOT NULL,
        months INTEGER NOT NULL
      );
      INSERT INTO installments VALUES (1, 100, 0, 100, 2);
    `);

    applyInstallmentPayment(db, 1, 60);
    assert.throws(
      () => applyInstallmentPayment(db, 1, 60),
      (error) => error.status === 400 || error.status === 409
    );
    assert.deepEqual(db.prepare("SELECT paid, remaining FROM installments WHERE id=1").get(), {
      paid: 60,
      remaining: 40
    });
  } finally {
    db.close();
  }
});

test("rejects invalid amounts and missing installment IDs", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE installment_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER,
        amount REAL NOT NULL,
        paid_before REAL NOT NULL,
        paid_after REAL NOT NULL,
        remaining_after REAL NOT NULL,
        entry_type TEXT NOT NULL,
        created_by INTEGER,
        created_by_username TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    db.exec(`
      CREATE TABLE installments (
        id INTEGER PRIMARY KEY,
        total REAL NOT NULL,
        paid REAL NOT NULL,
        remaining REAL NOT NULL,
        months INTEGER NOT NULL
      );
      INSERT INTO installments VALUES (1, 100, 0, 100, 2);
    `);
    for (const amount of [0, -1, NaN, Infinity, "not-a-number"]) {
      assert.throws(
        () => applyInstallmentPayment(db, 1, amount),
        (error) => error.status === 400
      );
    }
    assert.throws(
      () => applyInstallmentPayment(db, 999, 10),
      (error) => error.status === 404
    );
  } finally {
    db.close();
  }
});


test("decimal payments are stored and returned at exact cent precision", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE installment_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER,
        amount REAL NOT NULL,
        paid_before REAL NOT NULL,
        paid_after REAL NOT NULL,
        remaining_after REAL NOT NULL,
        entry_type TEXT NOT NULL,
        created_by INTEGER,
        created_by_username TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    db.exec("CREATE TABLE installments (id INTEGER PRIMARY KEY, total REAL NOT NULL, paid REAL NOT NULL, remaining REAL NOT NULL, months INTEGER NOT NULL); INSERT INTO installments VALUES (1, 0.30, 0.00, 0.30, 2);");
    assert.deepEqual(applyInstallmentPayment(db, 1, 0.1), { amount: 0.1, paid: 0.1, remaining: 0.2 });
    assert.deepEqual(applyInstallmentPayment(db, 1, 0.2), { amount: 0.2, paid: 0.3, remaining: 0 });
    assert.deepEqual(db.prepare("SELECT paid, remaining FROM installments WHERE id=1").get(), { paid: 0.3, remaining: 0 });
  } finally { db.close(); }
});

test("default split payments round the current remaining balance to cents", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE installment_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER,
        amount REAL NOT NULL,
        paid_before REAL NOT NULL,
        paid_after REAL NOT NULL,
        remaining_after REAL NOT NULL,
        entry_type TEXT NOT NULL,
        created_by INTEGER,
        created_by_username TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    db.exec("CREATE TABLE installments (id INTEGER PRIMARY KEY, total REAL NOT NULL, paid REAL NOT NULL, remaining REAL NOT NULL, months INTEGER NOT NULL); INSERT INTO installments VALUES (1, 0.10, 0.00, 0.10, 3);");
    assert.equal(applyInstallmentPayment(db, 1, undefined).amount, 0.03);
    assert.equal(applyInstallmentPayment(db, 1, undefined).amount, 0.02);
    assert.equal(applyInstallmentPayment(db, 1, undefined).amount, 0.02);
    assert.deepEqual(db.prepare("SELECT paid, remaining FROM installments WHERE id=1").get(), { paid: 0.07, remaining: 0.03 });
  } finally { db.close(); }
});


test("cent-based balance guard accepts legacy floating-point residue", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE installment_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER,
        amount REAL NOT NULL,
        paid_before REAL NOT NULL,
        paid_after REAL NOT NULL,
        remaining_after REAL NOT NULL,
        entry_type TEXT NOT NULL,
        created_by INTEGER,
        created_by_username TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    db.exec("CREATE TABLE installments (id INTEGER PRIMARY KEY, total REAL NOT NULL, paid REAL NOT NULL, remaining REAL NOT NULL, months INTEGER NOT NULL); INSERT INTO installments VALUES (1, 0.3, 0.1, 0.19999999999999998, 1);");
    assert.deepEqual(applyInstallmentPayment(db, 1, 0.2), { amount: 0.2, paid: 0.3, remaining: 0 });
  } finally { db.close(); }
});

test("rolls back the balance update when the audit insert fails", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE installments (
        id INTEGER PRIMARY KEY,
        total REAL NOT NULL,
        paid REAL NOT NULL,
        remaining REAL NOT NULL,
        months INTEGER NOT NULL,
        branch_id INTEGER
      );
      INSERT INTO installments VALUES (1, 100, 0, 100, 4, 1);
      CREATE TABLE installment_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER,
        amount REAL NOT NULL,
        paid_before REAL NOT NULL,
        paid_after REAL NOT NULL,
        remaining_after REAL NOT NULL,
        entry_type TEXT NOT NULL,
        created_by INTEGER,
        created_by_username TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TRIGGER reject_installment_payment_audit
      BEFORE INSERT ON installment_payments
      BEGIN
        SELECT RAISE(ABORT, 'forced payment audit failure');
      END;
    `);

    assert.throws(
      () => applyInstallmentPayment(db, 1, 25, 1, { id: 3, username: "admin" }),
      /forced payment audit failure/
    );
    assert.deepEqual(
      db.prepare("SELECT paid, remaining FROM installments WHERE id=1").get(),
      { paid: 0, remaining: 100 }
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) AS count FROM installment_payments").get().count,
      0
    );
  } finally {
    db.close();
  }
});

test("ledger entries cannot be edited or deleted", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE installment_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER,
        amount REAL NOT NULL,
        paid_before REAL NOT NULL,
        paid_after REAL NOT NULL,
        remaining_after REAL NOT NULL,
        entry_type TEXT NOT NULL,
        created_by INTEGER,
        created_by_username TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TRIGGER prevent_installment_payment_update
      BEFORE UPDATE ON installment_payments
      BEGIN
        SELECT RAISE(ABORT, 'Installment payment ledger entries are immutable');
      END;
      CREATE TRIGGER prevent_installment_payment_delete
      BEFORE DELETE ON installment_payments
      BEGIN
        SELECT RAISE(ABORT, 'Installment payment ledger entries are immutable');
      END;
      INSERT INTO installment_payments
        (installment_id, branch_id, amount, paid_before, paid_after, remaining_after, entry_type)
      VALUES (1, 1, 10, 0, 10, 90, 'payment');
    `);

    assert.throws(
      () => db.prepare("UPDATE installment_payments SET amount=20 WHERE id=1").run(),
      /immutable/
    );
    assert.throws(
      () => db.prepare("DELETE FROM installment_payments WHERE id=1").run(),
      /immutable/
    );
    assert.equal(db.prepare("SELECT amount FROM installment_payments WHERE id=1").get().amount, 10);
  } finally {
    db.close();
  }
});

test("refuses to modify a contract whose total does not equal paid plus remaining", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE installment_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        installment_id INTEGER NOT NULL,
        branch_id INTEGER,
        amount REAL NOT NULL,
        paid_before REAL NOT NULL,
        paid_after REAL NOT NULL,
        remaining_after REAL NOT NULL,
        entry_type TEXT NOT NULL,
        created_by INTEGER,
        created_by_username TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    db.exec("CREATE TABLE installments (id INTEGER PRIMARY KEY, total REAL NOT NULL, paid REAL NOT NULL, remaining REAL NOT NULL, months INTEGER NOT NULL); INSERT INTO installments VALUES (1, 100, 20, 70, 4);");
    assert.throws(
      () => applyInstallmentPayment(db, 1, 5),
      (error) => error.status === 409 && /inconsistent/i.test(error.message)
    );
    assert.deepEqual(
      db.prepare("SELECT total, paid, remaining FROM installments WHERE id=1").get(),
      { total: 100, paid: 20, remaining: 70 }
    );
  } finally {
    db.close();
  }
});
