"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-route-isolation-"));
process.env.DB_FILE = path.join(directory, "route-isolation.db");
process.env.APP_DATA_DIR = path.join(directory, "application-data");
process.env.JWT_SECRET = "route-isolation-test-secret-with-at-least-32-characters";
process.env.ADMIN_USER = "route-isolation-bootstrap";
process.env.ADMIN_PASS = "RouteIsolationPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const admin = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);

db.run(
  "INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'ROUTE-2', 'Route Branch 2', 1, 0)"
);

const product = db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 120, 70, 8, 1, 2)",
  ["Isolated Branch Product"]
);
const customer = db.run(
  "INSERT INTO customers (name, phone, address, branch_id) VALUES (?, '', '', 2)",
  ["Isolated Branch Customer"]
);
const supplier = db.run(
  "INSERT INTO suppliers (name, phone, company, address, branch_id) VALUES (?, '', '', '', 2)",
  ["Isolated Branch Supplier"]
);
const sale = db.run(
  "INSERT INTO sales (product_id, customer_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, branch_id) VALUES (?, ?, ?, ?, 1, 120, 120, 50, ?, 2)",
  [product.lastInsertRowid, customer.lastInsertRowid, "Isolated Branch Product", "Isolated Branch Customer", admin.id]
);
const purchase = db.run(
  "INSERT INTO purchases (supplier_id, product_id, product_name, supplier_name, quantity, unit_price, total, branch_id) VALUES (?, ?, ?, ?, 1, 70, 70, 2)",
  [supplier.lastInsertRowid, product.lastInsertRowid, "Isolated Branch Product", "Isolated Branch Supplier"]
);
const installment = db.run(
  "INSERT INTO installments (customer_id, customer_name, phone, product_name, total, paid, remaining, months, branch_id) VALUES (?, ?, '', ?, 100, 0, 100, 1, 2)",
  [customer.lastInsertRowid, "Isolated Branch Customer", "Isolated Branch Product"]
);
const staff = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, 'unused', 'staff', 2, 1)",
  ["isolated_branch_staff"]
);
const branchOneCustomer = db.run(
  "INSERT INTO customers (name, phone, address, branch_id) VALUES ('Nested Branch One Customer', '', '', 1)"
);
const branchOneSupplier = db.run(
  "INSERT INTO suppliers (name, phone, company, address, branch_id) VALUES ('Nested Branch One Supplier', '', '', '', 1)"
);
// Simulate legacy cross-branch links that predate relationship guards.
// Restore the guards immediately after inserting the disposable fixtures.
db.exec([
  "DROP TRIGGER IF EXISTS trg_sales_branch_links_insert",
  "DROP TRIGGER IF EXISTS trg_purchases_branch_links_insert",
  "DROP TRIGGER IF EXISTS trg_installments_branch_links_insert"
].join(";"));
db.run(
  "INSERT INTO sales (product_id, customer_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, branch_id) VALUES (?, ?, 'Isolated Branch Product', 'Nested Branch One Customer', 1, 120, 120, 50, ?, 2)",
  [product.lastInsertRowid, branchOneCustomer.lastInsertRowid, admin.id]
);
db.run(
  "INSERT INTO installments (customer_id, customer_name, phone, product_name, total, paid, remaining, months, branch_id) VALUES (?, 'Nested Branch One Customer', '', 'Isolated Branch Product', 100, 0, 100, 1, 2)",
  [branchOneCustomer.lastInsertRowid]
);
db.run(
  "INSERT INTO purchases (supplier_id, product_id, product_name, supplier_name, quantity, unit_price, total, branch_id) VALUES (?, ?, 'Isolated Branch Product', 'Nested Branch One Supplier', 1, 70, 70, 2)",
  [branchOneSupplier.lastInsertRowid, product.lastInsertRowid]
);
require("../migrations/branchFoundation").migrateBranchFoundation(db.raw);

const token = jwt.sign(
  { id: admin.id, token_version: Number(admin.token_version || 0) },
  process.env.JWT_SECRET,
  { algorithm: "HS256", expiresIn: "1h" }
);

const app = express();
app.use(express.json());
app.use("/api/products", require("../routes/productRoutes"));
app.use("/api/customers", require("../routes/customerRoutes"));
app.use("/api/suppliers", require("../routes/supplierRoutes"));
app.use("/api/sales", require("../routes/salesRoutes"));
app.use("/api/purchases", require("../routes/purchaseRoutes"));
app.use("/api/installments", require("../routes/installmentRoutes"));
app.use("/api/users", require("../routes/userRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port;
});

async function request(route, method = "GET", body) {
  const response = await fetch(baseUrl + route, {
    method,
    headers: {
      authorization: "Bearer " + token,
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { response, body: await response.json() };
}

test("detail, update, and delete operations cannot cross branch boundaries", async () => {
  const productId = Number(product.lastInsertRowid);
  const customerId = Number(customer.lastInsertRowid);
  const supplierId = Number(supplier.lastInsertRowid);
  const staffId = Number(staff.lastInsertRowid);

  assert.equal((await request("/api/products/" + productId)).response.status, 404);
  assert.equal((await request("/api/products/" + productId, "PUT", {
    name: "Attempted cross-branch edit", price: 130, cost_price: 80, min_quantity: 1
  })).response.status, 404);
  assert.equal((await request("/api/products/" + productId, "DELETE")).response.status, 404);

  assert.equal((await request("/api/customers/" + customerId)).response.status, 404);
  assert.equal((await request("/api/customers/" + customerId, "PUT", {
    name: "Attempted cross-branch customer edit", phone: "", address: ""
  })).response.status, 404);
  assert.equal((await request("/api/customers/" + customerId, "DELETE")).response.status, 404);

  assert.equal((await request("/api/suppliers/" + supplierId)).response.status, 404);
  assert.equal((await request("/api/suppliers/" + supplierId, "PUT", {
    name: "Attempted cross-branch supplier edit", phone: "", company: "", address: ""
  })).response.status, 404);
  assert.equal((await request("/api/suppliers/" + supplierId, "DELETE")).response.status, 404);

  assert.equal((await request("/api/sales/" + sale.lastInsertRowid, "DELETE")).response.status, 404);
  assert.equal((await request("/api/purchases/" + purchase.lastInsertRowid, "DELETE")).response.status, 404);
  assert.equal((await request("/api/installments/" + installment.lastInsertRowid, "DELETE")).response.status, 404);
  assert.equal((await request("/api/installments/" + installment.lastInsertRowid + "/pay", "PUT", {
    amount: 10
  })).response.status, 404);

  assert.equal((await request("/api/users/" + staffId, "PUT", {
    role: "staff", branch_id: 1, is_active: 1
  })).response.status, 404);
  assert.equal((await request("/api/users/" + staffId + "/password", "PUT", {
    password: "AnotherStrongPassword123"
  })).response.status, 404);
  assert.equal((await request("/api/users/" + staffId, "DELETE")).response.status, 404);

  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 8);
  assert.ok(db.get("SELECT id FROM customers WHERE id=?", [customerId]));
  assert.ok(db.get("SELECT id FROM suppliers WHERE id=?", [supplierId]));
  assert.ok(db.get("SELECT id FROM sales WHERE id=?", [sale.lastInsertRowid]));
  assert.ok(db.get("SELECT id FROM purchases WHERE id=?", [purchase.lastInsertRowid]));
  assert.ok(db.get("SELECT id FROM installments WHERE id=?", [installment.lastInsertRowid]));
  assert.equal(db.get("SELECT branch_id FROM users WHERE id=?", [staffId]).branch_id, 2);
});

test("nested customer and supplier histories never disclose records from another branch", async () => {
  const customerDetail = await request("/api/customers/" + branchOneCustomer.lastInsertRowid);
  assert.equal(customerDetail.response.status, 200);
  assert.deepEqual(customerDetail.body.data.sales, []);
  assert.deepEqual(customerDetail.body.data.installments, []);

  const supplierDetail = await request("/api/suppliers/" + branchOneSupplier.lastInsertRowid);
  assert.equal(supplierDetail.response.status, 200);
  assert.deepEqual(supplierDetail.body.data.purchases, []);
});

test("customer and supplier deletion preserve records with dependent history", async () => {
  const localCustomer = db.run(
    "INSERT INTO customers (name, phone, address, branch_id) VALUES ('Protected Customer', '', '', 1)"
  );
  const localSupplier = db.run(
    "INSERT INTO suppliers (name, phone, company, address, branch_id) VALUES ('Protected Supplier', '', '', '', 1)"
  );
  const localProduct = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Protected Product', 50, 20, 3, 1, 1)"
  );
  db.run(
    "INSERT INTO sales (product_id, customer_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, branch_id) VALUES (?, ?, 'Protected Product', 'Protected Customer', 1, 50, 50, 30, ?, 1)",
    [localProduct.lastInsertRowid, localCustomer.lastInsertRowid, admin.id]
  );
  db.run(
    "INSERT INTO purchases (supplier_id, product_id, product_name, supplier_name, quantity, unit_price, total, branch_id) VALUES (?, ?, 'Protected Product', 'Protected Supplier', 1, 20, 20, 1)",
    [localSupplier.lastInsertRowid, localProduct.lastInsertRowid]
  );

  const customerDelete = await request("/api/customers/" + localCustomer.lastInsertRowid, "DELETE");
  assert.equal(customerDelete.response.status, 400);
  assert.ok(db.get("SELECT id FROM customers WHERE id=?", [localCustomer.lastInsertRowid]));

  const supplierDelete = await request("/api/suppliers/" + localSupplier.lastInsertRowid, "DELETE");
  assert.equal(supplierDelete.response.status, 400);
  assert.ok(db.get("SELECT id FROM suppliers WHERE id=?", [localSupplier.lastInsertRowid]));
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
