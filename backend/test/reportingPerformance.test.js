const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-performance-"));
process.env.DB_FILE = path.join(directory, "performance.db");
process.env.JWT_SECRET = "performance-test-secret-with-at-least-32-characters";
process.env.ADMIN_USER = "performance-admin";
process.env.ADMIN_PASS = "PerformanceAdminPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const admin = db.get("SELECT id FROM users WHERE username=?", [process.env.ADMIN_USER]);
db.run("INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, ?, ?, 1, 0)", ["TEST-2", "Test Branch"]);

const staffId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, 'accountant', 1, 1)",
  ["performance-accountant", "not-used"]
).lastInsertRowid;

function tokenFor(userId) {
  return jwt.sign({ id: userId, token_version: 0 }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h"
  });
}

const adminToken = tokenFor(admin.id);
const staffToken = tokenFor(staffId);

db.run(
  `INSERT INTO sales (product_name, customer_name, quantity, unit_price, total, profit, created_by, created_at, branch_id)
   VALUES (?, 'Cash', ?, ?, ?, ?, ?, ?, 1)`,
  ["Current product", 2, 50, 100, 30, admin.id, "2026-11-01 10:00:00"]
);
db.run(
  `INSERT INTO sales (product_name, customer_name, quantity, unit_price, total, profit, created_by, created_at, branch_id)
   VALUES (?, 'Cash', ?, ?, ?, ?, ?, ?, 1)`,
  ["Previous product", 1, 40, 40, 12, admin.id, "2026-10-31 10:00:00"]
);
db.run(
  `INSERT INTO purchases (product_name, quantity, unit_price, total, branch_id, created_at)
   VALUES (?, ?, ?, ?, 1, ?)`,
  ["Current stock", 3, 20, 60, "2026-11-02 10:00:00"]
);
db.run(
  `INSERT INTO purchases (product_name, quantity, unit_price, total, branch_id, created_at)
   VALUES (?, ?, ?, ?, 1, ?)`,
  ["Previous stock", 2, 10, 20, "2026-10-30 10:00:00"]
);
db.run(
  `INSERT INTO sales (product_name, customer_name, quantity, unit_price, total, profit, created_by, created_at, branch_id)
   VALUES (?, 'Cash', 9, 99, 891, 500, ?, '2026-11-01 12:00:00', 2)`,
  ["Other branch product", admin.id]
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

async function get(query, token) {
  const response = await fetch(`${baseUrl}/sales-purchasing-performance?${query}`, {
    headers: { authorization: `Bearer ${token}` }
  });
  return { response, body: await response.json() };
}

test("performance API compares equal-length periods and stays within the resolved branch", async () => {
  const result = await get("startDate=2026-11-01&endDate=2026-11-02", adminToken);
  assert.equal(result.response.status, 200, JSON.stringify(result.body));
  assert.deepEqual(
    {
      start: result.body.range.startDate,
      end: result.body.range.endDate,
      previousStart: result.body.range.previousStartDate,
      previousEnd: result.body.range.previousEndDate,
      days: result.body.range.days
    },
    {
      start: "2026-11-01",
      end: "2026-11-02",
      previousStart: "2026-10-30",
      previousEnd: "2026-10-31",
      days: 2
    }
  );
  assert.equal(result.body.current.revenue, 100);
  assert.equal(result.body.previous.revenue, 40);
  assert.equal(result.body.current.profit, 30);
  assert.equal(result.body.current.purchaseSpend, 60);
  assert.equal(result.body.previous.purchaseSpend, 20);
  assert.equal(result.body.current.unitsSold, 2);
  assert.equal(result.body.current.unitsPurchased, 3);
  assert.equal(result.body.changes.revenue, 150);
  assert.equal(result.body.topProducts.length, 1);
  assert.equal(result.body.topProducts[0].name, "Current product");
});

test("non-financial accountant receives operational totals but no profit, purchase values, or product revenue", async () => {
  const result = await get("startDate=2026-11-01&endDate=2026-11-02", staffToken);
  assert.equal(result.response.status, 200);
  assert.equal(result.body.current.revenue, 100);
  assert.equal(result.body.current.unitsPurchased, 3);
  for (const key of ["profit", "purchaseSpend", "marginPercent", "netAfterPurchases"]) {
    assert.equal(Object.hasOwn(result.body.current, key), false, key);
  }
  assert.equal(Object.hasOwn(result.body.previous, "purchaseSpend"), false);
  assert.equal(Object.hasOwn(result.body.changes, "profit"), false);
  assert.equal(Object.hasOwn(result.body.topProducts[0], "revenue"), false);
  assert.equal(Object.hasOwn(result.body.purchaseTrend[0], "spend"), false);
});

test("empty periods return zero totals and stable zero comparisons", async () => {
  const result = await get("startDate=2026-12-01&endDate=2026-12-02", adminToken);
  assert.equal(result.response.status, 200);
  assert.equal(result.body.current.revenue, 0);
  assert.equal(result.body.current.profit, 0);
  assert.equal(result.body.current.purchaseSpend, 0);
  assert.equal(result.body.current.unitsSold, 0);
  assert.equal(result.body.current.unitsPurchased, 0);
  assert.equal(result.body.changes.revenue, 0);
  assert.equal(result.body.changes.purchaseSpend, 0);
});

test("performance API rejects malformed, reversed, incomplete, and oversized date ranges", async () => {
  for (const query of [
    "startDate=2026-02-30&endDate=2026-03-01",
    "startDate=2026-11-02&endDate=2026-11-01",
    "startDate=2026-11-01",
    "startDate=2025-01-01&endDate=2026-12-31"
  ]) {
    const result = await get(query, adminToken);
    assert.equal(result.response.status, 400, query);
  }
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
