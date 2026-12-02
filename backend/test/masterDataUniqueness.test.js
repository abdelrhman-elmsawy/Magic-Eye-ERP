"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-master-data-"));
process.env.DB_FILE = path.join(directory, "master-data.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "master-data-admin";
process.env.ADMIN_PASS = "MasterDataPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const adminUser = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);
const token = jwt.sign(
  { id: adminUser.id, token_version: Number(adminUser.token_version || 0) },
  process.env.JWT_SECRET,
  { algorithm: "HS256", expiresIn: "1h" }
);

const app = express();
app.use(express.json());
app.use("/api/products", require("../routes/productRoutes"));
app.use("/api/customers", require("../routes/customerRoutes"));
app.use("/api/suppliers", require("../routes/supplierRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api";
});

async function request(pathname, method, body) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      authorization: "Bearer " + token,
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { response, body: await response.json() };
}

function productPayload(name, barcode) {
  return {
    name,
    barcode,
    category: "Test",
    price: 20,
    cost_price: 10,
    quantity: 5,
    min_quantity: 1
  };
}

test("concurrent product creation cannot create duplicate case-insensitive names", async () => {
  const attempts = await Promise.all([
    request("/products", "POST", productPayload("Atomic Product Name", "ATOMIC-P-001")),
    request("/products", "POST", productPayload("atomic product name", "ATOMIC-P-002"))
  ]);

  assert.deepEqual(
    attempts.map((item) => item.response.status).sort(),
    [200, 400]
  );
  assert.equal(
    db.get("SELECT COUNT(*) AS count FROM products WHERE LOWER(name)=LOWER(?) AND branch_id=1", ["Atomic Product Name"]).count,
    1
  );
});

test("concurrent product creation cannot create duplicate barcodes", async () => {
  const attempts = await Promise.all([
    request("/products", "POST", productPayload("Barcode Product One", "SHARED-BARCODE")),
    request("/products", "POST", productPayload("Barcode Product Two", "SHARED-BARCODE"))
  ]);

  assert.deepEqual(
    attempts.map((item) => item.response.status).sort(),
    [200, 400]
  );
  assert.equal(
    db.get("SELECT COUNT(*) AS count FROM products WHERE barcode=? AND branch_id=1", ["SHARED-BARCODE"]).count,
    1
  );
});

test("concurrent product updates cannot create duplicate names", async () => {
  const first = await request("/products", "POST", productPayload("Update Product One", "UPDATE-P-001"));
  const second = await request("/products", "POST", productPayload("Update Product Two", "UPDATE-P-002"));
  assert.equal(first.response.status, 200);
  assert.equal(second.response.status, 200);

  const firstId = first.body.productId;
  const secondId = second.body.productId;
  const attempts = await Promise.all([
    request("/products/" + firstId, "PUT", productPayload("Shared Updated Product", "UPDATE-P-001")),
    request("/products/" + secondId, "PUT", productPayload("Shared Updated Product", "UPDATE-P-002"))
  ]);

  assert.deepEqual(
    attempts.map((item) => item.response.status).sort(),
    [200, 400]
  );
  assert.equal(
    db.get("SELECT COUNT(*) AS count FROM products WHERE LOWER(name)=LOWER(?) AND branch_id=1", ["Shared Updated Product"]).count,
    1
  );
});

test("concurrent customer creation cannot assign one phone number twice in a branch", async () => {
  const attempts = await Promise.all([
    request("/customers", "POST", { name: "Customer One", phone: "01012345678", address: "" }),
    request("/customers", "POST", { name: "Customer Two", phone: "01012345678", address: "" })
  ]);

  assert.deepEqual(
    attempts.map((item) => item.response.status).sort(),
    [200, 400]
  );
  assert.equal(
    db.get("SELECT COUNT(*) AS count FROM customers WHERE phone=? AND branch_id=1", ["01012345678"]).count,
    1
  );
});

test("concurrent supplier creation cannot assign one phone number twice in a branch", async () => {
  const attempts = await Promise.all([
    request("/suppliers", "POST", { name: "Supplier One", phone: "01098765432", company: "", address: "" }),
    request("/suppliers", "POST", { name: "Supplier Two", phone: "01098765432", company: "", address: "" })
  ]);

  assert.deepEqual(
    attempts.map((item) => item.response.status).sort(),
    [200, 400]
  );
  assert.equal(
    db.get("SELECT COUNT(*) AS count FROM suppliers WHERE phone=? AND branch_id=1", ["01098765432"]).count,
    1
  );
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
