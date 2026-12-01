"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-activity-audit-"));
process.env.DB_FILE = path.join(directory, "activity.db");
process.env.APP_DATA_DIR = directory;
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "activity-audit-admin";
process.env.ADMIN_PASS = "ActivityAuditPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const admin = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);

db.run(
  "INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'AUDIT-2', 'Audit Branch 2', 1, 0)"
);

const ownerId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, 'unused', 'owner', 1, 1)",
  ["activity_audit_owner"]
).lastInsertRowid;
const managerId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, 'unused', 'manager', 1, 1)",
  ["activity_audit_manager"]
).lastInsertRowid;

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
const managerToken = createToken(managerId);

function insertActivity({ userId = admin.id, username = "activity-audit-admin", action, details, branchId, ip = "192.0.2.10" }) {
  db.run(
    "INSERT INTO logs (user_id, username, action, details, ip_address, branch_id) VALUES (?, ?, ?, ?, ?, ?)",
    [userId, username, action, details, ip, branchId]
  );
}

insertActivity({
  action: "NEW_SALE",
  details: "Keyboard x2",
  branchId: 1
});
insertActivity({
  action: "DELETE_PRODUCT",
  details: "Old keyboard",
  branchId: 1
});
insertActivity({
  action: "PAY_INSTALLMENT",
  details: "Contract #44",
  branchId: 1
});
insertActivity({
  action: "ADD_PURCHASE",
  details: "Mouse x10",
  branchId: 2,
  username: "branch-two-user"
});
insertActivity({
  action: "BACKUP",
  details: "Global backup",
  branchId: null
});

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

async function request(pathname, token, branchId) {
  const response = await fetch(baseUrl + pathname, {
    headers: {
      authorization: "Bearer " + token,
      ...(branchId === undefined ? {} : { "X-Branch-Id": String(branchId) })
    }
  });
  return { response, body: await response.json() };
}

test("activity history returns only records owned by the authenticated branch and omits IP addresses", async () => {
  const result = await request("/activity", adminToken);
  assert.equal(result.response.status, 200);
  assert.equal(result.body.success, true);
  assert.equal(result.body.pagination.total, 3);
  assert.deepEqual(
    result.body.data.map((item) => item.action),
    ["PAY_INSTALLMENT", "DELETE_PRODUCT", "NEW_SALE"]
  );
  assert.ok(result.body.data.every((item) => !Object.hasOwn(item, "ip_address")));
  assert.ok(result.body.filters.actions.includes("DELETE_PRODUCT"));
  assert.equal(result.body.filters.actions.includes("ADD_PURCHASE"), false);
  assert.equal(result.body.data.some((item) => item.details === "Global backup"), false);
});

test("owners can select another active branch without mixing its activity with their current branch", async () => {
  const result = await request("/activity", ownerToken, 2);
  assert.equal(result.response.status, 200);
  assert.equal(result.body.pagination.total, 1);
  assert.equal(result.body.data.length, 1);
  assert.equal(result.body.data[0].action, "ADD_PURCHASE");
  assert.equal(result.body.data[0].username, "branch-two-user");
});

test("local administrators cannot switch activity history to another branch", async () => {
  const result = await request("/activity", adminToken, 2);
  assert.equal(result.response.status, 403);
});

test("non-full-admin roles cannot access activity history", async () => {
  const result = await request("/activity", managerToken);
  assert.equal(result.response.status, 403);
});

test("activity history supports action and text filters with bounded pagination", async () => {
  const byAction = await request("/activity?action=DELETE_PRODUCT", adminToken);
  assert.equal(byAction.response.status, 200);
  assert.equal(byAction.body.pagination.total, 1);
  assert.equal(byAction.body.data[0].action, "DELETE_PRODUCT");

  const byText = await request("/activity?q=keyboard", adminToken);
  assert.equal(byText.response.status, 200);
  assert.equal(byText.body.pagination.total, 2);
  assert.deepEqual(
    byText.body.data.map((item) => item.action).sort(),
    ["DELETE_PRODUCT", "NEW_SALE"]
  );

  const secondPage = await request("/activity?limit=1&page=2", adminToken);
  assert.equal(secondPage.response.status, 200);
  assert.equal(secondPage.body.pagination.limit, 1);
  assert.equal(secondPage.body.pagination.page, 2);
  assert.equal(secondPage.body.pagination.total, 3);
  assert.equal(secondPage.body.data.length, 1);
  assert.equal(secondPage.body.data[0].action, "DELETE_PRODUCT");

  const oversized = await request("/activity?limit=1000", adminToken);
  assert.equal(oversized.body.pagination.limit, 50);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
