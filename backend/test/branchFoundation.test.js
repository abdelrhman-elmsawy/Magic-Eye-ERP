"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { migrateBranchFoundation } = require("../migrations/branchFoundation");

function createLegacyDatabase() {
  const db = new Database(":memory:");
  db.exec([
    "CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, branch_id INTEGER DEFAULT 1)",
    "CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT)",
    "CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT)",
    "CREATE TABLE suppliers (id INTEGER PRIMARY KEY, name TEXT)",
    "CREATE TABLE sales (id INTEGER PRIMARY KEY, product_id INTEGER, customer_id INTEGER)",
    "CREATE TABLE purchases (id INTEGER PRIMARY KEY, product_id INTEGER, supplier_id INTEGER)",
    "CREATE TABLE installments (id INTEGER PRIMARY KEY, customer_id INTEGER)",
    "CREATE TABLE logs (id INTEGER PRIMARY KEY, details TEXT)",
    "INSERT INTO users (id, username, branch_id) VALUES (7, 'legacy-admin', 2)",
    "INSERT INTO products (id, name) VALUES (11, 'Legacy Product')",
    "INSERT INTO customers (id, name) VALUES (12, 'Legacy Customer')",
    "INSERT INTO suppliers (id, name) VALUES (13, 'Legacy Supplier')",
    "INSERT INTO sales (id, product_id, customer_id) VALUES (14, 11, 12)",
    "INSERT INTO purchases (id, product_id, supplier_id) VALUES (15, 11, 13)",
    "INSERT INTO installments (id, customer_id) VALUES (16, 12)",
    "INSERT INTO logs (id, details) VALUES (17, 'Legacy activity')"
  ].join(";\n") + ";");
  return db;
}

test("branch foundation preserves legacy rows without guessing their ownership", () => {
  const db = createLegacyDatabase();

  try {
    const result = migrateBranchFoundation(db);
    assert.deepEqual(result.addedColumns, [
      "products",
      "sales",
      "purchases",
      "customers",
      "suppliers",
      "installments",
      "logs"
    ]);

    assert.deepEqual(
      db.prepare("SELECT id, code, name, is_active, is_default FROM branches ORDER BY id").all(),
      [
        { id: 1, code: "MAIN", name: "Main Branch", is_active: 1, is_default: 1 },
        { id: 2, code: "LEGACY-2", name: "Unverified branch #2", is_active: 0, is_default: 0 }
      ]
    );

    for (const table of [
      "products", "customers", "suppliers", "sales",
      "purchases", "installments", "logs"
    ]) {
      assert.equal(
        db.prepare("SELECT branch_id FROM " + table + " LIMIT 1").get().branch_id,
        null,
        table + " legacy ownership must remain unassigned"
      );
    }

    assert.equal(db.prepare("SELECT name FROM products WHERE id=11").get().name, "Legacy Product");
    assert.equal(db.prepare("SELECT details FROM logs WHERE id=17").get().details, "Legacy activity");
    assert.equal(
      db.prepare("SELECT branch_id FROM users WHERE id=7").get().branch_id,
      2,
      "existing user branch assignments must remain unchanged"
    );
  } finally {
    db.close();
  }
});

test("branch registry migration is idempotent", () => {
  const db = createLegacyDatabase();

  try {
    migrateBranchFoundation(db);
    const second = migrateBranchFoundation(db);
    assert.equal(second.alreadyApplied, true);
    assert.equal(db.prepare("SELECT COUNT(*) AS total FROM branches").get().total, 2);
    assert.equal(
      db.prepare("SELECT COUNT(*) AS total FROM app_migrations WHERE name='branch_foundation_v1'").get().total,
      1
    );
  } finally {
    db.close();
  }
});

test("branch guards reject unknown or inactive branch IDs", () => {
  const db = createLegacyDatabase();

  try {
    migrateBranchFoundation(db);
    assert.throws(
      () => db.prepare("INSERT INTO products (id, name, branch_id) VALUES (30, 'Invalid branch', 999)").run(),
      /Unknown or inactive branch_id/
    );
    assert.throws(
      () => db.prepare("UPDATE users SET branch_id=999 WHERE id=7").run(),
      /Unknown or inactive branch_id/
    );
    // Existing users may continue to be edited without changing an inactive legacy assignment.
    db.prepare("UPDATE users SET branch_id=2 WHERE id=7").run();
    db.prepare("INSERT INTO products (id, name, branch_id) VALUES (31, 'Main branch product', 1)").run();
    assert.equal(
      db.prepare("SELECT branch_id FROM products WHERE id=31").get().branch_id,
      1
    );
  } finally {
    db.close();
  }
});

test("transaction records cannot link resources owned by different branches", () => {
  const db = createLegacyDatabase();

  try {
    migrateBranchFoundation(db);
    db.prepare("UPDATE branches SET is_active=1 WHERE id=2").run();
    db.prepare("UPDATE products SET branch_id=1 WHERE id=11").run();
    assert.throws(
      () => db.prepare(
        "INSERT INTO sales (id, product_id, customer_id, branch_id) VALUES (40, 11, NULL, 2)"
      ).run(),
      /Cross-branch relationship is not allowed/
    );
    db.prepare("INSERT INTO sales (id, product_id, customer_id, branch_id) VALUES (41, 11, NULL, 1)").run();
    assert.equal(
      db.prepare("SELECT branch_id FROM sales WHERE id=41").get().branch_id,
      1
    );
  } finally {
    db.close();
  }
});
