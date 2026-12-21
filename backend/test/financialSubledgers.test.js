"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-subledgers-"));
process.env.DB_FILE = path.join(directory, "subledgers.db");
process.env.JWT_SECRET = "subledgers-test-secret-32-chars-minimum";
process.env.ADMIN_USER = "sub-admin";
process.env.ADMIN_PASS = "SubPass12345";
process.env.NODE_ENV = "test";

const db = require("../db");
const { migrateFinancialSubledgers } = require("../migrations/financialSubledgers");

const app = express();
app.use(express.json());
app.use("/api/subledgers", require("../routes/subledgerRoutes"));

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

test("Phase 9: party profiles, credit limits, append-only statements, and installment schedules", async () => {
  migrateFinancialSubledgers(db);
  const marker = db.get("SELECT name FROM app_migrations WHERE name = 'financial_subledgers_v1'");
  assert.equal(marker?.name, "financial_subledgers_v1");

  const customerId = 101;
  const profile = await request(`/subledgers/profiles/customer/${customerId}`, "PUT", {
    credit_limit_cents: 50000,
    opening_balance_cents: 10000,
    opening_balance_date: "2026-01-01",
    payment_terms_days: 30
  });
  assert.equal(profile.response.status, 200);
  assert.equal(profile.body.data.credit_limit_cents, 50000);

  // Opening balance entry (10,000)
  const ob = await request("/subledgers/entries", "POST", {
    party_type: "customer",
    party_id: customerId,
    entry_type: "opening_balance",
    entry_date: "2026-01-01",
    debit_cents: 10000,
    description: "Opening balance"
  });
  assert.equal(ob.response.status, 201);

  // Invoice exceeding credit limit (10,000 + 45,000 > 50,000) -> 409
  const over = await request("/subledgers/entries", "POST", {
    party_type: "customer",
    party_id: customerId,
    entry_type: "invoice",
    entry_date: "2026-01-10",
    debit_cents: 45000,
    description: "Over limit invoice"
  });
  assert.equal(over.response.status, 409);

  // Valid invoice (20,000)
  const inv = await request("/subledgers/entries", "POST", {
    party_type: "customer",
    party_id: customerId,
    entry_type: "invoice",
    entry_date: "2026-01-10",
    debit_cents: 20000,
    description: "Invoice #1"
  });
  assert.equal(inv.response.status, 201);

  // Dated installment schedule + partial payment
  const sched = await request("/subledgers/schedules", "POST", {
    party_type: "customer",
    party_id: customerId,
    due_date: "2025-12-01",
    amount_cents: 15000,
    note: "Installment 1"
  });
  assert.equal(sched.response.status, 201);

  const pay = await request(`/subledgers/schedules/${sched.body.data.id}/pay`, "POST", {
    amount_cents: 5000,
    payment_date: "2026-01-15"
  });
  assert.equal(pay.response.status, 200);
  assert.equal(pay.body.data.status, "partial");
  assert.equal(pay.body.data.paid_cents, 5000);

  // Statement running balance: 10000 + 20000 - 5000 = 25000
  const stmt = await request(`/subledgers/statement/customer/${customerId}`, "GET");
  assert.equal(stmt.response.status, 200);
  assert.equal(stmt.body.data.closing_balance_cents, 25000);
  assert.equal(stmt.body.data.overdue_installments.count, 1);
  assert.equal(stmt.body.data.overdue_installments.amount_cents, 10000);

  // Append-only trigger blocks deleting entries
  assert.throws(() => {
    db.run("DELETE FROM party_ledger_entries WHERE id = ?", [ob.body.data.id]);
  }, /append-only/i);
});
