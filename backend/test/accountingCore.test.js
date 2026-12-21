"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-accounting-core-"));
process.env.DB_FILE = path.join(directory, "accounting.db");
process.env.JWT_SECRET = "accounting-core-test-secret-32-chars-min";
process.env.ADMIN_USER = "acct-admin";
process.env.ADMIN_PASS = "AcctPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const { migrateAccountingCore } = require("../migrations/accountingCore");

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
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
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

test("accounting_core_v1 migration is idempotent and seeds default bilingual COA", () => {
  const before = db.get("SELECT COUNT(*) AS total FROM accounting_accounts").total;
  assert.ok(before >= 20, "Default Chart of Accounts should be seeded");

  migrateAccountingCore(db);
  const after = db.get("SELECT COUNT(*) AS total FROM accounting_accounts").total;
  assert.equal(after, before);

  const marker = db.get("SELECT name FROM app_migrations WHERE name = 'accounting_core_v1'");
  assert.equal(marker?.name, "accounting_core_v1");
});

test("RBAC restricts accounting reads and mutations properly", async () => {
  const cashierToken = makeToken("acct-cashier", "cashier", 1);
  const accountantToken = makeToken("acct-accountant", "accountant", 1);

  const cashierRead = await request("/accounting/accounts", "GET", undefined, { token: cashierToken });
  assert.equal(cashierRead.response.status, 403);

  const accountantRead = await request("/accounting/accounts", "GET", undefined, { token: accountantToken });
  assert.equal(accountantRead.response.status, 200);
  assert.ok(Array.isArray(accountantRead.body.data));

  const accountantCreate = await request(
    "/accounting/accounts",
    "POST",
    { code: "5999", name_ar: "مصروف اختبار", name_en: "Test Expense", account_type: "expense" },
    { token: accountantToken }
  );
  assert.equal(accountantCreate.response.status, 403);
});

test("custom accounts can be created and updated with duplicate code protection", async () => {
  const assetsParent = db.get("SELECT id FROM accounting_accounts WHERE code = '5000'");
  const createRes = await request("/accounting/accounts", "POST", {
    code: "5600",
    name_ar: "تسويق وإعلان",
    name_en: "Marketing & Advertising",
    account_type: "expense",
    parent_id: assetsParent.id
  });
  assert.equal(createRes.response.status, 201);
  assert.equal(createRes.body.data.code, "5600");
  assert.equal(createRes.body.data.normal_balance, "debit");

  const dupRes = await request("/accounting/accounts", "POST", {
    code: "5600",
    name_ar: "مكرر",
    name_en: "Duplicate",
    account_type: "expense"
  });
  assert.equal(dupRes.response.status, 409);

  const updateRes = await request(`/accounting/accounts/${createRes.body.data.id}`, "PUT", {
    name_ar: "تسويق رقمي",
    name_en: "Digital Marketing"
  });
  assert.equal(updateRes.response.status, 200);
  assert.equal(updateRes.body.data.name_en, "Digital Marketing");
});

test("journal entry lifecycle enforces balance, immutability, reversal, and branch scoping", async () => {
  const cash = db.get("SELECT id FROM accounting_accounts WHERE code = '1100'");
  const salesRev = db.get("SELECT id FROM accounting_accounts WHERE code = '4100'");
  const assetsHeader = db.get("SELECT id FROM accounting_accounts WHERE code = '1000'");

  // Reject unbalanced entry
  const unbalanced = await request("/accounting/journals", "POST", {
    entry_date: "2026-12-21",
    description: "Unbalanced test",
    lines: [
      { account_id: cash.id, debit: 100, credit: 0 },
      { account_id: salesRev.id, debit: 0, credit: 90 }
    ]
  });
  assert.equal(unbalanced.response.status, 400);

  // Reject non-postable header account
  const headerPost = await request("/accounting/journals", "POST", {
    entry_date: "2026-12-21",
    description: "Header test",
    lines: [
      { account_id: assetsHeader.id, debit: 100, credit: 0 },
      { account_id: salesRev.id, debit: 0, credit: 100 }
    ]
  });
  assert.equal(headerPost.response.status, 400);

  // Create balanced draft entry with decimal precision (19.99 + 0.01 = 20.00)
  const draftRes = await request("/accounting/journals", "POST", {
    entry_date: "2026-12-21",
    description: "Manual cash sale adjustment",
    lines: [
      { account_id: cash.id, debit: 19.99, credit: 0, line_memo: "Cash received" },
      { account_id: cash.id, debit: 0.01, credit: 0, line_memo: "Rounding" },
      { account_id: salesRev.id, debit: 0, credit: 20.0, line_memo: "Revenue" }
    ]
  });
  assert.equal(draftRes.response.status, 201);
  assert.equal(draftRes.body.data.status, "draft");
  assert.equal(draftRes.body.data.total_debit_cents, 2000);
  assert.equal(draftRes.body.data.total_credit_cents, 2000);
  assert.equal(draftRes.body.data.is_balanced, true);

  const entryId = draftRes.body.data.id;

  // Post the entry
  const postRes = await request(`/accounting/journals/${entryId}/post`, "POST");
  assert.equal(postRes.response.status, 200);
  assert.equal(postRes.body.data.status, "posted");

  // Double-post blocked
  const doublePost = await request(`/accounting/journals/${entryId}/post`, "POST");
  assert.equal(doublePost.response.status, 409);

  // SQLite triggers block deleting or mutating posted entry/lines
  assert.throws(() => {
    db.run("DELETE FROM journal_entries WHERE id = ?", [entryId]);
  }, /cannot be deleted/i);

  assert.throws(() => {
    db.run("DELETE FROM journal_lines WHERE entry_id = ?", [entryId]);
  }, /Cannot delete lines/i);

  // Local admin cannot switch to another branch via x-branch-id (403)
  const branch2 = db.run("INSERT INTO branches (name, code, is_active) VALUES ('Branch Two', 'BR2-ACCT', 1)").lastInsertRowid;
  const crossBranchAdmin = await request(
    `/accounting/journals/${entryId}/reverse`,
    "POST",
    { reason: "Wrong branch" },
    { branchId: branch2 }
  );
  assert.equal(crossBranchAdmin.response.status, 403);

  // Owner switching to Branch 2 receives 404 for Branch 1's entry
  const ownerToken = makeToken("acct-owner", "owner", 1);
  const crossBranchOwner = await request(
    `/accounting/journals/${entryId}/reverse`,
    "POST",
    { reason: "Wrong branch" },
    { token: ownerToken, branchId: branch2 }
  );
  assert.equal(crossBranchOwner.response.status, 404);

  // Reverse requires reason
  const missingReason = await request(`/accounting/journals/${entryId}/reverse`, "POST", {});
  assert.equal(missingReason.response.status, 400);

  // Valid reversal creates balanced mirrored entry
  const revRes = await request(`/accounting/journals/${entryId}/reverse`, "POST", {
    reason: "Entered twice",
    entry_date: "2026-12-21"
  });
  assert.equal(revRes.response.status, 201);
  assert.equal(revRes.body.data.original.status, "reversed");
  assert.equal(revRes.body.data.reversal.status, "posted");
  assert.equal(revRes.body.data.reversal.total_debit_cents, 2000);
  assert.equal(revRes.body.data.reversal.total_credit_cents, 2000);

  // Double reverse blocked
  const doubleRev = await request(`/accounting/journals/${entryId}/reverse`, "POST", { reason: "Again" });
  assert.equal(doubleRev.response.status, 409);
});
