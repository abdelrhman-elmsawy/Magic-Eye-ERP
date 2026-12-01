"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-system-branch-"));
process.env.DB_FILE = path.join(directory, "system.db");
// Deliberately keep APP_DATA_DIR separate from DB_FILE to verify that the
// backup inventory follows the actual SQLite database backup destination.
process.env.APP_DATA_DIR = path.join(directory, "application-data");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "system-branch-admin";
process.env.ADMIN_PASS = "SystemBranchPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const admin = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);
const ownerId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, 'unused', 'owner', 1, 1)",
  ["system_branch_owner"]
).lastInsertRowid;

db.run(
  "INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'SYSTEM-2', 'System Branch 2', 1, 0)"
);

db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 100, 50, 5, 1, 1)",
  ["Branch One Product"]
);
db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 200, 80, 7, 1, 2)",
  ["Branch Two Product A"]
);
db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 300, 120, 9, 1, 2)",
  ["Branch Two Product B"]
);

function createToken(id) {
  const row = db.get("SELECT token_version FROM users WHERE id=?", [id]);
  return jwt.sign(
    { id, token_version: Number(row.token_version || 0) },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

const adminToken = createToken(admin.id);
const ownerToken = createToken(ownerId);

const app = express();
app.use(express.json());
app.use("/api/system", require("../routes/systemRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api/system";
});

async function request(pathname, token, method = "GET", body, branchId) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      authorization: "Bearer " + token,
      ...(branchId === undefined ? {} : { "X-Branch-Id": String(branchId) }),
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { response, body: await response.json() };
}

test("database statistics are restricted to the authenticated or owner-selected branch", async () => {
  const local = await request("/db-stats", adminToken);
  assert.equal(local.response.status, 200);
  assert.equal(Number(local.body.data.products), 1);

  const ownerOtherBranch = await request("/db-stats", ownerToken, "GET", undefined, 2);
  assert.equal(ownerOtherBranch.response.status, 200);
  assert.equal(Number(ownerOtherBranch.body.data.products), 2);

  const deniedSwitch = await request("/db-stats", adminToken, "GET", undefined, 2);
  assert.equal(deniedSwitch.response.status, 403);
});

test("full database backups, backup inventory, and global system settings are owner-only", async () => {
  for (const pathname of ["/backup", "/backups", "/settings", "/system-info"]) {
    const result = await request(pathname, adminToken);
    assert.equal(result.response.status, 403, pathname);
  }

  const created = await request("/backup", ownerToken);
  assert.equal(created.response.status, 200, JSON.stringify(created.body));

  const listed = await request("/backups", ownerToken);
  assert.equal(listed.response.status, 200);
  assert.ok(listed.body.data.length >= 1);
  assert.ok(
    listed.body.data.some((backup) => backup.name.endsWith(".db")),
    "the backup created beside DB_FILE must be visible even when APP_DATA_DIR differs"
  );
  assert.equal(
    fs.existsSync(path.join(directory, "backups", listed.body.data[0].name)),
    true
  );
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
