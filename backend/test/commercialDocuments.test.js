"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-commdocs-"));
process.env.DB_FILE = path.join(directory, "commdocs.db");
process.env.JWT_SECRET = "commdocs-test-secret-32-chars-minimum";
process.env.ADMIN_USER = "doc-admin";
process.env.ADMIN_PASS = "DocPass12345";
process.env.NODE_ENV = "test";

const db = require("../db");
const { migrateCommercialDocuments } = require("../migrations/commercialDocuments");

const app = express();
app.use(express.json());
app.use("/api/documents", require("../routes/commercialDocumentRoutes"));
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

test("Phase 8: commercial documents lifecycle (quote -> order -> invoice), stock delta, returns, and immutability", async () => {
  migrateCommercialDocuments(db);
  const marker = db.get("SELECT name FROM app_migrations WHERE name = 'commercial_documents_v1'");
  assert.equal(marker?.name, "commercial_documents_v1");

  const productId = db.run(
    "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Desk Lamp', 'DOC-P-001', 100, 60, 50, 5, 1)"
  ).lastInsertRowid;

  const wh = await request("/warehouses", "POST", { code: "WH-DOC", name_ar: "مخزن المبيعات", name_en: "Sales WH", is_default: true });
  assert.equal(wh.response.status, 201);
  const warehouseId = wh.body.data.id;

  await request("/warehouses/stock/assign", "POST", { warehouse_id: warehouseId, product_id: productId, quantity: 20 });

  // Create quote with line discount & tax
  const quote = await request("/documents", "POST", {
    doc_type: "sale_quote",
    party_type: "customer",
    party_name: "Acme Corp",
    warehouse_id: warehouseId,
    lines: [
      { product_id: productId, description: "Desk Lamp", quantity: 3, unit_price_cents: 10000, discount_cents: 2000, tax_cents: 2800 }
    ]
  });
  assert.equal(quote.response.status, 201);
  assert.equal(quote.body.data.subtotal_cents, 30000);
  assert.equal(quote.body.data.discount_cents, 2000);
  assert.equal(quote.body.data.tax_cents, 2800);
  assert.equal(quote.body.data.total_cents, 30800);

  // Convert quote -> order -> invoice
  const order = await request(`/documents/${quote.body.data.id}/convert`, "POST", {});
  assert.equal(order.response.status, 201);
  assert.equal(order.body.data.doc_type, "sale_order");
  assert.equal(order.body.data.source_document_id, quote.body.data.id);

  const invoice = await request(`/documents/${order.body.data.id}/convert`, "POST", {});
  assert.equal(invoice.response.status, 201);
  assert.equal(invoice.body.data.doc_type, "sale_invoice");

  // Post invoice -> deducts 3 units from warehouse_stock
  const posted = await request(`/documents/${invoice.body.data.id}/post`, "POST", {});
  assert.equal(posted.response.status, 200);
  assert.equal(posted.body.data.status, "posted");

  const whStockAfterSale = await request(`/warehouses/${warehouseId}/stock`, "GET");
  assert.equal(whStockAfterSale.body.data[0].quantity, 17);

  // Posted document & its lines cannot be deleted
  assert.throws(() => {
    db.run("DELETE FROM commercial_documents WHERE id = ?", [invoice.body.data.id]);
  }, /cannot be deleted/i);

  assert.throws(() => {
    db.run("DELETE FROM commercial_document_lines WHERE document_id = ?", [invoice.body.data.id]);
  }, /locked commercial document/i);

  // Sale return adds 1 unit back
  const ret = await request("/documents", "POST", {
    doc_type: "sale_return",
    party_type: "customer",
    party_name: "Acme Corp",
    warehouse_id: warehouseId,
    lines: [
      { product_id: productId, description: "Desk Lamp Return", quantity: 1, unit_price_cents: 10000 }
    ]
  });
  const postedRet = await request(`/documents/${ret.body.data.id}/post`, "POST", {});
  assert.equal(postedRet.response.status, 200);

  const whStockAfterReturn = await request(`/warehouses/${warehouseId}/stock`, "GET");
  assert.equal(whStockAfterReturn.body.data[0].quantity, 18);
});
