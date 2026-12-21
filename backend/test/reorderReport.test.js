"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-reorder-"));
process.env.DB_FILE = path.join(directory, "reorder.db");
process.env.JWT_SECRET = "reorder-report-test-secret-at-least-32-chars";
process.env.ADMIN_USER = "reorder-admin";
process.env.ADMIN_PASS = "ReorderPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const app = express();
app.use(express.json());
app.use("/api/reports", require("../routes/dashboardRoutes"));

const admin = db.get("SELECT id, token_version FROM users WHERE username=?", [process.env.ADMIN_USER]);
const adminToken = jwt.sign(
  { id: admin.id, token_version: Number(admin.token_version || 0) },
  process.env.JWT_SECRET,
  { algorithm: "HS256", expiresIn: "1h" }
);

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api";
});

function makeUserToken(username, role, branchId = 1) {
  const userId = db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, 'unused-test-hash', ?, ?, 1)",
    [username, role, branchId]
  ).lastInsertRowid;
  const user = db.get("SELECT token_version FROM users WHERE id=?", [userId]);
  return jwt.sign(
    { id: userId, token_version: Number(user?.token_version || 0) },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

async function getReport(query = "", options = {}) {
  const response = await fetch(`${baseUrl}/reports/reorder-report${query}`, {
    headers: {
      authorization: `Bearer ${options.token || adminToken}`,
      ...(options.branchId ? { "x-branch-id": String(options.branchId) } : {})
    }
  });
  return { response, body: await response.json() };
}

test("reorder report returns latest branch-scoped supplier and purchase details with integer-cent cost", async () => {
  const supplierOldId = db.run(
    "INSERT INTO suppliers (name, branch_id) VALUES ('Old Supplier', 1)"
  ).lastInsertRowid;
  const supplierNewId = db.run(
    "INSERT INTO suppliers (name, branch_id) VALUES ('Latest Supplier', 1)"
  ).lastInsertRowid;
  const branchTwoId = db.run(
    "INSERT INTO branches (code, name, is_active, is_default) VALUES ('REORDER-B2', 'Reorder Branch Two', 1, 0)"
  ).lastInsertRowid;
  const supplierB2Id = db.run(
    "INSERT INTO suppliers (name, branch_id) VALUES ('Branch Two Supplier', ?)",
    [branchTwoId]
  ).lastInsertRowid;

  const lowProdId = db.run(
    "INSERT INTO products (name, barcode, category, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Low Widget', 'LOW-001', 'Parts', 50, 20, 2, 10, 1)"
  ).lastInsertRowid;
  db.run(
    "INSERT INTO products (name, barcode, category, price, cost_price, quantity, min_quantity, branch_id) VALUES ('No History Widget', 'NOH-001', 'Parts', 40, 15, 0, 5, 1)"
  );
  db.run(
    "INSERT INTO products (name, barcode, category, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Healthy Widget', 'OK-001', 'Parts', 30, 10, 25, 5, 1)"
  );

  // Older purchase in branch 1
  db.run(
    "INSERT INTO purchases (supplier_id, supplier_name, product_id, product_name, quantity, unit_price, total, branch_id, created_at) VALUES (?, 'Old Supplier', ?, 'Low Widget', 5, 12.50, 62.50, 1, '2026-10-01 10:00:00')",
    [supplierOldId, lowProdId]
  );
  // Latest purchase in branch 1
  db.run(
    "INSERT INTO purchases (supplier_id, supplier_name, product_id, product_name, quantity, unit_price, total, branch_id, created_at) VALUES (?, 'Latest Supplier', ?, 'Low Widget', 10, 18.75, 187.50, 1, '2026-12-10 12:00:00')",
    [supplierNewId, lowProdId]
  );
  // Newer purchase for a separate product in branch 2 (must NOT leak into branch 1)
  const lowProdB2Id = db.run(
    "INSERT INTO products (name, barcode, category, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Low Widget B2', 'LOW-001-B2', 'Parts', 50, 20, 1, 10, ?)",
    [branchTwoId]
  ).lastInsertRowid;
  db.run(
    "INSERT INTO purchases (supplier_id, supplier_name, product_id, product_name, quantity, unit_price, total, branch_id, created_at) VALUES (?, 'Branch Two Supplier', ?, 'Low Widget B2', 20, 99.99, 1999.80, ?, '2026-12-20 12:00:00')",
    [supplierB2Id, lowProdB2Id, branchTwoId]
  );

  const { response, body } = await getReport();
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.equal(body.summary.totalCandidates, 2);
  assert.equal(body.summary.withSupplierHistory, 1);
  assert.equal(body.summary.withoutSupplierHistory, 1);
  assert.equal(body.summary.financialDetailsVisible, true);

  // Zero-stock item sorts first
  assert.equal(body.data[0].name, "No History Widget");
  assert.equal(body.data[0].lastSupplierName, null);
  assert.equal(body.data[0].lastPurchaseDate, null);
  assert.equal(body.data[0].lastPurchasePrice, null);
  assert.equal(body.data[0].estimatedReorderCost, null);
  assert.equal(body.data[0].shortfall, 5);

  const low = body.data[1];
  assert.equal(low.name, "Low Widget");
  assert.equal(low.shortfall, 8);
  assert.equal(low.lastSupplierId, supplierNewId);
  assert.equal(low.lastSupplierName, "Latest Supplier");
  assert.equal(low.lastPurchaseDate, "2026-12-10");
  assert.equal(low.lastPurchasePrice, 18.75);
  assert.equal(low.estimatedReorderCost, 150);

  // Search filter works
  const filtered = await getReport("?q=LOW-001");
  assert.equal(filtered.response.status, 200);
  assert.equal(filtered.body.data.length, 1);
  assert.equal(filtered.body.data[0].name, "Low Widget");
});

test("reorder report redacts cost fields for non-financial roles and enforces branch scoping", async () => {
  const cashierToken = makeUserToken("reorder-cashier", "cashier", 1);
  const { response, body } = await getReport("", { token: cashierToken });
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.equal(body.summary.financialDetailsVisible, false);
  assert.ok(body.data.length >= 1);
  for (const row of body.data) {
    assert.equal("lastPurchasePrice" in row, false);
    assert.equal("estimatedReorderCost" in row, false);
  }

  const branchTwo = db.get("SELECT id FROM branches WHERE code='REORDER-B2'");
  const localDenied = await getReport("", { branchId: branchTwo.id });
  assert.equal(localDenied.response.status, 403);

  const ownerToken = makeUserToken("reorder-owner", "owner", 1);
  db.run(
    "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('B2 Only Low', 'B2-LOW-1', 15, 7, 1, 5, ?)",
    [branchTwo.id]
  );
  const ownerB2 = await getReport("", { token: ownerToken, branchId: branchTwo.id });
  assert.equal(ownerB2.response.status, 200, JSON.stringify(ownerB2.body));
  assert.deepEqual(ownerB2.body.data.map((row) => row.name), ["Low Widget B2", "B2 Only Low"]);
  assert.equal(ownerB2.body.data[0].lastSupplierName, "Branch Two Supplier");
  assert.equal(ownerB2.body.data[0].lastPurchasePrice, 99.99);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
