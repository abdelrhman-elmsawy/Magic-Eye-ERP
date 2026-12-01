"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-operational-performance-"));
process.env.DB_FILE = path.join(directory, "operational-performance.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "operational-performance-bootstrap";
process.env.ADMIN_PASS = "OperationalPerformancePassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
db.run("INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'OPS-2', 'Operations Branch 2', 1, 0)");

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
  admin: addUser("ops-admin", "admin", 1),
  owner: addUser("ops-owner", "owner", 1),
  staff: addUser("ops-staff", "staff", 1),
  storekeeper: addUser("ops-storekeeper", "storekeeper", 1),
  cashier: addUser("ops-cashier", "cashier", 1)
};
const tokens = Object.fromEntries(Object.entries(ids).map(([key, id]) => [key, tokenFor(id)]));

const today = db.get("SELECT date('now','localtime') AS today").today;
function dateDaysAgo(days) {
  const time = Date.parse(today + "T00:00:00.000Z") - days * 86400000;
  return new Date(time).toISOString().slice(0, 10) + " 12:00:00";
}

const productOne = db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Operations Widget', 100, 40, 20, 2, 1)"
).lastInsertRowid;
const productTwo = db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Branch Two Widget', 120, 50, 10, 1, 2)"
).lastInsertRowid;

function addSale({ productId = null, productName = "Operations Widget", quantity, total, daysAgo = 0, branchId = 1 }) {
  return db.run(
    `INSERT INTO sales
      (product_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, created_at, branch_id)
     VALUES (?, ?, 'Cash', ?, ?, ?, ?, ?, ?, ?)`,
    [productId, productName, quantity, total / quantity, total, total * 0.25, ids.admin, dateDaysAgo(daysAgo), branchId]
  ).lastInsertRowid;
}

function addPurchase({ productId = null, productName = "Operations Widget", quantity, total, daysAgo = 0, branchId = 1 }) {
  return db.run(
    `INSERT INTO purchases
      (product_id, product_name, supplier_name, quantity, unit_price, total, created_at, branch_id)
     VALUES (?, ?, 'Operations Supplier', ?, ?, ?, ?, ?)`,
    [productId, productName, quantity, total / quantity, total, dateDaysAgo(daysAgo), branchId]
  ).lastInsertRowid;
}

addSale({ productId: productOne, quantity: 2, total: 200, daysAgo: 0 });
addSale({ productId: productOne, quantity: 3, total: 300, daysAgo: 35 });
addPurchase({ productId: productOne, quantity: 5, total: 250, daysAgo: 0 });
addPurchase({ productId: null, productName: "Operations Widget", quantity: 1, total: 50, daysAgo: 35 });
addSale({ productId: productTwo, productName: "Branch Two Widget", quantity: 9, total: 1080, daysAgo: 0, branchId: 2 });
addPurchase({ productId: productTwo, productName: "Branch Two Widget", quantity: 7, total: 350, daysAgo: 0, branchId: 2 });

const installmentOne = db.run(
  `INSERT INTO installments
    (customer_name, phone, product_name, total, paid, remaining, months, branch_id)
   VALUES ('Collection Customer One', '01000000001', 'Widget One', 1000, 250, 750, 5, 1)`
).lastInsertRowid;
db.run(
  `INSERT INTO installments
    (customer_name, phone, product_name, total, paid, remaining, months, branch_id)
   VALUES ('Collection Customer Two', '01000000002', 'Widget Two', 500, 500, 0, 5, 1)`
);
db.run(
  `INSERT INTO installments
    (customer_name, phone, product_name, total, paid, remaining, months, branch_id)
   VALUES ('Other Branch Collection', '01000000003', 'Widget Three', 900, 0, 900, 5, 2)`
);
db.run(
  `INSERT INTO installments
    (customer_name, phone, product_name, total, paid, remaining, months, branch_id)
   VALUES ('Inconsistent Collection', '01000000004', 'Widget Four', 100, 20, 70, 5, 1)`
);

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

test("performance compares equal inclusive periods and reconciles current product movement", async () => {
  const currentStart = today;
  const currentEnd = today;
  const result = await get(`/performance?startDate=${currentStart}&endDate=${currentEnd}`, "admin");
  assert.equal(result.response.status, 200, JSON.stringify(result.body));
  assert.deepEqual(result.body.data.current.sales, {
    transactions: 1, units: 2, revenue: 200
  });
  assert.deepEqual(result.body.data.previous.sales, {
    transactions: 0, units: 0, revenue: 0
  });
  assert.deepEqual(result.body.data.current.purchases, {
    transactions: 1, units: 5, total: 250
  });
  assert.equal(result.body.data.productMovement.length, 1);
  assert.deepEqual(result.body.data.productMovement[0], {
    id: productOne,
    name: "Operations Widget",
    salesUnits: 2,
    purchaseUnits: 5,
    netUnits: 3
  });
  assert.equal(result.body.data.days, 1);
});

test("default performance comparison places the prior 30-day sale in the previous period", async () => {
  const result = await get("/performance", "admin");
  assert.equal(result.response.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.data.days, 30);
  assert.equal(result.body.data.current.sales.units, 2);
  assert.equal(result.body.data.previous.sales.units, 3);
  assert.equal(result.body.data.current.purchases.units, 5);
  assert.equal(result.body.data.previous.purchases.units, 1);
});

test("custom comparison rejects partial and invalid date ranges", async () => {
  const partial = await get("/performance?startDate=" + today, "admin");
  assert.equal(partial.response.status, 400);
  const future = await get("/performance?startDate=" + today + "&endDate=2999-01-01", "admin");
  assert.equal(future.response.status, 400);
  const reversed = await get("/performance?startDate=2026-12-02&endDate=2026-12-01", "admin");
  assert.equal(reversed.response.status, 400);
});

test("resource and financial projections are enforced independently", async () => {
  const staff = await get("/performance?startDate=" + today + "&endDate=" + today, "staff");
  assert.equal(staff.response.status, 200);
  assert.equal(staff.body.data.current.sales.revenue, 200);
  assert.equal(staff.body.data.current.purchases, null);
  assert.equal(staff.body.data.productMovement[0].salesUnits, 2);
  assert.equal(staff.body.data.productMovement[0].purchaseUnits, null);
  assert.equal(staff.body.data.productMovement[0].netUnits, null);

  const storekeeper = await get("/performance?startDate=" + today + "&endDate=" + today, "storekeeper");
  assert.equal(storekeeper.response.status, 200);
  assert.equal(storekeeper.body.data.current.sales, null);
  assert.deepEqual(storekeeper.body.data.current.purchases, {
    transactions: 1, units: 5, total: null
  });
  assert.equal(storekeeper.body.data.productMovement[0].salesUnits, null);
  assert.equal(storekeeper.body.data.productMovement[0].netUnits, null);
  assert.equal(storekeeper.body.data.productMovement[0].purchaseUnits, 5);
});

test("dashboard hides sales summaries from roles without Sales resource access", async () => {
  const stats = await get("/stats", "storekeeper");
  assert.equal(stats.response.status, 200);
  assert.equal(Object.hasOwn(stats.body, "revenue"), false);
  assert.equal(Object.hasOwn(stats.body, "todayRevenue"), false);
  assert.equal(Object.hasOwn(stats.body, "monthRevenue"), false);

  const chart = await get("/chart", "storekeeper");
  assert.equal(chart.response.status, 200);
  assert.deepEqual(chart.body.data, []);

  const topProducts = await get("/top-products", "storekeeper");
  assert.equal(topProducts.response.status, 200);
  assert.deepEqual(topProducts.body.data, []);
});
test("owner-selected branch is isolated and local admin cannot override assigned branch", async () => {
  const selected = await get("/performance?startDate=" + today + "&endDate=" + today, "owner", 2);
  assert.equal(selected.response.status, 200);
  assert.equal(selected.body.data.current.sales.units, 9);
  assert.equal(selected.body.data.current.purchases.units, 7);
  assert.deepEqual(selected.body.data.productMovement[0], {
    id: productTwo,
    name: "Branch Two Widget",
    salesUnits: 9,
    purchaseUnits: 7,
    netUnits: -2
  });

  const denied = await get("/performance?startDate=" + today + "&endDate=" + today, "admin", 2);
  assert.equal(denied.response.status, 403);
});

test("collections reports current contract balances without inventing due dates or payment history", async () => {
  const admin = await get("/collections", "admin");
  assert.equal(admin.response.status, 200);
  assert.deepEqual(admin.body.data.contracts, { total: 3, active: 2, settled: 1, inconsistent: 1 });
  assert.deepEqual(admin.body.data.balances, { paidToDate: 770, remainingBalance: 820 });
  assert.equal(admin.body.data.schedule.available, false);
  assert.equal(admin.body.data.schedule.dueAmount, null);
  assert.equal(admin.body.data.schedule.overdueAmount, null);
  assert.equal(admin.body.data.paymentHistoryAvailable, false);

  const staff = await get("/collections", "staff");
  assert.equal(staff.response.status, 200);
  assert.deepEqual(staff.body.data.contracts, { total: 3, active: 2, settled: 1, inconsistent: 1 });
  assert.equal(staff.body.data.balances, null);

  const cashier = await get("/collections", "cashier");
  assert.equal(cashier.response.status, 200);
  assert.equal(cashier.body.data.available, false);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
