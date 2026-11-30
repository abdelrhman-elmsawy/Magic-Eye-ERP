const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(
  path.join(os.tmpdir(), "magic-eye-purchase-visibility-")
);
process.env.DB_FILE = path.join(directory, "purchase-visibility.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "purchase-visibility-admin";
process.env.ADMIN_PASS = "PurchaseVisibilityPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const adminUser = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);

function createUser(username, role) {
  return db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, ?, 1, 1)",
    [username, "not-used-by-this-test", role]
  ).lastInsertRowid;
}

const staffId = createUser("purchase-visibility-staff", "staff");
const cashierId = createUser("purchase-visibility-cashier", "cashier");
const accountantId = createUser("purchase-visibility-accountant", "accountant");
const managerId = createUser("purchase-visibility-manager", "manager");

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

const tokens = {
  admin: tokenFor(adminUser.id),
  staff: tokenFor(staffId),
  cashier: tokenFor(cashierId),
  accountant: tokenFor(accountantId),
  manager: tokenFor(managerId)
};

const productId = db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity) VALUES (?, ?, ?, ?, ?)",
  ["Purchase Visibility Product", 120, 70, 5, 0]
).lastInsertRowid;
const supplierId = db.run(
  "INSERT INTO suppliers (name, phone, company, address) VALUES (?, ?, ?, ?)",
  ["Purchase Visibility Supplier", "01000000000", "Visibility Trading", "Test Address"]
).lastInsertRowid;

db.run(
  `INSERT INTO purchases
    (supplier_id, supplier_name, product_id, product_name, quantity, unit_price, total,
     previous_price, previous_cost_price, applied_price, applied_cost_price, created_product)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [supplierId, "Purchase Visibility Supplier", productId, "Purchase Visibility Product", 2, 70, 140, 60, 35, 80, 45, 0]
);

const app = express();
app.use("/api/purchases", require("../routes/purchaseRoutes"));
app.use("/api/suppliers", require("../routes/supplierRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

async function get(pathname, token) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    headers: { authorization: `Bearer ${token}` }
  });
  return { response, body: await response.json() };
}

for (const role of ["staff", "cashier", "accountant"]) {
  test(`${role} purchase list omits unit and aggregate costs`, async () => {
    const { response, body } = await get("/purchases", tokens[role]);
    assert.equal(response.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.length, 1);
    assert.equal(body.data[0].product_name, "Purchase Visibility Product");
    assert.equal(body.data[0].quantity, 2);
    for (const field of ["unit_price", "total", "cost_price", "price", "purchase_price", "subtotal", "amount", "profit", "previous_price", "previous_cost_price", "applied_price", "applied_cost_price", "created_product"]) {
      assert.equal(Object.hasOwn(body.data[0], field), false, field);
    }
  });

  test(`${role} supplier profile omits purchase costs and total spend`, async () => {
    const { response, body } = await get(`/suppliers/${supplierId}`, tokens[role]);
    assert.equal(response.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.purchases.length, 1);
    assert.equal(body.data.purchases[0].quantity, 2);
    for (const field of ["unit_price", "total", "cost_price", "price", "purchase_price", "subtotal", "amount", "profit", "previous_price", "previous_cost_price", "applied_price", "applied_cost_price", "created_product"]) {
      assert.equal(Object.hasOwn(body.data.purchases[0], field), false, field);
    }
    assert.equal(Object.hasOwn(body.data.stats, "total"), false);
    assert.equal(body.data.stats.qty, 2);
  });
}

for (const role of ["admin", "manager"]) {
  test(`${role} retains authorized purchase cost visibility`, async () => {
    const { response, body } = await get("/purchases", tokens[role]);
    assert.equal(response.status, 200);
    assert.equal(body.data[0].unit_price, 70);
    assert.equal(body.data[0].total, 140);
  });

  test(`${role} retains authorized supplier cost visibility`, async () => {
    const { response, body } = await get(`/suppliers/${supplierId}`, tokens[role]);
    assert.equal(response.status, 200);
    assert.equal(body.data.purchases[0].unit_price, 70);
    assert.equal(body.data.purchases[0].total, 140);
    assert.equal(body.data.stats.total, 140);
  });
}

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
