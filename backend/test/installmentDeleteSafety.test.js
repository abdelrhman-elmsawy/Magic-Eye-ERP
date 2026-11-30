const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(
  path.join(os.tmpdir(), "magic-eye-installment-delete-")
);
process.env.DB_FILE = path.join(directory, "installment-delete.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "installment-delete-admin";
process.env.ADMIN_PASS = "InstallmentDeletePassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const admin = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);
const token = jwt.sign(
  {
    id: admin.id,
    token_version: Number(admin.token_version || 0)
  },
  process.env.JWT_SECRET,
  { algorithm: "HS256", expiresIn: "1h" }
);

function createInstallment({ total, paid, remaining, customerName }) {
  return db.run(
    "INSERT INTO installments (customer_name, product_name, total, paid, remaining, months, branch_id) VALUES (?, ?, ?, ?, ?, ?, 1)",
    [customerName, "Test Product", total, paid, remaining, 6]
  ).lastInsertRowid;
}

const paidId = createInstallment({
  total: 100,
  paid: 25,
  remaining: 75,
  customerName: "Paid Customer"
});
const unpaidId = createInstallment({
  total: 100,
  paid: 0,
  remaining: 100,
  customerName: "Unpaid Customer"
});
const inconsistentId = createInstallment({
  total: 100,
  paid: 0,
  remaining: 99,
  customerName: "Inconsistent Customer"
});

const app = express();
app.use(express.json());
app.use("/api/installments", require("../routes/installmentRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/installments`;
});

async function deleteInstallment(id) {
  return fetch(`${baseUrl}/${id}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` }
  });
}

test("refuses to hard-delete an installment with recorded payments", async () => {
  const response = await deleteInstallment(paidId);
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.equal(body.success, false);
  assert.ok(db.get("SELECT id FROM installments WHERE id=?", [paidId]));
});

test("still allows deletion of a contract with no payments", async () => {
  const response = await deleteInstallment(unpaidId);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(db.get("SELECT id FROM installments WHERE id=?", [unpaidId]), undefined);
});

test("refuses deletion when a zero-paid contract has an inconsistent remaining balance", async () => {
  const response = await deleteInstallment(inconsistentId);
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.equal(body.success, false);
  assert.ok(db.get("SELECT id FROM installments WHERE id=?", [inconsistentId]));
});

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
