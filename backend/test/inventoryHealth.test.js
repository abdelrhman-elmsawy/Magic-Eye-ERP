"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-inventory-health-"));
process.env.DB_FILE = path.join(directory, "inventory-health.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "inventory-health-admin";
process.env.ADMIN_PASS = "InventoryHealthPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");

db.run(
  "INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'HEALTH-2', 'Health Branch 2', 1, 0)"
);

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

const adminId = addUser("inventory-health-admin-role", "admin", 1);
const staffId = addUser("inventory-health-staff", "staff", 1);
const ownerId = addUser("inventory-health-owner", "owner", 1);
const tokens = {
  admin: tokenFor(adminId),
  staff: tokenFor(staffId),
  owner: tokenFor(ownerId)
};

function addProduct(name, quantity, minQuantity, branchId = 1) {
  return db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 100, 40, ?, ?, ?)",
    [name, quantity, minQuantity, branchId]
  ).lastInsertRowid;
}

function addSale({ productId = null, productName, quantity, daysAgo = 0, branchId = 1 }) {
  return db.run(
    `INSERT INTO sales
      (product_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, created_at, branch_id)
     VALUES (?, ?, 'Cash', ?, 100, ?, 60, ?, datetime('now','localtime',?), ?)`,
    [productId, productName, quantity, quantity * 100, adminId, `-${daysAgo} day`, branchId]
  ).lastInsertRowid;
}

const zeroId = addProduct("Health Zero", 0, 2);
const lowId = addProduct("Health Low", 2, 3);
const overstockId = addProduct("Health Overstock", 100, 2);
const healthyId = addProduct("Health Healthy", 20, 2);
const slowId = addProduct("Health Slow", 12, 2);
const noHistoryId = addProduct("Health No History", 18, 2);
const legacyId = addProduct("Legacy Product Name Match", 200, 2);
const otherBranchId = addProduct("Branch Two Inventory", 999, 1, 2);

addSale({ productId: lowId, productName: "Health Low", quantity: 3, daysAgo: 3 });
addSale({ productId: overstockId, productName: "Health Overstock", quantity: 30, daysAgo: 10 });
addSale({ productId: healthyId, productName: "Health Healthy", quantity: 30, daysAgo: 4 });
addSale({ productId: slowId, productName: "Health Slow", quantity: 2, daysAgo: 45 });
// Legacy rows with no product_id are matched only by the exact product name within their branch.
addSale({ productName: "Legacy Product Name Match", quantity: 30, daysAgo: 5 });
addSale({ productId: otherBranchId, productName: "Branch Two Inventory", quantity: 200, daysAgo: 2, branchId: 2 });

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

test("inventory health returns source-backed summaries and branch-one candidates", async () => {
  const result = await get("/inventory-health", "admin");
  assert.equal(result.response.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.success, true);

  const { summary, items, rules } = result.body.data;
  assert.equal(summary.totalProducts, 7);
  assert.equal(summary.zeroStockProducts, 1);
  assert.equal(summary.lowStockProducts, 1);
  assert.equal(summary.overstockProducts, 2);
  assert.equal(summary.slowMovingProducts, 1);
  assert.equal(rules.overstockCoverageDays, 60);
  assert.equal(rules.slowMovingNoSaleDays, 30);

  const byId = new Map(items.map((item) => [item.id, item]));
  assert.equal(byId.get(zeroId).status, "zero_stock");
  assert.equal(byId.get(lowId).status, "low_stock");
  assert.equal(byId.get(overstockId).status, "overstock");
  assert.equal(byId.get(healthyId), undefined);
  assert.equal(byId.get(slowId).status, "slow_moving");
  assert.equal(byId.get(noHistoryId), undefined);
  assert.equal(byId.get(legacyId).unitsSold30, 30);
  assert.equal(byId.get(legacyId).status, "overstock");
  assert.equal(items.some((item) => item.id === otherBranchId), false);

  for (const item of items) {
    for (const field of ["price", "cost_price", "profit", "total", "inventoryValue"]) {
      assert.equal(Object.hasOwn(item, field), false, field + " must not be part of inventory health");
    }
  }
});

test("staff can read branch-scoped inventory health without financial fields", async () => {
  const result = await get("/inventory-health", "staff");
  assert.equal(result.response.status, 200);
  assert.equal(result.body.success, true);
  assert.equal(result.body.data.summary.totalProducts, 7);
  assert.ok(result.body.data.items.every((item) => !Object.hasOwn(item, "cost_price")));
});

test("owner branch selection returns only the selected branch inventory", async () => {
  const result = await get("/inventory-health", "owner", 2);
  assert.equal(result.response.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.data.summary.totalProducts, 1);
  assert.equal(result.body.data.items.length, 1);
  assert.equal(result.body.data.items[0].id, otherBranchId);
});

test("local administrator cannot override the server-resolved branch", async () => {
  const result = await get("/inventory-health", "admin", 2);
  assert.equal(result.response.status, 403);
});

test("inventory health is read-only", async () => {
  const before = {
    products: db.get("SELECT COUNT(*) AS total FROM products").total,
    sales: db.get("SELECT COUNT(*) AS total FROM sales").total,
    quantity: db.get("SELECT quantity FROM products WHERE id=?", [overstockId]).quantity
  };
  await get("/inventory-health", "admin");
  const after = {
    products: db.get("SELECT COUNT(*) AS total FROM products").total,
    sales: db.get("SELECT COUNT(*) AS total FROM sales").total,
    quantity: db.get("SELECT quantity FROM products WHERE id=?", [overstockId]).quantity
  };
  assert.deepEqual(after, before);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
