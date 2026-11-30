const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(
  path.join(os.tmpdir(), "magic-eye-installment-create-")
);
const databasePath = path.join(directory, "installment-create.db");

process.env.DB_FILE = databasePath;
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "installment-test-admin";
process.env.ADMIN_PASS = "InstallmentTestPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const user = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);
const token = jwt.sign(
  {
    id: user.id,
    token_version: Number(user.token_version || 0)
  },
  process.env.JWT_SECRET,
  {
    algorithm: "HS256",
    expiresIn: "1h"
  }
);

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
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}/api/installments`;
});

test("creates an installment with correctly normalized monetary balances", async () => {
  const response = await fetch(baseUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      customer_name: "Test Customer",
      phone: "01000000000",
      product_name: "Test Product",
      total: 120.5,
      paid: 20,
      months: 4
    })
  });

  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.equal(body.success, true);

  const saved = db.get(
    "SELECT total, paid, remaining, months FROM installments WHERE id=?",
    [body.installmentId]
  );

  assert.deepEqual(saved, {
    total: 120.5,
    paid: 20,
    remaining: 100.5,
    months: 4
  });
});

test("rejects an initial payment larger than the contract total", async () => {
  const before = db.get("SELECT COUNT(*) AS count FROM installments").count;
  const response = await fetch(baseUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      customer_name: "Another Customer",
      product_name: "Another Product",
      total: 100,
      paid: 100.01,
      months: 3
    })
  });

  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.success, false);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM installments").count, before);
});

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
