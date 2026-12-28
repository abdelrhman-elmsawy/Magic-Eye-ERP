"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");

const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-saas-e2e-"));
process.env.SAAS_MODE = "true";
process.env.SAAS_DATA_DIR = rootDir;
process.env.SAAS_CONTROL_DB_FILE = path.join(rootDir, "control-plane.db");
process.env.SAAS_TENANTS_DIR = path.join(rootDir, "tenants");
process.env.DB_FILE = path.join(rootDir, "default-unused.db");
process.env.JWT_SECRET = "saas-e2e-test-jwt-secret-with-at-least-32-chars";
process.env.PAYMOB_HMAC_SECRET = "paymob-test-hmac-secret-key";
process.env.PADDLE_WEBHOOK_SECRET = "paddle-test-webhook-secret-key";
process.env.LEMONSQUEEZY_WEBHOOK_SECRET = "lemonsqueezy-test-webhook-secret";
process.env.PLATFORM_ADMIN_EMAIL = "owner@magiceye-erp.com";
process.env.PLATFORM_ADMIN_USER = "platform_owner";
process.env.PLATFORM_ADMIN_PASS = "PlatformOwnerPass123!";
process.env.SAAS_BILLING_SANDBOX = "true";
process.env.NODE_ENV = "test";

const { getControlPlaneDb, resetControlPlaneSingleton } = require("../saas/controlPlaneDb");
const { closeAllTenantDbs } = require("../saas/tenantDbManager");
const { resolveTenantContextMiddleware } = require("../saas/tenantContext");
const { apiRateLimit } = require("../middleware/rateLimit");
const { computePaymobHmac } = require("../saas/payments/paymobAdapter");
const { resolveSigningKeys } = require("../saas/licenseService");
const { verifyLicenseLease } = require("../../desktop/licenseVerifier");
const db = require("../db");

const app = express();
app.use(apiRateLimit);
app.use(
  express.json({
    limit: "4mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    }
  })
);
app.use(resolveTenantContextMiddleware);
app.use("/api/saas", require("../routes/saasRoutes"));
app.use("/api/auth", require("../routes/authRoutes"));
app.use("/api/branches", require("../routes/branchRoutes"));
app.use("/api/products", require("../routes/productRoutes"));
app.use("/api/manufacturing", require("../routes/manufacturingRoutes"));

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
  closeAllTenantDbs();
  resetControlPlaneSingleton();
  if (db.defaultDb?.raw?.open) db.defaultDb.raw.close();
  fs.rmSync(rootDir, { recursive: true, force: true });
});

async function apiReq(pathname, method = "GET", body, headers = {}) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...headers
    },
    ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) })
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { response, body: parsed };
}

test("Database-per-Tenant SaaS enforces complete physical isolation, plan limits, and read-only expiry", async () => {
  // 1. Catalog returns Starter, Business, Enterprise plans
  const plansRes = await apiReq("/saas/plans");
  assert.equal(plansRes.response.status, 200);
  assert.deepEqual(plansRes.body.data.map((p) => p.code), ["starter", "business", "enterprise"]);

  // 2. Tenant Alpha signs up on Starter (clean-slate empty COA)
  const alphaSignup = await apiReq("/saas/signup", "POST", {
    companyName: "Alpha Retail",
    slug: "alpha-retail",
    ownerEmail: "alpha@example.com",
    ownerUsername: "alpha_owner",
    ownerPassword: "AlphaPassword123",
    currency: "EGP",
    planCode: "starter",
    coaMode: "empty"
  });
  assert.equal(alphaSignup.response.status, 201);
  assert.equal(alphaSignup.body.seededAccounts, 0);
  assert.equal(fs.existsSync(path.join(rootDir, "tenants", "alpha-retail.db")), true);

  // 3. Tenant Beta signs up on Business (standard COA)
  const betaSignup = await apiReq("/saas/signup", "POST", {
    companyName: "Beta Trading",
    slug: "beta-trading",
    ownerEmail: "beta@example.com",
    ownerUsername: "beta_owner",
    ownerPassword: "BetaPassword123",
    currency: "USD",
    planCode: "business",
    coaMode: "standard"
  });
  assert.equal(betaSignup.response.status, 201);
  assert.equal(betaSignup.body.seededAccounts, 23);
  assert.equal(fs.existsSync(path.join(rootDir, "tenants", "beta-trading.db")), true);

  const alphaAuth = { authorization: `Bearer ${alphaSignup.body.token}` };
  const betaAuth = { authorization: `Bearer ${betaSignup.body.token}` };

  // 4. Alpha creates a product; Beta MUST see 0 products (physical DB isolation!)
  const addProd = await apiReq("/products", "POST", {
    name: "Alpha Secret Laptop",
    barcode: "ALPHA-001",
    price: 25000,
    cost_price: 20000,
    quantity: 5,
    min_quantity: 1
  }, alphaAuth);
  assert.equal(addProd.response.status, 200);
  assert.equal(addProd.body.success, true);

  const betaProducts = await apiReq("/products", "GET", undefined, betaAuth);
  assert.equal(betaProducts.response.status, 200);
  assert.equal(betaProducts.body.data.length, 0);

  // 5. Cross-tenant header spoofing is ignored (JWT tenant_id is authoritative)
  const spoofAttempt = await apiReq("/products", "GET", undefined, {
    ...betaAuth,
    "X-Tenant-Slug": "alpha-retail"
  });
  assert.equal(spoofAttempt.response.status, 200);
  assert.equal(spoofAttempt.body.data.length, 0);

  // 6. Starter plan module gating blocks Manufacturing (402 PLAN_UPGRADE_REQUIRED)
  const deniedModule = await apiReq("/manufacturing/boms", "GET", undefined, alphaAuth);
  assert.equal(deniedModule.response.status, 402);
  assert.equal(deniedModule.body.code, "PLAN_UPGRADE_REQUIRED");

  // 7. Starter plan max_branches=1 blocks adding a 2nd branch (402 PLAN_QUOTA_EXCEEDED)
  const secondBranch = await apiReq("/branches", "POST", {
    code: "BR2",
    name: "Second Branch"
  }, alphaAuth);
  assert.equal(secondBranch.response.status, 402);
  assert.equal(secondBranch.body.code, "PLAN_QUOTA_EXCEEDED");

  // 8. Expired subscription past grace enters READ-ONLY (GET succeeds, POST returns 402)
  const cp = getControlPlaneDb();
  cp.run(
    "UPDATE saas_subscriptions SET status = 'trialing', trial_ends_at = '2020-01-01T00:00:00.000Z', grace_until = '2020-01-08T00:00:00.000Z' WHERE tenant_id = ?",
    [alphaSignup.body.tenant.id]
  );
  const readStillWorks = await apiReq("/products", "GET", undefined, alphaAuth);
  assert.equal(readStillWorks.response.status, 200);
  assert.equal(readStillWorks.body.data.length, 1);

  const writeBlocked = await apiReq("/products", "POST", {
    name: "Blocked During Expiry",
    price: 10,
    cost_price: 5,
    quantity: 1,
    min_quantity: 0
  }, alphaAuth);
  assert.equal(writeBlocked.response.status, 402);
  assert.equal(writeBlocked.body.code, "SUBSCRIPTION_READ_ONLY");
});

test("Paymob (HMAC-SHA512), Paddle (HMAC-SHA256), and Lemon Squeezy webhooks verify signatures and stay idempotent", async () => {
  const signup = await apiReq("/saas/signup", "POST", {
    companyName: "Cairo Electronics",
    slug: "cairo-elec",
    ownerEmail: "cairo@example.com",
    ownerUsername: "cairo_owner",
    ownerPassword: "CairoPassword123",
    currency: "EGP",
    planCode: "starter"
  });
  assert.equal(signup.response.status, 201);
  const authHeader = { authorization: `Bearer ${signup.body.token}` };

  // Create Paymob EGP checkout for Business monthly
  const paymobCheckout = await apiReq("/saas/billing/checkout", "POST", {
    planCode: "business",
    provider: "paymob",
    billingCycle: "monthly",
    currency: "EGP"
  }, authHeader);
  assert.equal(paymobCheckout.response.status, 201);
  const invoiceNumber = paymobCheckout.body.data.invoice.invoice_number;
  assert.equal(paymobCheckout.body.data.invoice.amount_cents, 79900);

  const paymobTx = {
    id: 881234,
    amount_cents: 79900,
    created_at: "2026-12-28T10:00:00",
    currency: "EGP",
    error_occured: false,
    has_parent_transaction: false,
    integration_id: 12345,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: { id: 9911, merchant_order_id: invoiceNumber },
    owner: 551,
    pending: false,
    source_data: { pan: "2346", sub_type: "MasterCard", type: "card" },
    success: true
  };

  // Forged HMAC rejected with 401
  const badPaymob = await apiReq("/saas/webhooks/paymob?hmac=deadbeef", "POST", { obj: paymobTx });
  assert.equal(badPaymob.response.status, 401);

  // Valid Paymob HMAC activates Business plan
  const validHmac = computePaymobHmac(paymobTx, process.env.PAYMOB_HMAC_SECRET);
  const okPaymob = await apiReq(`/saas/webhooks/paymob?hmac=${validHmac}`, "POST", { obj: paymobTx });
  assert.equal(okPaymob.response.status, 200);
  assert.equal(okPaymob.body.data.processed, true);

  // Replay of same Paymob webhook is idempotent (duplicate: true)
  const replayPaymob = await apiReq(`/saas/webhooks/paymob?hmac=${validHmac}`, "POST", { obj: paymobTx });
  assert.equal(replayPaymob.response.status, 200);
  assert.equal(replayPaymob.body.data.duplicate, true);

  // Verify billing overview reflects active Business plan & paid invoice
  const overview = await apiReq("/saas/billing/overview", "GET", undefined, authHeader);
  assert.equal(overview.response.status, 200);
  assert.equal(overview.body.data.subscription.status, "active");
  assert.equal(overview.body.data.subscription.plan_code, "business");
  assert.equal(overview.body.data.invoices[0].status, "paid");

  // Paddle global webhook signature verification
  const paddleCheckout = await apiReq("/saas/billing/checkout", "POST", {
    planCode: "enterprise",
    provider: "paddle",
    billingCycle: "yearly",
    currency: "USD"
  }, authHeader);
  assert.equal(paddleCheckout.response.status, 201);
  const paddleInv = paddleCheckout.body.data.invoice.invoice_number;

  const paddleBody = JSON.stringify({
    event_id: "evt_paddle_001",
    event_type: "transaction.completed",
    data: {
      id: "txn_001",
      customer_id: "ctm_001",
      subscription_id: "sub_001",
      currency_code: "USD",
      details: { totals: { total: 56600 } },
      custom_data: {
        tenant_id: signup.body.tenant.id,
        invoice_number: paddleInv,
        plan_code: "enterprise",
        billing_cycle: "yearly"
      }
    }
  });
  const ts = Math.floor(Date.now() / 1000);
  const paddleH1 = crypto
    .createHmac("sha256", process.env.PADDLE_WEBHOOK_SECRET)
    .update(`${ts}:${paddleBody}`)
    .digest("hex");

  const badPaddle = await apiReq("/saas/webhooks/paddle", "POST", paddleBody, {
    "paddle-signature": `ts=${ts};h1=0000`
  });
  assert.equal(badPaddle.response.status, 401);

  const okPaddle = await apiReq("/saas/webhooks/paddle", "POST", paddleBody, {
    "paddle-signature": `ts=${ts};h1=${paddleH1}`
  });
  assert.equal(okPaddle.response.status, 200);
  assert.equal(okPaddle.body.data.processed, true);

  // Lemon Squeezy webhook signature verification
  const lsBody = JSON.stringify({
    meta: {
      event_name: "subscription_payment_success",
      webhook_id: "ls_evt_001",
      custom_data: { tenant_id: signup.body.tenant.id, plan_code: "enterprise", billing_cycle: "monthly" }
    },
    data: { id: "ord_123", attributes: { total: 5900, currency: "USD" } }
  });
  const lsSig = crypto
    .createHmac("sha256", process.env.LEMONSQUEEZY_WEBHOOK_SECRET)
    .update(lsBody)
    .digest("hex");

  const badLs = await apiReq("/saas/webhooks/lemonsqueezy", "POST", lsBody, { "x-signature": "invalid" });
  assert.equal(badLs.response.status, 401);

  const okLs = await apiReq("/saas/webhooks/lemonsqueezy", "POST", lsBody, { "x-signature": lsSig });
  assert.equal(okLs.response.status, 200);
  assert.equal(okLs.body.data.processed, true);
});

test("Hybrid Desktop Ed25519 License Lease verifies offline, honors grace period, and detects tampering", async () => {
  const signup = await apiReq("/saas/signup", "POST", {
    companyName: "Hybrid POS Shop",
    slug: "hybrid-pos-shop",
    ownerEmail: "hybrid@example.com",
    ownerUsername: "hybrid_owner",
    ownerPassword: "HybridPassword123",
    planCode: "business"
  });
  assert.equal(signup.response.status, 201);
  const authHeader = { authorization: `Bearer ${signup.body.token}` };

  const issued = await apiReq("/saas/license/issue", "POST", {
    machineId: "WIN-POS-CAIRO-01",
    machineLabel: "Main Cashier Desk"
  }, authHeader);
  assert.equal(issued.response.status, 201);
  const { token, leaseId, expiresAt, graceUntil } = issued.body.data;
  const { publicKey } = resolveSigningKeys();

  // Valid offline check
  const checkValid = verifyLicenseLease(token, {
    publicKeyPem: publicKey,
    machineId: "WIN-POS-CAIRO-01",
    nowMs: Date.now()
  });
  assert.equal(checkValid.valid, true);
  assert.equal(checkValid.status, "valid");

  // Wrong machine rejected
  const checkWrongMachine = verifyLicenseLease(token, {
    publicKeyPem: publicKey,
    machineId: "OTHER-PC-99",
    nowMs: Date.now()
  });
  assert.equal(checkWrongMachine.valid, false);
  assert.equal(checkWrongMachine.status, "machine_mismatch");

  // Tampered payload rejected
  const parts = token.split(".");
  const tampered = `${parts[0]}.${parts[1].slice(0, -2)}AA.${parts[2]}`;
  const checkTampered = verifyLicenseLease(tampered, { publicKeyPem: publicKey });
  assert.equal(checkTampered.valid, false);
  assert.equal(checkTampered.status, "invalid");

  // Grace period check (1 day after expiresAt)
  const checkGrace = verifyLicenseLease(token, {
    publicKeyPem: publicKey,
    machineId: "WIN-POS-CAIRO-01",
    nowMs: Date.parse(expiresAt) + 86400000
  });
  assert.equal(checkGrace.valid, true);
  assert.equal(checkGrace.status, "grace_period");

  // Expired past grace enters read-only (never destroys data)
  const checkExpired = verifyLicenseLease(token, {
    publicKeyPem: publicKey,
    machineId: "WIN-POS-CAIRO-01",
    nowMs: Date.parse(graceUntil) + 86400000
  });
  assert.equal(checkExpired.valid, false);
  assert.equal(checkExpired.readOnly, true);
  assert.equal(checkExpired.status, "expired_read_only");

  // Revoke lease
  const revoked = await apiReq(`/saas/license/${leaseId}/revoke`, "POST", { reason: "Replaced PC" }, authHeader);
  assert.equal(revoked.response.status, 200);
  assert.ok(revoked.body.data.revoked_at);
});

test("Platform Super-Admin Console authenticates separately, computes MRR, activates manual Instapay, and suspends tenants", async () => {
  const login = await apiReq("/saas/platform/login", "POST", {
    email: process.env.PLATFORM_ADMIN_EMAIL,
    password: process.env.PLATFORM_ADMIN_PASS
  });
  assert.equal(login.response.status, 200);
  const platformAuth = { authorization: `Bearer ${login.body.token}` };

  const overview = await apiReq("/saas/platform/overview", "GET", undefined, platformAuth);
  assert.equal(overview.response.status, 200);
  assert.ok(overview.body.data.metrics.totalTenants >= 3);

  const targetTenant = overview.body.data.tenants.find((t) => t.slug === "alpha-retail");
  assert.ok(targetTenant);

  // Manual Instapay activation brings alpha-retail back to active Business plan
  const manualAct = await apiReq(`/saas/platform/tenants/${targetTenant.id}/activate`, "POST", {
    planCode: "business",
    billingCycle: "monthly",
    currency: "EGP",
    paymentMethod: "instapay_manual",
    referenceNote: "Instapay Ref #552211"
  }, platformAuth);
  assert.equal(manualAct.response.status, 200);
  assert.equal(manualAct.body.data.subscription.status, "active");
  assert.equal(manualAct.body.data.invoice.status, "paid");

  // Suspend tenant -> tenant login/requests return 403 TENANT_SUSPENDED
  const susp = await apiReq(`/saas/platform/tenants/${targetTenant.id}/status`, "POST", {
    status: "suspended"
  }, platformAuth);
  assert.equal(susp.response.status, 200);

  const suspendedLogin = await apiReq("/auth/login", "POST", {
    tenantSlug: "alpha-retail",
    username: "alpha_owner",
    password: "AlphaPassword123"
  });
  assert.equal(suspendedLogin.response.status, 403);
  assert.equal(suspendedLogin.body.code, "TENANT_SUSPENDED");
});
