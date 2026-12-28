"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-phase1-hardening-"));
process.env.DB_FILE = path.join(directory, "phase1.db");
process.env.APP_DATA_DIR = path.join(directory, "app-data");
process.env.JWT_SECRET = "phase1-hardening-test-secret-32-chars-min";
process.env.ADMIN_USER = "p1-admin";
process.env.ADMIN_PASS = "Phase1AdminPass123!";
process.env.NODE_ENV = "test";

const bcrypt = require("bcryptjs");
const db = require("../db");

const ownerPass = "OwnerSecret123!";
const ownerId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, 'owner', 1, 1)",
  ["p1-owner", bcrypt.hashSync(ownerPass, 10)]
).lastInsertRowid;

db.run(
  "INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'BR-2', 'Branch Two', 1, 0)"
);

// Branch 1 vs Branch 2 master records
const b1Prod = db.run(
  "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('B1 Item', 'B1-001', 100, 50, 20, 2, 1)"
).lastInsertRowid;
const b2Prod = db.run(
  "INSERT INTO products (name, barcode, price, cost_price, quantity, min_quantity, branch_id) VALUES ('B2 Item', 'B2-001', 200, 80, 15, 2, 2)"
).lastInsertRowid;
const b2Customer = db.run(
  "INSERT INTO customers (name, phone, address, branch_id) VALUES ('B2 Customer', '01000000002', 'Alex', 2)"
).lastInsertRowid;

const ownerToken = jwt.sign(
  { id: ownerId, token_version: 0 },
  process.env.JWT_SECRET,
  { algorithm: "HS256", expiresIn: "1h" }
);

const app = express();
app.use(express.json({ limit: "4mb" }));
app.use("/api/documents", require("../routes/commercialDocumentRoutes"));
app.use("/api/subledgers", require("../routes/subledgerRoutes"));
app.use("/api/finance-ops", require("../routes/financeOpsRoutes"));
app.use("/api/manufacturing", require("../routes/manufacturingRoutes"));
app.use("/api/warehouses", require("../routes/warehouseRoutes"));
app.use("/api/system", require("../routes/systemRoutes"));
app.use("/api/saas", require("../routes/saasRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});

async function apiReq(pathname, method = "GET", body, branchId = 1) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      authorization: "Bearer " + ownerToken,
      "X-Branch-Id": String(branchId),
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { response, body: parsed };
}

test("Phase 1 IDOR hardening blocks cross-branch product, customer, and account links", async () => {
  // Commercial document referencing Branch 2 customer or product from Branch 1 -> 404
  const badCustDoc = await apiReq("/documents", "POST", {
    doc_type: "sale_quote",
    party_type: "customer",
    party_id: b2Customer,
    lines: [{ product_id: b1Prod, description: "B1 Item", quantity: 1, unit_price_cents: 10000 }]
  }, 1);
  assert.equal(badCustDoc.response.status, 404);

  const badProdDoc = await apiReq("/documents", "POST", {
    doc_type: "sale_quote",
    party_type: "customer",
    lines: [{ product_id: b2Prod, description: "B2 Item", quantity: 1, unit_price_cents: 20000 }]
  }, 1);
  assert.equal(badProdDoc.response.status, 404);

  // Subledger referencing Branch 2 customer from Branch 1 -> 404
  const badSubledger = await apiReq(`/subledgers/profiles/customer/${b2Customer}`, "PUT", {
    credit_limit_cents: 50000
  }, 1);
  assert.equal(badSubledger.response.status, 404);

  // Check referencing Branch 2 customer from Branch 1 -> 404
  const badCheck = await apiReq("/finance-ops/checks", "POST", {
    check_number: "CHK-CROSS-1",
    direction: "receivable",
    party_type: "customer",
    party_id: b2Customer,
    due_date: "2026-06-01",
    amount_cents: 10000
  }, 1);
  assert.equal(badCheck.response.status, 404);

  // Expense referencing non-existent account_id -> 404
  const badExpense = await apiReq("/finance-ops/expenses", "POST", {
    category: "ops",
    amount_cents: 5000,
    account_id: 999999
  }, 1);
  assert.equal(badExpense.response.status, 404);

  // Manufacturing BOM referencing Branch 2 component from Branch 1 -> 404
  const badBom = await apiReq("/manufacturing/boms", "POST", {
    bom_code: "BOM-CROSS-1",
    name_ar: "وصفة مخالفة",
    name_en: "Cross BOM",
    finished_product_id: b1Prod,
    output_quantity: 1,
    components: [{ component_product_id: b2Prod, quantity_required: 1, unit_cost_cents: 100 }]
  }, 1);
  assert.equal(badBom.response.status, 404);

  // Warehouse product units lookup for Branch 2 product from Branch 1 -> 404
  const badUnits = await apiReq(`/warehouses/units/${b2Prod}`, "GET", undefined, 1);
  assert.equal(badUnits.response.status, 404);
});

test("Phase 1 encrypted backup removes plaintext copy, lists .db.enc, blocks traversal, and stages verified restore", async () => {
  process.env.BACKUP_ENCRYPTION_KEY = "phase1-encryption-key-at-least-32-chars!";
  try {
    const created = await apiReq("/system/backup", "POST", {});
    assert.equal(created.response.status, 200);
    assert.equal(created.body.encrypted, true);
    assert.ok(created.body.file.endsWith(".db.enc"));

    const plaintextFile = created.body.file.replace(/\.enc$/, "");
    assert.equal(
      fs.existsSync(path.join(db.backupDirectory, plaintextFile)),
      false,
      "plaintext backup snapshot must be removed after encryption succeeds"
    );
    assert.equal(
      fs.existsSync(path.join(db.backupDirectory, created.body.file)),
      true
    );

    const listed = await apiReq("/system/backups", "GET");
    assert.equal(listed.response.status, 200);
    const match = listed.body.data.find((entry) => entry.name === created.body.file);
    assert.ok(match, "encrypted backup must appear in /api/system/backups");
    assert.equal(match.encrypted, true);

    // Path traversal rejected
    const traversal = await apiReq("/system/backups/..%2Fphase1.db/download", "GET");
    assert.equal(traversal.response.status, 404);

    // Valid download succeeds
    const dl = await apiReq(`/system/backups/${encodeURIComponent(created.body.file)}/download`, "GET");
    assert.equal(dl.response.status, 200);

    // Wrong owner password rejected for restore
    const badPassRestore = await apiReq("/system/backups/restore", "POST", {
      filename: created.body.file,
      password: "WrongPassword123!"
    });
    assert.equal(badPassRestore.response.status, 401);

    // Valid encrypted backup restore stages restore-pending.db cleanly
    const staged = await apiReq("/system/backups/restore", "POST", {
      filename: created.body.file,
      password: ownerPass
    });
    assert.equal(staged.response.status, 200);
    assert.equal(staged.body.staged, true);
    assert.equal(fs.existsSync(path.join(path.dirname(db.dbPath), "restore-pending.db")), true);
  } finally {
    delete process.env.BACKUP_ENCRYPTION_KEY;
  }
});

test("LoginPage imports getHomePage, applyTheme clears light class, and Desktop Billing never returns 401", async () => {
  const loginSrc = fs.readFileSync(path.join(__dirname, "../../src/pages/LoginPage.js"), "utf8");
  assert.match(loginSrc, /import\s*\{[^}]*getHomePage[^}]*\}\s*from\s*["']\.\.\/utils\/permissions["']/);

  const reportsSrc = fs.readFileSync(path.join(__dirname, "../../src/components/Reports.js"), "utf8");
  assert.match(reportsSrc, /canAccess\(role,\s*["']accounting["']\)/);

  const themeSrc = fs.readFileSync(path.join(__dirname, "../../src/utils/theme.js"), "utf8");
  assert.match(themeSrc, /classList\.toggle\(["']light["'],\s*!isDark\)/);

  // Desktop Billing overview must return 200 (mode: "desktop"), never 401 logout!
  const desktopBilling = await apiReq("/saas/billing/overview", "GET");
  assert.equal(desktopBilling.response.status, 200);
  assert.equal(desktopBilling.body.mode, "desktop");
  assert.equal(desktopBilling.body.data.desktopLicense.status, "standalone");
  assert.ok(Array.isArray(desktopBilling.body.data.plans) && desktopBilling.body.data.plans.length === 3);

  // Local offline Ed25519 license activation works end-to-end
  const crypto = require("node:crypto");
  const { signLicensePayload } = require("../saas/licenseService");
  const keys = crypto.generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" }
  });
  const token = signLicensePayload(
    {
      v: 1,
      leaseId: "lease-desktop-1",
      tenantId: "t-1",
      tenantSlug: "demo",
      companyName: "Demo Shop",
      planCode: "business",
      modules: ["*"],
      machineId: "WIN-TEST-01",
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
      graceUntil: new Date(Date.now() + 37 * 86400000).toISOString()
    },
    keys.privateKey
  );
  const act = await apiReq("/saas/license/activate-local", "POST", {
    token,
    publicKey: keys.publicKey
  });
  assert.equal(act.response.status, 200);
  assert.equal(act.body.data.valid, true);
  assert.equal(act.body.data.status, "valid");

  const afterAct = await apiReq("/saas/billing/overview", "GET");
  assert.equal(afterAct.response.status, 200);
  assert.equal(afterAct.body.data.desktopLicense.status, "valid");
  assert.equal(afterAct.body.data.desktopLicense.payload.planCode, "business");
});
