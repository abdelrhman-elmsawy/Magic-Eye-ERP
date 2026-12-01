"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { migrateUsernames } = require("../migrations/usernames");

function createLegacyDatabase() {
  const db = new Database(":memory:");
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      username TEXT,
      password TEXT,
      role TEXT
    );
    INSERT INTO users (id, username, password, role)
    VALUES
      (7, 'LegacyAdmin', 'hash-one', 'admin'),
      (8, 'legacyadmin', 'hash-two', 'staff');
  `);
  return db;
}

test("username migration preserves legacy case conflicts and blocks new insert conflicts", () => {
  const db = createLegacyDatabase();

  try {
    const result = migrateUsernames(db);
    assert.deepEqual(result, {
      alreadyApplied: false,
      legacyConflictGroups: 1
    });

    assert.deepEqual(
      db.prepare("SELECT id, username FROM users ORDER BY id").all(),
      [
        { id: 7, username: "LegacyAdmin" },
        { id: 8, username: "legacyadmin" }
      ]
    );

    assert.throws(
      () => db.prepare(
        "INSERT INTO users (id, username, password, role) VALUES (9, 'LEGACYADMIN', 'hash-three', 'staff')"
      ).run(),
      /Username already exists \(case-insensitive\)/
    );

    assert.throws(
      () => db.prepare("UPDATE users SET username='LEGACYADMIN' WHERE id=7").run(),
      /Username already exists \(case-insensitive\)/
    );

    db.prepare(
      "INSERT INTO users (id, username, password, role) VALUES (10, 'unique-user', 'hash-four', 'staff')"
    ).run();
    assert.equal(db.prepare("SELECT username FROM users WHERE id=10").get().username, "unique-user");
  } finally {
    db.close();
  }
});

test("username migration is idempotent and keeps guarding writes", () => {
  const db = createLegacyDatabase();

  try {
    migrateUsernames(db);
    const second = migrateUsernames(db);
    assert.deepEqual(second, {
      alreadyApplied: true,
      legacyConflictGroups: 1
    });
    assert.equal(
      db.prepare("SELECT COUNT(*) AS total FROM app_migrations WHERE name='username_case_insensitive_v1'").get().total,
      1
    );
    assert.ok(
      db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_users_username_lower'").get()
    );
    assert.throws(
      () => db.prepare(
        "INSERT INTO users (id, username, password, role) VALUES (11, 'LegacyAdmin', 'hash-five', 'staff')"
      ).run(),
      /Username already exists \(case-insensitive\)/
    );
  } finally {
    db.close();
  }
});
