"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-mfg-"));
process.env.DB_FILE = path.join(directory, "mfg.db");
process.env.JWT_SECRET = "mfg-test-secret-32-chars-minimum";
process.env.ADMIN_USER = "mfg-admin";
process.env.ADMIN_PASS = "MfgPass12345";
process.env.NODE_ENV = "test";

const db = require("../db");
const { migrateManufacturingCore } = require("../migrations/manufacturingCore");

const app = express();
app.use(express.json());
app.use("/api/manufacturing", require("../routes/manufacturingRoutes"));
app.use("/api/warehouses", require("../routes/warehouseRoutes"));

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

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  try { db.close(); } catch {}
  try { fs.rmSync(directory, { recursive: true, force: true }); } catch {}
});

async function request(pathname, method, body) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      authorization: "Bearer " + adminToken,
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { response, body: await response.json() };
}

test("Phase 11: BOM, production order completion, warehouse stock updates, and append-only consumptions", async () => {
  migrateManufacturingCore(db);
  const marker = db.get("SELECT name FROM app_migrations WHERE name = 'manufacturing_core_v1'");
  assert.equal(marker?.name, "manufacturing_core_v1");

  const rawId = db.run(
    "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Raw Wood', 'MFG-RAW-001', 10, 5, 100, 10, 1)"
  ).lastInsertRowid;
  const fgId = db.run(
    "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Chair', 'MFG-FG-001', 80, 40, 0, 2, 1)"
  ).lastInsertRowid;

  const wh = await request("/warehouses", "POST", { code: "WH-MFG", name_ar: "مخزن الإنتاج", name_en: "Production WH", is_default: true });
  const warehouseId = wh.body.data.id;
  await request("/warehouses/stock/assign", "POST", { warehouse_id: warehouseId, product_id: rawId, quantity: 30 });

  const bom = await request("/manufacturing/boms", "POST", {
    bom_code: "BOM-CHAIR-1",
    name_ar: "قائمة مواد كرسي",
    name_en: "Chair BOM",
    finished_product_id: fgId,
    output_quantity: 1,
    components: [
      { component_product_id: rawId, quantity_required: 4, unit_cost_cents: 500 }
    ]
  });
  assert.equal(bom.response.status, 201);

  const order = await request("/manufacturing/orders", "POST", {
    bom_id: bom.body.data.id,
    warehouse_id: warehouseId,
    planned_quantity: 5
  });
  assert.equal(order.response.status, 201);
  assert.equal(order.body.data.estimated_cost_cents, 10000);

  const started = await request(`/manufacturing/orders/${order.body.data.id}/start`, "POST", {});
  assert.equal(started.response.status, 200);
  assert.equal(started.body.data.status, "in_progress");

  const completed = await request(`/manufacturing/orders/${order.body.data.id}/complete`, "POST", { actual_quantity: 5 });
  assert.equal(completed.response.status, 200);
  assert.equal(completed.body.data.order.status, "completed");
  assert.equal(completed.body.data.consumptions[0].quantity_consumed, 20);

  const stock = await request(`/warehouses/${warehouseId}/stock`, "GET");
  const rawRow = stock.body.data.find((r) => r.product_id === rawId);
  const fgRow = stock.body.data.find((r) => r.product_id === fgId);
  assert.equal(rawRow.quantity, 10);
  assert.equal(fgRow.quantity, 5);

  // Append-only trigger blocks deleting consumptions
  assert.throws(() => {
    db.run("DELETE FROM production_consumptions WHERE id = ?", [completed.body.data.consumptions[0].id]);
  }, /append-only/i);
});
