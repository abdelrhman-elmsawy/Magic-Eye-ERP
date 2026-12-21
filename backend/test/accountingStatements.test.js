"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-accounting-statements-"));
process.env.DB_FILE = path.join(directory, "statements.db");
process.env.JWT_SECRET = "accounting-statements-test-secret-32-chars";
process.env.ADMIN_USER = "stmt-admin";
process.env.ADMIN_PASS = "StmtPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const app = express();
app.use(express.json());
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

test("Phase 5: ledger, trial balance, income statement, and balance sheet stay balanced and ignore drafts", async () => {
  const cash = db.get("SELECT id FROM accounting_accounts WHERE code = '1100'");
  const capital = db.get("SELECT id FROM accounting_accounts WHERE code = '3100'");
  const salesRev = db.get("SELECT id FROM accounting_accounts WHERE code = '4100'");
  const rent = db.get("SELECT id FROM accounting_accounts WHERE code = '5300'");

  // 1) Capital contribution: Debit Cash 1000, Credit Capital 1000 on 2026-12-01 (posted)
  const je1 = await request("/accounting/journals", "POST", {
    entry_date: "2026-12-01",
    description: "Owner capital",
    lines: [
      { account_id: cash.id, debit: 1000, credit: 0 },
      { account_id: capital.id, debit: 0, credit: 1000 }
    ]
  });
  assert.equal(je1.response.status, 201);
  assert.equal((await request(`/accounting/journals/${je1.body.data.id}/post`, "POST")).response.status, 200);

  // 2) Cash sale: Debit Cash 350.50, Credit Revenue 350.50 on 2026-12-10 (posted)
  const je2 = await request("/accounting/journals", "POST", {
    entry_date: "2026-12-10",
    description: "Cash revenue",
    lines: [
      { account_id: cash.id, debit: 350.5, credit: 0 },
      { account_id: salesRev.id, debit: 0, credit: 350.5 }
    ]
  });
  assert.equal((await request(`/accounting/journals/${je2.body.data.id}/post`, "POST")).response.status, 200);

  // 3) Rent expense: Debit Rent 120.25, Credit Cash 120.25 on 2026-12-15 (posted)
  const je3 = await request("/accounting/journals", "POST", {
    entry_date: "2026-12-15",
    description: "December rent",
    lines: [
      { account_id: rent.id, debit: 120.25, credit: 0 },
      { account_id: cash.id, debit: 0, credit: 120.25 }
    ]
  });
  assert.equal((await request(`/accounting/journals/${je3.body.data.id}/post`, "POST")).response.status, 200);

  // 4) Draft entry MUST be excluded from all statements
  const draft = await request("/accounting/journals", "POST", {
    entry_date: "2026-12-20",
    description: "Unposted draft",
    lines: [
      { account_id: cash.id, debit: 9999, credit: 0 },
      { account_id: salesRev.id, debit: 0, credit: 9999 }
    ]
  });
  assert.equal(draft.response.status, 201);

  // General ledger for Cash from 2026-12-10..2026-12-20
  const ledger = await request(`/accounting/ledger?accountId=${cash.id}&from=2026-12-10&to=2026-12-20`, "GET");
  assert.equal(ledger.response.status, 200);
  assert.equal(ledger.body.data.opening_balance_cents, 100000);
  assert.equal(ledger.body.data.closing_balance_cents, 123025); // 1000 + 350.50 - 120.25
  assert.equal(ledger.body.data.lines.length, 2);

  // Trial Balance
  const tb = await request("/accounting/trial-balance", "GET");
  assert.equal(tb.response.status, 200);
  assert.equal(tb.body.data.is_balanced, true);
  assert.equal(tb.body.data.total_debit_cents, 147075);
  assert.equal(tb.body.data.total_credit_cents, 147075);

  // Income Statement
  const is = await request("/accounting/income-statement?from=2026-12-01&to=2026-12-31", "GET");
  assert.equal(is.response.status, 200);
  assert.equal(is.body.data.total_revenue_cents, 35050);
  assert.equal(is.body.data.total_expense_cents, 12025);
  assert.equal(is.body.data.net_income_cents, 23025);

  // Balance Sheet (Assets = 1230.25, Equity = 1000 + Current Earnings 230.25 = 1230.25)
  const bs = await request("/accounting/balance-sheet?asOf=2026-12-31", "GET");
  assert.equal(bs.response.status, 200);
  assert.equal(bs.body.data.is_balanced, true);
  assert.equal(bs.body.data.total_assets_cents, 123025);
  assert.equal(bs.body.data.current_earnings_cents, 23025);
  assert.equal(bs.body.data.total_liabilities_and_equity_cents, 123025);
});
