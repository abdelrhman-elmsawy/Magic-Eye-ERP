"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-branch-isolation-"));
process.env.DB_FILE = path.join(directory, "branch-isolation.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "branch-isolation-admin";
process.env.ADMIN_PASS = "BranchIsolationPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
db.run("INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'ISOLATION-2', 'Isolation Branch 2', 1, 0)");

function addUser(username, role, branchId) {
  return db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, 'unused', ?, ?, 1)",
    [username, role, branchId]
  ).lastInsertRowid;
}

const adminId = addUser("branch-one-admin", "admin", 1);
const ownerId = addUser("branch-global-owner", "owner", 1);

function tokenFor(id) {
  const user = db.get("SELECT token_version FROM users WHERE id=?", [id]);
  return jwt.sign(
    { id, token_version: Number(user.token_version || 0) },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

const tokens = { admin: tokenFor(adminId), owner: tokenFor(ownerId) };

const productOne = db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 50, 20, 10, 0, 1)",
  ["Branch One Product"]
).lastInsertRowid;
const productTwo = db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 70, 30, 9, 0, 2)",
  ["Branch Two Product"]
).lastInsertRowid;
const saleOne = db.run(
  "INSERT INTO sales (product_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, branch_id) VALUES (?, ?, 'Cash', 1, 50, 50, 30, ?, 1)",
  [productOne, "Branch One Product", adminId]
).lastInsertRowid;
const saleTwo = db.run(
  "INSERT INTO sales (product_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, branch_id) VALUES (?, ?, 'Cash', 1, 70, 70, 40, ?, 2)",
  [productTwo, "Branch Two Product", adminId]
).lastInsertRowid;

const app = express();
app.use(express.json());
app.use("/api/products", require("../routes/productRoutes"));
app.use("/api/sales", require("../routes/salesRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api";
});

async function request(pathname, role, method = "GET", body, branchId) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      authorization: "Bearer " + tokens[role],
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(branchId === undefined ? {} : { "X-Branch-Id": String(branchId) })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { response, body: await response.json() };
}

test("product lists and direct-ID reads are isolated to the authenticated branch", async () => {
  const list = await request("/products", "admin");
  assert.equal(list.response.status, 200);
  assert.deepEqual(list.body.data.map((item) => item.id), [productOne]);

  const crossBranch = await request("/products/" + productTwo, "admin");
  assert.equal(crossBranch.response.status, 404);

  const ownBranch = await request("/products/" + productOne, "admin");
  assert.equal(ownBranch.response.status, 200);
});

test("local administrators cannot switch branches through request headers", async () => {
  const result = await request("/products", "admin", "GET", undefined, 2);
  assert.equal(result.response.status, 403);
});

test("only owner-controlled roles can select another active branch", async () => {
  const product = await request("/products/" + productTwo, "owner", "GET", undefined, 2);
  assert.equal(product.response.status, 200);
  assert.equal(product.body.data.id, productTwo);

  const sales = await request("/sales", "owner", "GET", undefined, 2);
  assert.equal(sales.response.status, 200);
  assert.deepEqual(sales.body.data.map((item) => item.id), [saleTwo]);
});

test("sales list and reversal cannot read or mutate another branch by record ID", async () => {
  const list = await request("/sales", "admin");
  assert.equal(list.response.status, 200);
  assert.deepEqual(list.body.data.map((item) => item.id), [saleOne]);

  const before = db.get("SELECT quantity FROM products WHERE id=?", [productTwo]).quantity;
  const deletion = await request("/sales/" + saleTwo, "admin", "DELETE");
  assert.equal(deletion.response.status, 404);
  assert.ok(db.get("SELECT id FROM sales WHERE id=?", [saleTwo]));
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productTwo]).quantity, before);
});

test("new sales are stamped with the server-resolved branch", async () => {
  const created = await request("/sales/sell", "admin", "POST", {
    id: productOne,
    quantity: 2,
    customer_name: "Cash"
  });
  assert.equal(created.response.status, 200, JSON.stringify(created.body));
  assert.equal(
    db.get("SELECT branch_id FROM sales WHERE id=?", [created.body.saleId]).branch_id,
    1
  );
});

test("manual stock adjustments enforce branch ownership and the stock ceiling", async () => {
  const boundaryProduct = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 10, 5, 999998, 0, 1)",
    ["Stock Adjustment Boundary Product"]
  ).lastInsertRowid;
  const branchTwoBefore = db.get("SELECT quantity FROM products WHERE id=?", [productTwo]).quantity;

  const results = await Promise.all([
    request("/products/" + boundaryProduct + "/stock", "admin", "PUT", { quantity: 1 }),
    request("/products/" + boundaryProduct + "/stock", "admin", "PUT", { quantity: 1 })
  ]);

  assert.deepEqual(results.map((result) => result.response.status).sort(), [200, 400]);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [boundaryProduct]).quantity, 999999);

  const invalidAmount = await request("/products/" + boundaryProduct + "/stock", "admin", "PUT", { quantity: 0 });
  assert.equal(invalidAmount.response.status, 400);
  const crossBranch = await request("/products/" + productTwo + "/stock", "admin", "PUT", { quantity: 2 });
  assert.equal(crossBranch.response.status, 404);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productTwo]).quantity, branchTwoBefore);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
