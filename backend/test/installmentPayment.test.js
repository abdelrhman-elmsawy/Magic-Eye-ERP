const test = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { applyInstallmentPayment } = require("../utils/installmentPayment");

test("installment payments update the balance atomically", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE installments (
        id INTEGER PRIMARY KEY,
        total REAL NOT NULL,
        paid REAL NOT NULL,
        remaining REAL NOT NULL,
        months INTEGER NOT NULL
      );
      INSERT INTO installments VALUES (1, 100, 0, 100, 4);
    `);

    assert.deepEqual(applyInstallmentPayment(db, 1, 40), {
      amount: 40,
      paid: 40,
      remaining: 60
    });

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
    db.exec("CREATE TABLE installments (id INTEGER PRIMARY KEY, total REAL NOT NULL, paid REAL NOT NULL, remaining REAL NOT NULL, months INTEGER NOT NULL); INSERT INTO installments VALUES (1, 0.30, 0.00, 0.30, 2);");
    assert.deepEqual(applyInstallmentPayment(db, 1, 0.1), { amount: 0.1, paid: 0.1, remaining: 0.2 });
    assert.deepEqual(applyInstallmentPayment(db, 1, 0.2), { amount: 0.2, paid: 0.3, remaining: 0 });
    assert.deepEqual(db.prepare("SELECT paid, remaining FROM installments WHERE id=1").get(), { paid: 0.3, remaining: 0 });
  } finally { db.close(); }
});

test("default split payments round to cents without floating-point residue", () => {
  const db = new Database(":memory:");
  try {
    db.exec("CREATE TABLE installments (id INTEGER PRIMARY KEY, total REAL NOT NULL, paid REAL NOT NULL, remaining REAL NOT NULL, months INTEGER NOT NULL); INSERT INTO installments VALUES (1, 0.10, 0.00, 0.10, 3);");
    assert.equal(applyInstallmentPayment(db, 1, undefined).amount, 0.03);
    assert.equal(applyInstallmentPayment(db, 1, undefined).amount, 0.03);
    assert.equal(applyInstallmentPayment(db, 1, undefined).amount, 0.03);
    assert.deepEqual(db.prepare("SELECT paid, remaining FROM installments WHERE id=1").get(), { paid: 0.09, remaining: 0.01 });
  } finally { db.close(); }
});


test("cent-based balance guard accepts legacy floating-point residue", () => {
  const db = new Database(":memory:");
  try {
    db.exec("CREATE TABLE installments (id INTEGER PRIMARY KEY, total REAL NOT NULL, paid REAL NOT NULL, remaining REAL NOT NULL, months INTEGER NOT NULL); INSERT INTO installments VALUES (1, 0.3, 0.1, 0.19999999999999998, 1);");
    assert.deepEqual(applyInstallmentPayment(db, 1, 0.2), { amount: 0.2, paid: 0.3, remaining: 0 });
  } finally { db.close(); }
});
