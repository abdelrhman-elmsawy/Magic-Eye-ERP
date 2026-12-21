"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { migrateBranchFoundation } = require("../migrations/branchFoundation");
const { migrateBusinessActivities } = require("../migrations/businessActivities");

function createDatabase() {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  db.exec([
    "CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, branch_id INTEGER DEFAULT 1)",
    "CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT)",
    "CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT)",
    "CREATE TABLE suppliers (id INTEGER PRIMARY KEY, name TEXT)",
    "CREATE TABLE sales (id INTEGER PRIMARY KEY, product_id INTEGER, customer_id INTEGER)",
    "CREATE TABLE purchases (id INTEGER PRIMARY KEY, product_id INTEGER, supplier_id INTEGER)",
    "CREATE TABLE installments (id INTEGER PRIMARY KEY, customer_id INTEGER)",
    "CREATE TABLE logs (id INTEGER PRIMARY KEY, details TEXT)",
    "INSERT INTO products (id, name) VALUES (11, 'Legacy product')"
  ].join(";\n") + ";");
  migrateBranchFoundation(db);
  return db;
}

test("business activity migration is additive and leaves existing branches unclassified", () => {
  const db = createDatabase();
  try {
    const first = migrateBusinessActivities(db);
    const second = migrateBusinessActivities(db);
    assert.equal(first.alreadyApplied, false);
    assert.equal(second.alreadyApplied, true);
    assert.equal(db.prepare("SELECT activity_id FROM branches WHERE id=1").get().activity_id, null);
    assert.equal(db.prepare("SELECT branch_id FROM products WHERE id=11").get().branch_id, null);
    assert.equal(
      db.prepare("SELECT COUNT(*) AS total FROM app_migrations WHERE name='business_activities_v1'").get().total,
      1
    );
  } finally {
    db.close();
  }
});

test("branch assignments require active activities and linked activities cannot be deactivated", () => {
  const db = createDatabase();
  try {
    migrateBusinessActivities(db);
    const inactiveActivityId = db.prepare(
      "INSERT INTO business_activities (code, name, is_active) VALUES ('CLOSED', 'Closed activity', 0)"
    ).run().lastInsertRowid;
    const activityId = db.prepare(
      "INSERT INTO business_activities (code, name) VALUES ('RETAIL', 'Retail')"
    ).run().lastInsertRowid;

    assert.throws(
      () => db.prepare("UPDATE branches SET activity_id=? WHERE id=1").run(inactiveActivityId),
      /Unknown or inactive business activity|FOREIGN KEY constraint failed/
    );
    db.prepare("UPDATE branches SET activity_id=? WHERE id=1").run(activityId);
    assert.throws(
      () => db.prepare("UPDATE business_activities SET is_active=0 WHERE id=?").run(activityId),
      /Business activity is assigned to a branch/
    );
    assert.throws(
      () => db.prepare("DELETE FROM business_activities WHERE id=?").run(activityId),
      /FOREIGN KEY constraint failed/
    );
  } finally {
    db.close();
  }
});

test("business activity migration rolls back schema changes when migration recording fails", () => {
  const db = createDatabase();
  try {
    db.exec(
      "CREATE TRIGGER fail_business_activity_migration " +
      "BEFORE INSERT ON app_migrations " +
      "WHEN NEW.name='business_activities_v1' " +
      "BEGIN SELECT RAISE(ABORT, 'injected migration failure'); END"
    );

    assert.throws(() => migrateBusinessActivities(db), /injected migration failure/);
    assert.equal(
      db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='business_activities'").get(),
      undefined
    );
    assert.equal(
      db.prepare("PRAGMA table_info(branches)").all().some((column) => column.name === "activity_id"),
      false
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) AS total FROM app_migrations WHERE name='business_activities_v1'").get().total,
      0
    );
  } finally {
    db.close();
  }
});
