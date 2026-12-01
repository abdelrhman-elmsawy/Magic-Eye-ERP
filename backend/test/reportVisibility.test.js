const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(
  path.join(os.tmpdir(), "magic-eye-report-visibility-")
);
process.env.DB_FILE = path.join(directory, "report-visibility.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "report-visibility-admin";
process.env.ADMIN_PASS = "ReportVisibilityPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const admin = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);
const staffId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, 'staff', 1, 1)",
  ["report-visibility-staff", "not-used-by-this-test"]
).lastInsertRowid;

function tokenFor(userId) {
  const user = db.get(
    "SELECT id, token_version FROM users WHERE id=?",
    [userId]
  );
  return jwt.sign(
    { id: user.id, token_version: Number(user.token_version || 0) },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

const adminToken = tokenFor(admin.id);
const staffToken = tokenFor(staffId);

db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, ?, ?, ?, ?, 1)",
  ["Report Visibility Product", 80, 45, 7, 1]
);
db.run(
  "INSERT INTO purchases (product_name, quantity, unit_price, total, branch_id) VALUES (?, ?, ?, ?, 1)",
  ["Report Visibility Product", 2, 45, 90]
);
db.run(
  "INSERT INTO sales (product_name, customer_name, quantity, unit_price, total, profit, created_by, branch_id) VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
  ["Report Visibility Product", "Cash", 1, 80, 80, 35, admin.id]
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

async function get(pathname, token) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    headers: { authorization: `Bearer ${token}` }
  });
  return { response, body: await response.json() };
}

test("staff report stats omit financial details even when admin populated the shared cache first", async () => {
  const adminResult = await get("/stats", adminToken);
  assert.equal(adminResult.response.status, 200);
  assert.equal(adminResult.body.profit, 35);
  assert.equal(adminResult.body.purchases, 90);
  assert.equal(adminResult.body.inventoryValue, 315);

  const staffResult = await get("/stats", staffToken);
  assert.equal(staffResult.response.status, 200);
  assert.equal(staffResult.body.revenue, 80);
  for (const field of ["profit", "todayProfit", "monthProfit", "netProfit", "purchases", "inventoryValue"]) {
    assert.equal(Object.hasOwn(staffResult.body, field), false, field);
  }
});

test("staff report chart omits profit while administrators retain it", async () => {
  const adminResult = await get("/chart", adminToken);
  assert.equal(adminResult.response.status, 200);
  assert.ok(adminResult.body.data.length > 0);
  assert.equal(adminResult.body.data[0].profit, 35);

  const staffResult = await get("/chart", staffToken);
  assert.equal(staffResult.response.status, 200);
  assert.ok(staffResult.body.data.length > 0);
  assert.equal(Object.hasOwn(staffResult.body.data[0], "profit"), false);
  assert.equal(staffResult.body.data[0].revenue, 80);
});

test("top-products dashboard hides revenue from non-financial roles", async () => {
  const adminResult = await get("/top-products", adminToken);
  assert.equal(adminResult.response.status, 200);
  assert.equal(adminResult.body.data[0].revenue, 80);

  const staffResult = await get("/top-products", staffToken);
  assert.equal(staffResult.response.status, 200);
  assert.ok(staffResult.body.data.length > 0);
  assert.equal(Object.hasOwn(staffResult.body.data[0], "revenue"), false);
  assert.equal(staffResult.body.data[0].qty, 1);
});

test("sales chart excludes future-dated sales from the seven-day window", async () => {
  db.run(
    `INSERT INTO sales (product_name, customer_name, quantity, unit_price, total, profit, created_by, created_at, branch_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now','+1 day'), 1)`,
    ["Future Report Product", "Cash", 1, 999, 999, 888, admin.id]
  );
  const futureDay = db.get("SELECT date(datetime('now','+1 day'),'localtime') AS day").day;

  const adminResult = await get("/chart", adminToken);
  assert.equal(adminResult.response.status, 200);
  assert.equal(adminResult.body.data.some((row) => row.day === futureDay), false);
});

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
