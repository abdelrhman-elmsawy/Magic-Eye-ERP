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

  const openingEntry = db.get(
    "SELECT amount, paid_before, paid_after, remaining_after, entry_type, branch_id, created_by_username FROM installment_payments WHERE installment_id=?",
    [body.installmentId]
  );
  assert.deepEqual(openingEntry, {
    amount: 20,
    paid_before: 0,
    paid_after: 20,
    remaining_after: 100.5,
    entry_type: "opening",
    branch_id: 1,
    created_by_username: "installment-test-admin"
  });
});

test("records subsequent payments and serves a branch-scoped payment history", async () => {
  const created = await fetch(baseUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      customer_name: "History Customer",
      product_name: "History Product",
      total: 300,
      paid: 0,
      months: 3
    })
  });
  const createdBody = await created.json();
  assert.equal(created.status, 200, JSON.stringify(createdBody));

  const paid = await fetch(baseUrl + "/" + createdBody.installmentId + "/pay", {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ amount: 50 })
  });
  const paidBody = await paid.json();
  assert.equal(paid.status, 200, JSON.stringify(paidBody));
  assert.equal(paidBody.paid, 50);
  assert.equal(paidBody.remaining, 250);

  const historyResponse = await fetch(
    baseUrl + "/" + createdBody.installmentId + "/payments",
    { headers: { authorization: `Bearer ${token}` } }
  );
  const history = await historyResponse.json();
  assert.equal(historyResponse.status, 200, JSON.stringify(history));
  assert.equal(history.pagination.total, 1);
  assert.equal(history.summary.currentPaid, 50);
  assert.equal(history.summary.recordedPaid, 50);
  assert.equal(history.summary.unrecordedPaid, 0);
  assert.equal(history.summary.historyMismatch, false);
  const crossBranch = await fetch(
    baseUrl + "/" + createdBody.installmentId + "/payments",
    {
      headers: {
        authorization: `Bearer ${token}`,
        "x-branch-id": "2"
      }
    }
  );
  assert.equal(crossBranch.status, 403);

  assert.deepEqual(
    {
      amount: history.data[0].amount,
      paid_before: history.data[0].paid_before,
      paid_after: history.data[0].paid_after,
      remaining_after: history.data[0].remaining_after,
      entry_type: history.data[0].entry_type,
      created_by_username: history.data[0].created_by_username
    },
    {
      amount: 50,
      paid_before: 0,
      paid_after: 50,
      remaining_after: 250,
      entry_type: "payment",
      created_by_username: "installment-test-admin"
    }
  );
});

test("does not invent ledger rows for legacy paid balances", async () => {
  const legacyId = db.run(
    "INSERT INTO installments (customer_name, product_name, total, paid, remaining, months, branch_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ["Legacy History Customer", "Legacy History Product", 100, 30, 70, 2, 1]
  ).lastInsertRowid;

  const response = await fetch(baseUrl + "/" + legacyId + "/payments", {
    headers: { authorization: `Bearer ${token}` }
  });
  const body = await response.json();

  assert.equal(response.status, 200, JSON.stringify(body));
  assert.deepEqual(body.data, []);
  assert.equal(body.summary.currentPaid, 30);
  assert.equal(body.summary.recordedPaid, 0);
  assert.equal(body.summary.unrecordedPaid, 30);
  assert.equal(body.summary.historyMismatch, false);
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

test("rejects a missing or cross-branch customer without creating an installment", async () => {
  const before = db.get("SELECT COUNT(*) AS count FROM installments").count;
  const response = await fetch(baseUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      customer_id: 999999,
      customer_name: "Missing Linked Customer",
      product_name: "Linked Contract Product",
      total: 100,
      paid: 0,
      months: 2
    })
  });

  const body = await response.json();
  assert.equal(response.status, 404, JSON.stringify(body));
  assert.equal(body.success, false);
  assert.match(body.message, /customer not found/i);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM installments").count, before);
});

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
