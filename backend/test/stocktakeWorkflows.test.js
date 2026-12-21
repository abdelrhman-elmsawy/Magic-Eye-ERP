"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-stocktakes-"));
process.env.DB_FILE = path.join(directory, "stocktakes.db");
process.env.JWT_SECRET = "stocktake-test-secret-with-at-least-32-characters";
process.env.ADMIN_USER = "stocktake-workflow-admin";
process.env.ADMIN_PASS = "StocktakeWorkflowPassword123";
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

function createProduct(name, quantity, branchId = 1) {
  return db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 20, 10, ?, 0, ?)",
    [name, quantity, branchId]
  ).lastInsertRowid;
}

function makeToken(userId) {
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

test("count capture stays separate from stock and review accounts for later ledger movements", async () => {
  const productId = createProduct("Stocktake Movement Widget", 10);
  const started = await request("/stocktakes", "POST", { note: "Morning count" });
  assert.equal(started.response.status, 201, JSON.stringify(started.body));
  const stocktakeId = started.body.data.id;

  const counted = await request(`/stocktakes/${stocktakeId}/counts`, "POST", {
    productId,
    countedQuantity: 9,
    note: "One unit missing"
  });
  assert.equal(counted.response.status, 201, JSON.stringify(counted.body));
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 10);

  const sale = await request("/sales/sell", "POST", { id: productId, quantity: 2 });
  assert.equal(sale.response.status, 200, JSON.stringify(sale.body));
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 8);

  const review = await request(`/stocktakes/${stocktakeId}`, "GET");
  assert.equal(review.response.status, 200, JSON.stringify(review.body));
  assert.deepEqual(
    {
      count: review.body.data.lines[0].counted_quantity,
      expected: review.body.data.lines[0].book_quantity_now,
      variance: review.body.data.lines[0].variance
    },
    { count: 9, expected: 8, variance: 1 }
  );

  const recounted = await request(`/stocktakes/${stocktakeId}/counts`, "POST", {
    productId,
    countedQuantity: 8
  });
  assert.equal(recounted.response.status, 201, JSON.stringify(recounted.body));
  const finalReview = await request(`/stocktakes/${stocktakeId}`, "GET");
  assert.equal(finalReview.body.data.lines[0].count_attempts, 2);
  assert.equal(finalReview.body.data.lines[0].variance, 0);
  assert.equal(db.get("SELECT COUNT(*) AS total FROM stocktake_counts WHERE stocktake_id=?", [stocktakeId]).total, 2);
});

test("stocktake count rejects invalid quantities and cross-branch products", async () => {
  const productId = createProduct("Branch One Count Widget", 4, 1);
  const branchTwoId = db.run(
    "INSERT INTO branches (code, name, is_active, is_default) VALUES ('STOCKTAKE-TWO', 'Stocktake Two', 1, 0)"
  ).lastInsertRowid;
  const otherProductId = createProduct("Branch Two Count Widget", 3, branchTwoId);
  const session = await request("/stocktakes", "POST", {});
  const sessionId = session.body.data.id;

  const invalid = await request(`/stocktakes/${sessionId}/counts`, "POST", { productId, countedQuantity: -1 });
  assert.equal(invalid.response.status, 400);
  const crossBranch = await request(`/stocktakes/${sessionId}/counts`, "POST", {
    productId: otherProductId,
    countedQuantity: 3
  });
  assert.equal(crossBranch.response.status, 404);
  assert.equal(db.get("SELECT COUNT(*) AS total FROM stocktake_counts WHERE stocktake_id=?", [sessionId]).total, 0);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 4);
});

test("stocktake count insert failure leaves the event history unchanged", async () => {
  const productId = createProduct("Rejected Count Widget", 6);
  const session = await request("/stocktakes", "POST", {});
  const sessionId = session.body.data.id;
  db.exec(`CREATE TRIGGER reject_stocktake_count BEFORE INSERT ON stocktake_counts
    WHEN NEW.stocktake_id=${Number(sessionId)}
    BEGIN SELECT RAISE(ABORT, 'forced count failure'); END`);

  const failed = await request(`/stocktakes/${sessionId}/counts`, "POST", { productId, countedQuantity: 5 });
  assert.equal(failed.response.status, 500);
  assert.equal(db.get("SELECT COUNT(*) AS total FROM stocktake_counts WHERE stocktake_id=?", [sessionId]).total, 0);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 6);
  db.exec("DROP TRIGGER reject_stocktake_count");
});

test("owners can read stocktake data only in the selected branch", async () => {
  const branchTwoId = db.run(
    "INSERT INTO branches (code, name, is_active, is_default) VALUES ('STOCKTAKE-OWNER-TWO', 'Owner Stocktake Two', 1, 0)"
  ).lastInsertRowid;
  const productId = createProduct("Owner Branch Count Widget", 7, branchTwoId);
  const ownerId = db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES ('stocktake-owner-test', 'unused-test-hash', 'owner', 1, 1)"
  ).lastInsertRowid;
  const ownerToken = makeToken(ownerId);
  const session = await request("/stocktakes", "POST", {}, { token: ownerToken, branchId: branchTwoId });
  assert.equal(session.response.status, 201, JSON.stringify(session.body));
  const count = await request(`/stocktakes/${session.body.data.id}/counts`, "POST", {
    productId,
    countedQuantity: 7
  }, { token: ownerToken, branchId: branchTwoId });
  assert.equal(count.response.status, 201, JSON.stringify(count.body));

  const hidden = await request(`/stocktakes/${session.body.data.id}`, "GET", undefined, {
    token: ownerToken,
    branchId: 1
  });
  assert.equal(hidden.response.status, 404);
  const localCannotSwitch = await request("/stocktakes", "GET", undefined, { branchId: branchTwoId });
  assert.equal(localCannotSwitch.response.status, 403);
});

test("barcode scan increment and set modes stay append-only and reflect later movements", async () => {
  const barcode = "SCAN-INC-1001";
  const productId = db.run(
    "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Scanner Widget', ?, 30, 15, 10, 0, 1)",
    [barcode]
  ).lastInsertRowid;
  const session = await request("/stocktakes", "POST", { note: "Barcode session" });
  const sessionId = session.body.data.id;

  const first = await request(`/stocktakes/${sessionId}/scan`, "POST", { barcode });
  assert.equal(first.response.status, 201, JSON.stringify(first.body));
  assert.equal(first.body.data.countedQuantity, 1);
  assert.equal(first.body.data.previousCountedQuantity, null);
  assert.equal(first.body.data.countAttempts, 1);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 10);

  const sale = await request("/sales/sell", "POST", { id: productId, quantity: 3 });
  assert.equal(sale.response.status, 200, JSON.stringify(sale.body));

  const second = await request(`/stocktakes/${sessionId}/scan`, "POST", {
    barcode,
    quantity: 2,
    mode: "increment",
    expectedLastCountId: first.body.data.id
  });
  assert.equal(second.response.status, 201, JSON.stringify(second.body));
  assert.equal(second.body.data.countedQuantity, 3);
  assert.equal(second.body.data.previousCountedQuantity, 1);
  assert.equal(second.body.data.countAttempts, 2);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 7);

  const stale = await request(`/stocktakes/${sessionId}/scan`, "POST", {
    barcode,
    quantity: 1,
    expectedLastCountId: first.body.data.id
  });
  assert.equal(stale.response.status, 409);

  const replaced = await request(`/stocktakes/${sessionId}/scan`, "POST", {
    barcode,
    quantity: 7,
    mode: "set",
    note: "Verified shelf recount"
  });
  assert.equal(replaced.response.status, 201, JSON.stringify(replaced.body));
  assert.equal(replaced.body.data.countedQuantity, 7);
  assert.equal(replaced.body.data.countAttempts, 3);

  const review = await request(`/stocktakes/${sessionId}`, "GET");
  assert.equal(review.response.status, 200, JSON.stringify(review.body));
  assert.equal(review.body.data.lines[0].counted_quantity, 7);
  assert.equal(review.body.data.lines[0].book_quantity_now, 7);
  assert.equal(review.body.data.lines[0].variance, 0);
  assert.equal(review.body.data.lines[0].count_attempts, 3);
  assert.equal(db.get("SELECT COUNT(*) AS total FROM stocktake_counts WHERE stocktake_id=?", [sessionId]).total, 3);
});

test("barcode scan rejects unknown, cross-branch, and invalid inputs", async () => {
  const branchTwoId = db.run(
    "INSERT INTO branches (code, name, is_active, is_default) VALUES ('SCAN-TWO', 'Scan Two', 1, 0)"
  ).lastInsertRowid;
  db.run(
    "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Other Branch Scan', 'SCAN-OTHER-B2', 10, 5, 4, 0, ?)",
    [branchTwoId]
  );
  const session = await request("/stocktakes", "POST", {});
  const sessionId = session.body.data.id;

  const empty = await request(`/stocktakes/${sessionId}/scan`, "POST", { barcode: "   " });
  assert.equal(empty.response.status, 400);
  const badMode = await request(`/stocktakes/${sessionId}/scan`, "POST", { barcode: "NOPE", mode: "replace" });
  assert.equal(badMode.response.status, 400);
  const zeroInc = await request(`/stocktakes/${sessionId}/scan`, "POST", { barcode: "NOPE", quantity: 0, mode: "increment" });
  assert.equal(zeroInc.response.status, 400);
  const badExpected = await request(`/stocktakes/${sessionId}/scan`, "POST", { barcode: "NOPE", expectedLastCountId: -1 });
  assert.equal(badExpected.response.status, 400);
  const missing = await request(`/stocktakes/${sessionId}/scan`, "POST", { barcode: "DOES-NOT-EXIST" });
  assert.equal(missing.response.status, 404);
  const crossBranch = await request(`/stocktakes/${sessionId}/scan`, "POST", { barcode: "SCAN-OTHER-B2" });
  assert.equal(crossBranch.response.status, 404);
  assert.equal(db.get("SELECT COUNT(*) AS total FROM stocktake_counts WHERE stocktake_id=?", [sessionId]).total, 0);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
