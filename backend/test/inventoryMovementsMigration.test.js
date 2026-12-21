"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { migrateInventoryMovements } = require("../migrations/inventoryMovements");

test("inventory movement migration is additive, idempotent, and does not backfill stock", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, quantity REAL);
      CREATE TABLE sales (id INTEGER PRIMARY KEY, quantity REAL);
      CREATE TABLE purchases (id INTEGER PRIMARY KEY, quantity REAL);
      INSERT INTO products VALUES (5, 'Legacy widget', 12);
      INSERT INTO sales VALUES (9, 2);
      INSERT INTO purchases VALUES (7, 4);
    `);

    assert.equal(migrateInventoryMovements(db).alreadyApplied, false);
    assert.equal(migrateInventoryMovements(db).alreadyApplied, true);
    assert.deepEqual(db.prepare("SELECT id, name, quantity FROM products").get(), {
      id: 5,
      name: "Legacy widget",
      quantity: 12
    });
    assert.equal(db.prepare("SELECT COUNT(*) AS total FROM inventory_movements").get().total, 0);
    assert.equal(
      db.prepare("SELECT COUNT(*) AS total FROM app_migrations WHERE name='inventory_movements_v1'").get().total,
      1
    );
  } finally {
    db.close();
  }
});

test("inventory movements reject update and delete operations", () => {
  const db = new Database(":memory:");
  try {
    migrateInventoryMovements(db);
    const id = db.prepare(`
      INSERT INTO inventory_movements
        (product_id, branch_id, product_name, movement_type, quantity_delta,
         quantity_before, quantity_after, source_type)
      VALUES (1, 1, 'Widget', 'opening_balance', 3, 0, 3, 'product')
    `).run().lastInsertRowid;
    assert.throws(
      () => db.prepare("UPDATE inventory_movements SET note='changed' WHERE id=?").run(id),
      /append-only/
    );
    assert.throws(() => db.prepare("DELETE FROM inventory_movements WHERE id=?").run(id), /append-only/);
  } finally {
    db.close();
  }
});

test("inventory movement migration rolls back when migration registration fails", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE app_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE TRIGGER fail_inventory_movement_migration
      BEFORE INSERT ON app_migrations WHEN NEW.name='inventory_movements_v1'
      BEGIN SELECT RAISE(ABORT, 'injected inventory migration failure'); END;
    `);
    assert.throws(() => migrateInventoryMovements(db), /injected inventory migration failure/);
    assert.equal(
      db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='inventory_movements'").get(),
      undefined
    );
    assert.equal(
      db.prepare("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='trg_inventory_movements_no_update'").get(),
      undefined
    );
  } finally {
    db.close();
  }
});
