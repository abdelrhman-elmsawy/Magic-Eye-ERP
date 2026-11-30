const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(
  path.join(os.tmpdir(), "magic-eye-sales-visibility-")
);
process.env.DB_FILE = path.join(directory, "sales-visibility.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "sales-visibility-admin";
process.env.ADMIN_PASS = "SalesVisibilityPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const adminUser = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);
const staffId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, 'staff', 1, 1)",
  ["sales-visibility-staff", "not-used-by-this-test"]
).lastInsertRowid;

function makeToken(userId) {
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

const adminToken = makeToken(adminUser.id);
const staffToken = makeToken(staffId);
const productId = db.run(
  "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, ?, ?, ?, ?, 1)",
  ["Visibility Test Product", 50, 30, 5, 0]
).lastInsertRowid;

db.run(
  "INSERT INTO sales (product_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, branch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)",
  [productId, "Visibility Test Product", "Cash", 1, 50, 50, 20, adminUser.id]
);

const app = express();
app.use(express.json());
app.use("/api/sales", require("../routes/salesRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/sales`;
});

test("staff can load sales without receiving confidential profit fields", async () => {
  const response = await fetch(baseUrl, {
    headers: { authorization: `Bearer ${staffToken}` }
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.ok(body.data.length > 0);
  assert.equal(Object.hasOwn(body.data[0], "profit"), false);
});

test("authorized administrators retain access to sales profit", async () => {
  const response = await fetch(baseUrl, {
    headers: { authorization: `Bearer ${adminToken}` }
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data[0].profit, 20);
});

test("staff sale response does not disclose calculated profit", async () => {
  const response = await fetch(`${baseUrl}/sell`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${staffToken}`
    },
    body: JSON.stringify({
      id: productId,
      quantity: 1,
      customer_name: "Cash"
    })
  });
  const body = await response.json();

  assert.equal(response.status, 200, JSON.stringify(body));
  assert.equal(body.success, true);
  assert.equal(Object.hasOwn(body, "profit"), false);

  const saved = db.get(
    "SELECT profit FROM sales WHERE id=?",
    [body.saleId]
  );
  assert.equal(saved.profit, 20);
});

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
