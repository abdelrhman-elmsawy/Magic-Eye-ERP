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
