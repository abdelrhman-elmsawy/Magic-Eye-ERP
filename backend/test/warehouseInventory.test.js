"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-warehouse-"));
process.env.DB_FILE = path.join(directory, "warehouse.db");
process.env.JWT_SECRET = "warehouse-test-secret-32-chars-minimum";
process.env.ADMIN_USER = "wh-admin";
process.env.ADMIN_PASS = "WarehousePass123";
process.env.NODE_ENV = "test";

const db = require("../db");
const { migrateWarehouseInventory } = require("../migrations/warehouseInventory");

const app = express();
app.use(express.json());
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

test("Phase 7: multi-warehouse stock, atomic transfers, immutability, and multiple units/barcodes work", async () => {
  migrateWarehouseInventory(db);
  const marker = db.get("SELECT name FROM app_migrations WHERE name = 'warehouse_inventory_v1'");
  assert.equal(marker?.name, "warehouse_inventory_v1");

  const productId = db.run(
    "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('WH Widget', 'WH-BASE-001', 50, 30, 100, 5, 1)"
  ).lastInsertRowid;

  const wh1 = await request("/warehouses", "POST", { code: "WH-MAIN", name_ar: "المخزن الرئيسي", name_en: "Main Warehouse", is_default: true });
  const wh2 = await request("/warehouses", "POST", { code: "WH-SHOP", name_ar: "مخزن المعرض", name_en: "Showroom Warehouse" });
  assert.equal(wh1.response.status, 201);
  assert.equal(wh2.response.status, 201);

  const assign = await request("/warehouses/stock/assign", "POST", {
    warehouse_id: wh1.body.data.id,
    product_id: productId,
    quantity: 40
  });
  assert.equal(assign.response.status, 200);

  // Over-transfer rejected (409)
  const over = await request("/warehouses/transfers", "POST", {
    from_warehouse_id: wh1.body.data.id,
    to_warehouse_id: wh2.body.data.id,
    product_id: productId,
    quantity: 50
  });
  assert.equal(over.response.status, 409);

  // Valid transfer (15 units)
  const transfer = await request("/warehouses/transfers", "POST", {
    from_warehouse_id: wh1.body.data.id,
    to_warehouse_id: wh2.body.data.id,
    product_id: productId,
    quantity: 15,
    note: "Restock showroom"
  });
  assert.equal(transfer.response.status, 201);

  const wh1Stock = await request(`/warehouses/${wh1.body.data.id}/stock`, "GET");
  const wh2Stock = await request(`/warehouses/${wh2.body.data.id}/stock`, "GET");
  assert.equal(wh1Stock.body.data[0].quantity, 25);
  assert.equal(wh2Stock.body.data[0].quantity, 15);

  // Append-only trigger blocks deleting transfers
  assert.throws(() => {
    db.run("DELETE FROM warehouse_transfers WHERE id = ?", [transfer.body.data.id]);
  }, /append-only/i);

  // Product units / multiple barcodes
  const carton = await request("/warehouses/units", "POST", {
    product_id: productId,
    unit_name: "Carton (12)",
    barcode: "WH-CTN-001",
    conversion_factor: 12,
    sale_price: 550
  });
  assert.equal(carton.response.status, 201);
  assert.equal(carton.body.data.sale_price_cents, 55000);

  const units = await request(`/warehouses/units/${productId}`, "GET");
  assert.equal(units.response.status, 200);
  assert.equal(units.body.data.length, 1);
});
