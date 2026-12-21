"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-treasury-core-"));
process.env.DB_FILE = path.join(directory, "treasury.db");
process.env.JWT_SECRET = "treasury-core-test-secret-32-chars-min";
process.env.ADMIN_USER = "tr-admin";
process.env.ADMIN_PASS = "TreasuryPass123";
process.env.NODE_ENV = "test";

const db = require("../db");
const { migrateTreasuryCore } = require("../migrations/treasuryCore");

const app = express();
app.use(express.json());
app.use("/api/treasury", require("../routes/treasuryRoutes"));
app.use("/api/accounting", require("../routes/accountingRoutes"));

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
  try {
    db.close();
  } catch {}
  try {
    fs.rmSync(directory, { recursive: true, force: true });
  } catch {}
});

function makeToken(username, role, branchId = 1) {
  const userId = db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, 'unused-test-hash', ?, ?, 1)",
    [username, role, branchId]
  ).lastInsertRowid;
  const user = db.get("SELECT token_version FROM users WHERE id=?", [userId]);
  return jwt.sign(
    { id: userId, token_version: Number(user?.token_version || 0) },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

async function request(pathname, method, body, options = {}) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      authorization: "Bearer " + (options.token || adminToken),
      ...(options.branchId ? { "x-branch-id": String(options.branchId) } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { response, body: await response.json() };
}

test("treasury_core_v1 migration is idempotent and enforces RBAC", async () => {
  migrateTreasuryCore(db);
  const marker = db.get("SELECT name FROM app_migrations WHERE name = 'treasury_core_v1'");
  assert.equal(marker?.name, "treasury_core_v1");

  const cashierToken = makeToken("tr-cashier", "cashier", 1);
  const accountantToken = makeToken("tr-accountant", "accountant", 1);

  assert.equal((await request("/treasury/accounts", "GET", undefined, { token: cashierToken })).response.status, 403);
  assert.equal((await request("/treasury/accounts", "GET", undefined, { token: accountantToken })).response.status, 200);
  assert.equal(
    (await request("/treasury/accounts", "POST", { code: "CB-NO", name_ar: "خزنة", name_en: "Box", kind: "cashbox" }, { token: accountantToken })).response.status,
    403
  );
});

test("cashbox receipt, payment, overdraft guard, transfer, GL sync, and immutability work atomically", async () => {
  const capital = db.get("SELECT id FROM accounting_accounts WHERE code = '3100'");
  const rent = db.get("SELECT id FROM accounting_accounts WHERE code = '5300'");

  const cashboxRes = await request("/treasury/accounts", "POST", {
    code: "CB-MAIN",
    name_ar: "الخزنة الرئيسية",
    name_en: "Main Cashbox",
    kind: "cashbox"
  });
  assert.equal(cashboxRes.response.status, 201);
  const cashboxId = cashboxRes.body.data.id;

  const bankRes = await request("/treasury/accounts", "POST", {
    code: "BNK-NBE",
    name_ar: "البنك الأهلي",
    name_en: "National Bank",
    kind: "bank",
    bank_name: "NBE"
  });
  assert.equal(bankRes.response.status, 201);
  const bankId = bankRes.body.data.id;

  // Receipt 500.00 into cashbox (links to Capital)
  const receipt = await request("/treasury/movements", "POST", {
    treasury_account_id: cashboxId,
    movement_type: "receipt",
    counter_account_id: capital.id,
    amount: 500,
    entry_date: "2026-12-21",
    reference: "RCP-001"
  });
  assert.equal(receipt.response.status, 201);
  assert.equal(receipt.body.data.balance_after_cents, 50000);
  assert.ok(receipt.body.data.journal_entry_id);

  // Payment 125.50 from cashbox (links to Rent)
  const payment = await request("/treasury/movements", "POST", {
    treasury_account_id: cashboxId,
    movement_type: "payment",
    counter_account_id: rent.id,
    amount: 125.5,
    entry_date: "2026-12-21",
    reference: "PAY-001"
  });
  assert.equal(payment.response.status, 201);
  assert.equal(payment.body.data.balance_after_cents, 37450);

  // Reject overdraft payment (409)
  const overdraft = await request("/treasury/movements", "POST", {
    treasury_account_id: cashboxId,
    movement_type: "payment",
    counter_account_id: rent.id,
    amount: 999,
    entry_date: "2026-12-21"
  });
  assert.equal(overdraft.response.status, 409);

  // Transfer 200.00 from cashbox to bank
  const transfer = await request("/treasury/transfers", "POST", {
    from_account_id: cashboxId,
    to_account_id: bankId,
    amount: 200,
    entry_date: "2026-12-21",
    reference: "TRF-001"
  });
  assert.equal(transfer.response.status, 201);
  assert.equal(transfer.body.data.out_movement.balance_after_cents, 17450);
  assert.equal(transfer.body.data.in_movement.balance_after_cents, 20000);
  assert.ok(transfer.body.data.journal_entry_id);

  // Trial balance MUST remain balanced across all auto-linked GL entries
  const tb = await request("/accounting/trial-balance", "GET");
  assert.equal(tb.response.status, 200);
  assert.equal(tb.body.data.is_balanced, true);

  // Append-only trigger blocks deleting or updating treasury movements
  assert.throws(() => {
    db.run("DELETE FROM treasury_movements WHERE id = ?", [receipt.body.data.id]);
  }, /append-only/i);
  assert.throws(() => {
    db.run("UPDATE treasury_movements SET amount_cents = 1 WHERE id = ?", [receipt.body.data.id]);
  }, /append-only/i);
});
