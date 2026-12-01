"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-collections-summary-"));
process.env.DB_FILE = path.join(directory, "collections-summary.db");
process.env.JWT_SECRET = "collections-summary-test-secret-with-32-characters";
process.env.ADMIN_USER = "collections-summary-bootstrap";
process.env.ADMIN_PASS = "CollectionsSummaryPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
db.run("INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'COLLECTIONS-2', 'Collections Branch 2', 1, 0)");

function addUser(username, role, branchId = 1) {
  return db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, 'unused', ?, ?, 1)",
    [username, role, branchId]
  ).lastInsertRowid;
}

function tokenFor(id) {
  const user = db.get("SELECT token_version FROM users WHERE id=?", [id]);
  return jwt.sign(
    { id, token_version: Number(user.token_version || 0) },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

const ids = {
  admin: addUser("collections-admin", "admin", 1),
  owner: addUser("collections-owner", "owner", 1),
  staff: addUser("collections-staff", "staff", 1),
  cashier: addUser("collections-cashier", "cashier", 1)
};
const tokens = Object.fromEntries(Object.entries(ids).map(([role, id]) => [role, tokenFor(id)]));

function addContract({ customer, total, paid, remaining, branchId = 1 }) {
  return db.run(
    `INSERT INTO installments
      (customer_name, phone, product_name, total, paid, remaining, months, branch_id)
     VALUES (?, '01000000000', 'Collection Product', ?, ?, ?, 5, ?)`,
    [customer, total, paid, remaining, branchId]
  ).lastInsertRowid;
}

const validActiveId = addContract({ customer: "Valid active", total: 1000, paid: 250, remaining: 750 });
addContract({ customer: "Valid settled", total: 500, paid: 500, remaining: 0 });
const inconsistentId = addContract({ customer: "Inconsistent", total: 100, paid: 20, remaining: 70 });
addContract({ customer: "Missing balance", total: null, paid: 0, remaining: 0 });
addContract({ customer: "Other branch", total: 900, paid: 0, remaining: 900, branchId: 2 });

const app = express();
app.use("/api/reports", require("../routes/dashboardRoutes"));
let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/reports`;
});

async function get(pathname, role, branchId) {
  const response = await fetch(baseUrl + pathname, {
    headers: {
      authorization: "Bearer " + tokens[role],
      ...(branchId === undefined ? {} : { "X-Branch-Id": String(branchId) })
    }
  });
  return { response, body: await response.json() };
}

test("collections summary counts only cent-reconciled active and settled contracts", async () => {
  const before = db.query(
    "SELECT id, total, paid, remaining FROM installments WHERE branch_id=1 ORDER BY id"
  );
  const result = await get("/collections", "admin");
  assert.equal(result.response.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.data.available, true);
  assert.deepEqual(result.body.data.contracts, {
    total: 4,
    active: 1,
    settled: 1,
    inconsistent: 2
  });
  assert.deepEqual(result.body.data.balances, {
    paidToDate: 750,
    remainingBalance: 750
  });
  assert.equal(result.body.data.schedule.available, false);
  assert.equal(result.body.data.schedule.dueAmount, null);
  assert.equal(result.body.data.schedule.overdueAmount, null);
  assert.equal(result.body.data.paymentHistoryAvailable, false);
  assert.ok(result.body.data.schedule.reason.includes("due dates"));

  const after = db.query(
    "SELECT id, total, paid, remaining FROM installments WHERE branch_id=1 ORDER BY id"
  );
  assert.deepEqual(after, before, "Collections summary must not mutate contract balances");
});

test("non-financial roles receive counts but not contract balance totals", async () => {
  const result = await get("/collections", "staff");
  assert.equal(result.response.status, 200);
  assert.deepEqual(result.body.data.contracts, {
    total: 4,
    active: 1,
    settled: 1,
    inconsistent: 2
  });
  assert.equal(result.body.data.balances, null);
});

test("roles without Installments resource receive an unavailable result", async () => {
  const result = await get("/collections", "cashier");
  assert.equal(result.response.status, 200);
  assert.deepEqual(result.body.data, {
    available: false,
    reason: "This role does not have installment access."
  });
});

test("owner branch selection is honored while local admin branch override is denied", async () => {
  const selected = await get("/collections", "owner", 2);
  assert.equal(selected.response.status, 200);
  assert.deepEqual(selected.body.data.contracts, {
    total: 1,
    active: 1,
    settled: 0,
    inconsistent: 0
  });
  assert.deepEqual(selected.body.data.balances, {
    paidToDate: 0,
    remainingBalance: 900
  });

  const denied = await get("/collections", "admin", 2);
  assert.equal(denied.response.status, 403);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
