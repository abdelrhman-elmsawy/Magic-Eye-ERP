"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-finops-"));
process.env.DB_FILE = path.join(directory, "finops.db");
process.env.JWT_SECRET = "finops-test-secret-32-chars-minimum";
process.env.ADMIN_USER = "ops-admin";
process.env.ADMIN_PASS = "OpsPass12345";
process.env.NODE_ENV = "test";

const db = require("../db");
const { migrateAssetsChecksExpenses } = require("../migrations/assetsChecksExpenses");

const app = express();
app.use(express.json());
app.use("/api/finance-ops", require("../routes/financeOpsRoutes"));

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

test("Phase 10: fixed assets depreciation cap, checks transitions, and operational expenses", async () => {
  migrateAssetsChecksExpenses(db);
  const marker = db.get("SELECT name FROM app_migrations WHERE name = 'assets_checks_expenses_v1'");
  assert.equal(marker?.name, "assets_checks_expenses_v1");

  // Fixed asset with cost 120000, salvage 20000, life 10 months -> monthly 10000
  const asset = await request("/finance-ops/assets", "POST", {
    asset_code: "AST-001",
    name_ar: "طابعة ليزر",
    name_en: "Laser Printer",
    purchase_date: "2026-01-01",
    cost_cents: 120000,
    salvage_cents: 20000,
    useful_life_months: 10
  });
  assert.equal(asset.response.status, 201);

  const d1 = await request(`/finance-ops/assets/${asset.body.data.id}/depreciate`, "POST", { period_date: "2026-01-31" });
  assert.equal(d1.response.status, 201);
  assert.equal(d1.body.data.entry.amount_cents, 10000);

  // Over-depreciate caps at remaining 90000 and marks fully_depreciated
  const d2 = await request(`/finance-ops/assets/${asset.body.data.id}/depreciate`, "POST", { period_date: "2026-02-28", amount_cents: 999999 });
  assert.equal(d2.response.status, 201);
  assert.equal(d2.body.data.entry.amount_cents, 90000);
  assert.equal(d2.body.data.asset.status, "fully_depreciated");

  // Append-only trigger blocks deleting depreciation entries
  assert.throws(() => {
    db.run("DELETE FROM asset_depreciation_entries WHERE id = ?", [d1.body.data.entry.id]);
  }, /append-only/i);

  // Check register transitions
  const chk = await request("/finance-ops/checks", "POST", {
    check_number: "CHK-9001",
    direction: "receivable",
    bank_name: "NBE",
    party_type: "customer",
    party_name: "Delta Co",
    due_date: "2026-03-01",
    amount_cents: 75000
  });
  assert.equal(chk.response.status, 201);

  const dep = await request(`/finance-ops/checks/${chk.body.data.id}/status`, "POST", { status: "deposited" });
  assert.equal(dep.response.status, 200);
  const clr = await request(`/finance-ops/checks/${chk.body.data.id}/status`, "POST", { status: "cleared" });
  assert.equal(clr.response.status, 200);
  const bad = await request(`/finance-ops/checks/${chk.body.data.id}/status`, "POST", { status: "bounced" });
  assert.equal(bad.response.status, 409);

  // Operational expense draft -> posted
  const exp = await request("/finance-ops/expenses", "POST", {
    category: "utilities",
    expense_date: "2026-01-20",
    amount_cents: 25000,
    description: "Electricity bill"
  });
  assert.equal(exp.response.status, 201);
  const postedExp = await request(`/finance-ops/expenses/${exp.body.data.id}/post`, "POST", {});
  assert.equal(postedExp.response.status, 200);
  assert.equal(postedExp.body.data.status, "posted");
});
