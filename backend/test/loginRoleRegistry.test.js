const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const bcrypt = require("bcryptjs");

const directory = fs.mkdtempSync(
  path.join(os.tmpdir(), "magic-eye-login-role-registry-")
);
process.env.DB_FILE = path.join(directory, "login-roles.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "login-role-bootstrap-admin";
process.env.ADMIN_PASS = "LoginRoleBootstrapPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const app = express();
app.use(express.json());
app.use("/api/auth", require("../routes/authRoutes"));

const unknownPassword = "UnknownRolePassword123";
const supportedPassword = "SupportedRolePassword123";

let server;
let baseUrl;

test.before(async () => {
  const unknownHash = await bcrypt.hash(unknownPassword, 4);
  const supportedHash = await bcrypt.hash(supportedPassword, 4);

  db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, ?, 1, 1)",
    ["login_unknown_role", unknownHash, "legacy-unknown-role"]
  );
  db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, ?, 1, 1)",
    ["login_supported_role", supportedHash, "cashier"]
  );

  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api/auth";
});

async function login(username, password) {
  const response = await fetch(baseUrl + "/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password })
  });
  return { response, body: await response.json() };
}

test("login rejects an unsupported stored role and issues no token", async () => {
  const result = await login("login_unknown_role", unknownPassword);
  assert.equal(result.response.status, 403);
  assert.equal(result.body.success, false);
  assert.match(result.body.message, /unsupported account role/i);
  assert.equal(result.body.token, undefined);
});

test("login preserves the supported database role in the user and JWT", async () => {
  const result = await login("login_supported_role", supportedPassword);
  assert.equal(result.response.status, 200);
  assert.equal(result.body.success, true);
  assert.equal(result.body.user.role, "cashier");
  assert.equal(typeof result.body.token, "string");

  const cookie = result.response.headers.get("set-cookie") || "";
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);

  const user = db.get("SELECT id FROM users WHERE username=?", ["login_supported_role"]);
  const audit = db.get(
    "SELECT branch_id FROM logs WHERE user_id=? AND action='LOGIN' ORDER BY id DESC LIMIT 1",
    [user.id]
  );
  assert.equal(audit.branch_id, 1);
});

test("known-account login failures are recorded in the account's branch audit", async () => {
  const result = await login("login_supported_role", "IncorrectPassword123");
  assert.equal(result.response.status, 401);

  const user = db.get("SELECT id FROM users WHERE username=?", ["login_supported_role"]);
  const audit = db.get(
    "SELECT branch_id, details FROM logs WHERE user_id=? AND action='LOGIN_FAIL' ORDER BY id DESC LIMIT 1",
    [user.id]
  );
  assert.equal(audit.branch_id, 1);
  assert.equal(audit.details, "Wrong password");
});

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
