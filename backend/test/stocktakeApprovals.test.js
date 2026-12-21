"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-stocktake-approve-"));
process.env.DB_FILE = path.join(directory, "approve.db");
process.env.JWT_SECRET = "stocktake-approve-test-secret-32-chars-min";
process.env.ADMIN_USER = "approve-admin";
process.env.ADMIN_PASS = "ApprovePassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const app = express();
app.use(express.json());
app.use("/api/stocktakes", require("../routes/stocktakeRoutes"));
app.use("/api/sales", require("../routes/salesRoutes"));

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

function makeToken(username, role, branchId = 1) {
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

async function request(pathname, method, body, options = {}) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      authorization: "Bearer " + (options.token || adminToken),
      ...(options.branchId ? { "x-branch-id": String(options.branchId) } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { response, body: await response.json() };
}

test("stocktake_approvals_v2 migration is idempotent and enforces append-only triggers", () => {
  const { migrateStocktakeApprovals } = require("../migrations/stocktakeApprovals");
  assert.equal(migrateStocktakeApprovals(db.raw).alreadyApplied, true);
  const tableSql = db.get(
    "SELECT sql FROM sqlite_master WHERE type='table' AND name='inventory_movements'"
  ).sql;
  assert.ok(tableSql.includes("'stocktake_adjustment'"));
});

test("only owner, superadmin, and admin can approve stocktakes", async () => {
  const productId = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Role Guard Item', 10, 5, 10, 0, 1)"
  ).lastInsertRowid;
  const session = await request("/stocktakes", "POST", {});
  const sessionId = session.body.data.id;
  await request(`/stocktakes/${sessionId}/counts`, "POST", { productId, countedQuantity: 10 });

  for (const deniedRole of ["manager", "cashier", "storekeeper", "accountant", "staff"]) {
    const token = makeToken(`stocktake-${deniedRole}`, deniedRole, 1);
    const denied = await request(`/stocktakes/${sessionId}/approve`, "POST", {}, { token });
    assert.equal(denied.response.status, 403, `Expected 403 for role ${deniedRole}`);
  }

  // Zero-variance approval succeeds without a reason for admin
  const approved = await request(`/stocktakes/${sessionId}/approve`, "POST", {});
  assert.equal(approved.response.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.data.adjustedLineCount, 0);
  assert.equal(approved.body.data.approval.status, "approved");

  // Double-approval and post-approval counts/scans are blocked
  const again = await request(`/stocktakes/${sessionId}/approve`, "POST", {});
  assert.equal(again.response.status, 409);
  const lateCount = await request(`/stocktakes/${sessionId}/counts`, "POST", { productId, countedQuantity: 9 });
  assert.equal(lateCount.response.status, 409);
});

test("approving variances requires a reason and atomically posts stocktake_adjustment movements", async () => {
  const shortId = db.run(
    "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Short Item', 'APP-SHORT-1', 20, 10, 10, 0, 1)"
  ).lastInsertRowid;
  const overId = db.run(
    "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Over Item', 'APP-OVER-1', 20, 10, 5, 0, 1)"
  ).lastInsertRowid;

  const session = await request("/stocktakes", "POST", { note: "Quarter end count" });
  const sessionId = session.body.data.id;
  await request(`/stocktakes/${sessionId}/counts`, "POST", { productId: shortId, countedQuantity: 7 });
  await request(`/stocktakes/${sessionId}/counts`, "POST", { productId: overId, countedQuantity: 6 });

  // Sale after counting must be reflected in the approved adjustment delta
  const sale = await request("/sales/sell", "POST", { id: shortId, quantity: 1 });
  assert.equal(sale.response.status, 200);
  // shortId book quantity is now 9, counted is 7 -> variance -2

  // Missing reason must be rejected with 400 and leave stock untouched
  const noReason = await request(`/stocktakes/${sessionId}/approve`, "POST", { reason: "   " });
  assert.equal(noReason.response.status, 400);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [shortId]).quantity, 9);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [overId]).quantity, 5);

  const approved = await request(`/stocktakes/${sessionId}/approve`, "POST", {
    reason: "Physical shelf discrepancy"
  });
  assert.equal(approved.response.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.data.adjustedLineCount, 2);

  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [shortId]).quantity, 7);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [overId]).quantity, 6);

  const shortMov = db.get(
    "SELECT movement_type, quantity_delta, quantity_before, quantity_after, source_type, source_id, note FROM inventory_movements WHERE product_id=? AND movement_type='stocktake_adjustment'",
    [shortId]
  );
  assert.deepEqual(shortMov, {
    movement_type: "stocktake_adjustment",
    quantity_delta: -2,
    quantity_before: 9,
    quantity_after: 7,
    source_type: "stocktake",
    source_id: sessionId,
    note: "Physical shelf discrepancy"
  });

  const overMov = db.get(
    "SELECT movement_type, quantity_delta, quantity_before, quantity_after FROM inventory_movements WHERE product_id=? AND movement_type='stocktake_adjustment'",
    [overId]
  );
  assert.deepEqual(overMov, {
    movement_type: "stocktake_adjustment",
    quantity_delta: 1,
    quantity_before: 5,
    quantity_after: 6
  });

  // Append-only triggers protect approvals and adjustments
  assert.throws(() => db.run("UPDATE stocktake_approvals SET reason='tampered' WHERE stocktake_id=?", [sessionId]), /append-only/);
  assert.throws(() => db.run("DELETE FROM stocktake_adjustments WHERE stocktake_id=?", [sessionId]), /append-only/);

  // GET detail returns effective approved status and adjustment history
  const detail = await request(`/stocktakes/${sessionId}`, "GET");
  assert.equal(detail.body.data.stocktake.status, "approved");
  assert.equal(detail.body.data.adjustments.length, 2);
});

test("approval rolls back atomically on ledger insert failure and blocks cross-branch access", async () => {
  const productId = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Rollback Item', 15, 7, 8, 0, 1)"
  ).lastInsertRowid;
  const session = await request("/stocktakes", "POST", {});
  const sessionId = session.body.data.id;
  await request(`/stocktakes/${sessionId}/counts`, "POST", { productId, countedQuantity: 5 });

  db.exec(`CREATE TRIGGER fail_approve_movement BEFORE INSERT ON inventory_movements
    WHEN NEW.movement_type='stocktake_adjustment' AND NEW.source_id=${Number(sessionId)}
    BEGIN SELECT RAISE(ABORT, 'forced movement failure'); END`);

  const failed = await request(`/stocktakes/${sessionId}/approve`, "POST", { reason: "Test rollback" });
  assert.equal(failed.response.status, 500);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 8);
  assert.equal(db.get("SELECT COUNT(*) AS total FROM stocktake_approvals WHERE stocktake_id=?", [sessionId]).total, 0);
  assert.equal(db.get("SELECT COUNT(*) AS total FROM stocktake_adjustments WHERE stocktake_id=?", [sessionId]).total, 0);
  db.exec("DROP TRIGGER fail_approve_movement");

  // Owner in branch 2 cannot approve branch 1 session
  const branchTwoId = db.run(
    "INSERT INTO branches (code, name, is_active, is_default) VALUES ('APPROVE-B2', 'Approve B2', 1, 0)"
  ).lastInsertRowid;
  const ownerToken = makeToken("approve-owner-b2", "owner", 1);
  const crossBranch = await request(`/stocktakes/${sessionId}/approve`, "POST", { reason: "Wrong branch" }, {
    token: ownerToken,
    branchId: branchTwoId
  });
  assert.equal(crossBranch.response.status, 404);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
