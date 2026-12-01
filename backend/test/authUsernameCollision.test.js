"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const express = require("express");
const { migrateUsernames } = require("../migrations/usernames");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-auth-username-"));
process.env.DB_FILE = path.join(directory, "auth-username.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "auth-username-admin";
process.env.ADMIN_PASS = "AuthUsernamePassword123";
process.env.NODE_ENV = "test";

const db = require("../db");

// Simulate a database that already contained case variants before the migration.
db.raw.exec(`
  DROP TRIGGER IF EXISTS trg_users_username_ci_insert;
  DROP TRIGGER IF EXISTS trg_users_username_ci_update;
`);

const firstPassword = "FirstLegacyPassword123";
const secondPassword = "SecondLegacyPassword123";
const firstId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, 'staff', 1, 1)",
  ["LegacyCollision", bcrypt.hashSync(firstPassword, 10)]
).lastInsertRowid;
const secondId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, 'staff', 1, 1)",
  ["legacycollision", bcrypt.hashSync(secondPassword, 10)]
).lastInsertRowid;

// Re-apply guards without changing either legacy account.
migrateUsernames(db.raw);

const app = express();
app.use(express.json());
app.use("/api/auth", require("../routes/authRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api/auth/login";
});

async function login(username, password) {
  const response = await fetch(baseUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password })
  });
  return { response, body: await response.json() };
}

test("exact-case login resolves the matching legacy account without changing it", async () => {
  const first = await login("LegacyCollision", firstPassword);
  assert.equal(first.response.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.user.id, firstId);

  const second = await login("legacycollision", secondPassword);
  assert.equal(second.response.status, 200, JSON.stringify(second.body));
  assert.equal(second.body.user.id, secondId);

  assert.deepEqual(
    db.query("SELECT id, username FROM users WHERE id IN (?, ?) ORDER BY id", [firstId, secondId]),
    [
      { id: firstId, username: "LegacyCollision" },
      { id: secondId, username: "legacycollision" }
    ]
  );
});

test("non-exact login does not select an arbitrary account from a legacy collision", async () => {
  const result = await login("LEGACYCOLLISION", firstPassword);
  assert.equal(result.response.status, 401);
  assert.equal(result.body.success, false);
  assert.match(result.body.message, /invalid credentials/i);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
