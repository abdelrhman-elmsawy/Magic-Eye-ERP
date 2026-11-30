"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-customer-history-"));
process.env.DB_FILE = path.join(directory, "customer-history.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "customer-history-admin";
process.env.ADMIN_PASS = "CustomerHistoryPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
db.run("INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'HISTORY-2', 'History Branch 2', 1, 0)");

const admin = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);
const ownerId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, 'unused', 'owner', 1, 1)",
  ["customer_history_owner"]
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

const productOne = db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 50, 20, 10, 0, 1)",
  ["History Product One"]
).lastInsertRowid;
const productTwo = db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 70, 30, 10, 0, 2)",
  ["History Product Two"]
).lastInsertRowid;

const customerOne = db.run(
  "INSERT INTO customers (name, phone, address, branch_id) VALUES (?, ?, ?, 1)",
  ["History Customer One", "01010000001", "Branch one"]
).lastInsertRowid;
const customerTwo = db.run(
  "INSERT INTO customers (name, phone, address, branch_id) VALUES (?, ?, ?, 2)",
  ["History Customer Two", "01020000002", "Branch two"]
).lastInsertRowid;

const saleOne = db.run(
  "INSERT INTO sales (product_id, customer_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, branch_id) VALUES (?, NULL, ?, ?, 1, 50, 50, 20, ?, 1)",
  [productOne, "History Product One", "History Customer One", admin.id]
).lastInsertRowid;
const saleTwo = db.run(
  "INSERT INTO sales (product_id, customer_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, branch_id) VALUES (?, NULL, ?, ?, 1, 70, 70, 25, ?, 2)",
  [productTwo, "History Product Two", "History Customer Two", admin.id]
).lastInsertRowid;

const app = express();
app.use(express.json());
app.use("/api/customers", require("../routes/customerRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api/customers";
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

test("unlinked customer history is visible only in the authenticated branch", async () => {
  const local = await request("/history/unlinked", adminToken);
  assert.equal(local.response.status, 200);
  assert.deepEqual(local.body.data.filter((row) => row.source === "sales").map((row) => row.id), [saleOne]);

  const ownerOtherBranch = await request("/history/unlinked", ownerToken, "GET", undefined, 2);
  assert.equal(ownerOtherBranch.response.status, 200);
  assert.deepEqual(ownerOtherBranch.body.data.filter((row) => row.source === "sales").map((row) => row.id), [saleTwo]);

  const blockedSwitch = await request("/history/unlinked", adminToken, "GET", undefined, 2);
  assert.equal(blockedSwitch.response.status, 403);
});

test("customer history linking cannot cross branch boundaries by IDs", async () => {
  const blocked = await request("/history/link", adminToken, "POST", {
    source: "sales",
    record_id: saleTwo,
    customer_id: customerTwo
  });
  assert.equal(blocked.response.status, 404);
  assert.equal(db.get("SELECT customer_id FROM sales WHERE id=?", [saleTwo]).customer_id, null);

  const linked = await request("/history/link", ownerToken, "POST", {
    source: "sales",
    record_id: saleTwo,
    customer_id: customerTwo
  }, 2);
  assert.equal(linked.response.status, 200, JSON.stringify(linked.body));
  assert.equal(
    db.get("SELECT customer_id FROM sales WHERE id=?", [saleTwo]).customer_id,
    customerTwo
  );
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
