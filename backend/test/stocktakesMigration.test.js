"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { migrateStocktakes } = require("../migrations/stocktakes");

test("stocktake migration is additive and idempotent", () => {
  const db = new Database(":memory:");
  try {
    db.exec("CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, quantity REAL); INSERT INTO products VALUES (7, 'Existing', 6)");
    assert.equal(migrateStocktakes(db).alreadyApplied, false);
    assert.equal(migrateStocktakes(db).alreadyApplied, true);
    assert.deepEqual(db.prepare("SELECT id, name, quantity FROM products").get(), {
      id: 7,
      name: "Existing",
      quantity: 6
    });
    assert.equal(db.prepare("SELECT COUNT(*) AS total FROM stocktakes").get().total, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS total FROM stocktake_counts").get().total, 0);
  } finally {
    db.close();
  }
});

test("stocktake sessions and count events reject updates and deletion", () => {
  const db = new Database(":memory:");
  try {
    db.pragma("foreign_keys=ON");
    migrateStocktakes(db);
    const sessionId = db.prepare("INSERT INTO stocktakes (branch_id) VALUES (1)").run().lastInsertRowid;
    const countId = db.prepare(`
      INSERT INTO stocktake_counts
        (stocktake_id, branch_id, product_id, product_name, counted_quantity, book_quantity_at_count)
      VALUES (?, 1, 2, 'Widget', 3, 4)
    `).run(sessionId).lastInsertRowid;
    assert.throws(() => db.prepare("UPDATE stocktakes SET note='changed' WHERE id=?").run(sessionId), /append-only/);
    assert.throws(() => db.prepare("DELETE FROM stocktakes WHERE id=?").run(sessionId), /append-only/);
    assert.throws(() => db.prepare("UPDATE stocktake_counts SET counted_quantity=4 WHERE id=?").run(countId), /append-only/);
    assert.throws(() => db.prepare("DELETE FROM stocktake_counts WHERE id=?").run(countId), /append-only/);
  } finally {
    db.close();
  }
});

test("stocktake migration rolls back if migration registration fails", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE app_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE TRIGGER fail_stocktake_migration BEFORE INSERT ON app_migrations
      WHEN NEW.name='stocktakes_v1'
      BEGIN SELECT RAISE(ABORT, 'injected stocktake migration failure'); END;
    `);
    assert.throws(() => migrateStocktakes(db), /injected stocktake migration failure/);
    assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='stocktakes'").get(), undefined);
    assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='stocktake_counts'").get(), undefined);
  } finally {
    db.close();
  }
});
