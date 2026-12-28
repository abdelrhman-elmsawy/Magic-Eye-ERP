"use strict";

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const { apiRateLimit } = require("../middleware/rateLimit");

const { getControlPlaneDb, DEFAULT_SAAS_PLANS } = require("../saas/controlPlaneDb");
const db = require("../db");
const auth = require("../middleware/auth");
const { verifyLicenseLease } = require("../../desktop/licenseVerifier");
const {
  normalizeSlug,
  isValidTenantSlug,
  provisionTenantDatabase,
  getTenantDb,
  getTenantUsageCounts
} = require("../saas/tenantDbManager");
const {
  TRIAL_DAYS_DEFAULT,
  GRACE_DAYS_DEFAULT,
  computeEffectiveSubscriptionStatus,
  parsePlanModules,
  addDaysIso
} = require("../saas/subscriptionState");
const {
  verifyPaymobHmac,
  parsePaymobWebhook
} = require("../saas/payments/paymobAdapter");
const {
  verifyPaddleSignature,
  verifyLemonSqueezySignature,
  parsePaddleWebhook,
  parseLemonSqueezyWebhook
} = require("../saas/payments/paddleAdapter");
const {
  createCheckoutSession,
  processVerifiedWebhookEvent,
  activateManualSubscription
} = require("../saas/payments/billingService");
const {
  issueDesktopLease,
  revokeDesktopLease
} = require("../saas/licenseService");
const { isOwnerRole } = require("../utils/rolePolicy");

const router = express.Router();
router.use(apiRateLimit);

const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many requests. Try again shortly." }
});

const JWT_EXPIRES = process.env.JWT_EXPIRES || "24h";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[a-zA-Z0-9_]{3,30}$/;

function clean(v) {
  return String(v || "").trim();
}

function validPassword(p) {
  return typeof p === "string" && p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);
}

function getBearerOrCookie(req) {
  const header = req.headers?.authorization || "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return req.cookies?.token || null;
}

function requireTenantOwner(req, res, next) {
  const token = getBearerOrCookie(req);
  if (!token || !process.env.JWT_SECRET) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    if (!decoded?.tenant_id || !decoded?.id) {
      return res.status(401).json({ success: false, message: "SaaS tenant session required" });
    }
    const cp = getControlPlaneDb();
    const tenant = cp.get("SELECT * FROM saas_tenants WHERE id = ? LIMIT 1", [decoded.tenant_id]);
    if (!tenant || tenant.status === "suspended") {
      return res.status(403).json({ success: false, message: "Workspace unavailable or suspended" });
    }

    const tenantDb = getTenantDb(tenant);
    const user = tenantDb.get(
      "SELECT id, username, role, branch_id, is_active, token_version FROM users WHERE id = ? LIMIT 1",
      [decoded.id]
    );
    if (
      !user ||
      Number(user.is_active) !== 1 ||
      Number(user.token_version || 0) !== Number(decoded.token_version)
    ) {
      return res.status(401).json({ success: false, message: "Session revoked or invalid" });
    }
    if (!isOwnerRole(user.role)) {
      return res.status(403).json({
        success: false,
        message: "Only workspace owners can manage subscriptions and billing"
      });
    }

    req.saasTenant = tenant;
    req.saasUser = user;
    return next();
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired session" });
  }
}

function requirePlatformAdmin(req, res, next) {
  const token = getBearerOrCookie(req);
  if (!token || !process.env.JWT_SECRET) {
    return res.status(401).json({ success: false, message: "Platform admin authentication required" });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    if (decoded?.scope !== "platform_admin" || !decoded?.id) {
      return res.status(403).json({ success: false, message: "Platform admin privileges required" });
    }
    const cp = getControlPlaneDb();
    const admin = cp.get(
      "SELECT id, email, username, role, is_active, token_version FROM saas_platform_admins WHERE id = ? LIMIT 1",
      [decoded.id]
    );
    if (
      !admin ||
      Number(admin.is_active) !== 1 ||
      Number(admin.token_version || 0) !== Number(decoded.token_version)
    ) {
      return res.status(401).json({ success: false, message: "Platform admin session invalid" });
    }
    req.platformAdmin = admin;
    return next();
  } catch {
    return res.status(401).json({ success: false, message: "Invalid platform admin token" });
  }
}

/* ==========================================
   PUBLIC: PLANS CATALOG
========================================== */

router.get("/plans", publicLimiter, (req, res) => {
  try {
    const cp = getControlPlaneDb();
    const plans = cp
      .query("SELECT * FROM saas_plans WHERE is_active = 1 ORDER BY sort_order ASC")
      .map((p) => ({
        code: p.code,
        name_ar: p.name_ar,
        name_en: p.name_en,
        description_ar: p.description_ar,
        description_en: p.description_en,
        price_egp_monthly_cents: p.price_egp_monthly_cents,
        price_egp_yearly_cents: p.price_egp_yearly_cents,
        price_usd_monthly_cents: p.price_usd_monthly_cents,
        price_usd_yearly_cents: p.price_usd_yearly_cents,
        limits: {
          max_branches: p.max_branches,
          max_users: p.max_users,
          max_products: p.max_products,
          desktop_license_allowed: Number(p.desktop_license_allowed) === 1
        },
        modules: parsePlanModules(p)
      }));

    return res.json({
      success: true,
      trialDays: TRIAL_DAYS_DEFAULT,
      graceDays: GRACE_DAYS_DEFAULT,
      data: plans
    });
  } catch (err) {
    console.error("SAAS PLANS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load plans" });
  }
});

/* ==========================================
   PUBLIC: SELF-SERVICE SAAS SIGNUP (14-DAY TRIAL)
========================================== */

router.post("/signup", publicLimiter, async (req, res) => {
  try {
    const companyName = clean(req.body?.companyName);
    const ownerEmail = clean(req.body?.ownerEmail).toLowerCase();
    const ownerUsername = clean(req.body?.ownerUsername);
    const ownerPassword = typeof req.body?.ownerPassword === "string" ? req.body.ownerPassword : "";
    const phone = clean(req.body?.phone).slice(0, 40);
    const currency = clean(req.body?.currency || "EGP").toUpperCase().slice(0, 8) || "EGP";
    const language = req.body?.language === "en" ? "en" : "ar";
    const planCode = clean(req.body?.planCode || "business").toLowerCase();
    const coaMode = req.body?.coaMode === "standard" ? "standard" : "empty";
    const branchName = clean(req.body?.branchName) || (language === "ar" ? "الفرع الرئيسي" : "Main Branch");

    const requestedSlug = clean(req.body?.slug) || companyName;
    const slug = normalizeSlug(requestedSlug);

    if (companyName.length < 2 || companyName.length > 120) {
      return res.status(400).json({ success: false, message: "Company name must be 2-120 characters" });
    }
    if (!isValidTenantSlug(slug)) {
      return res.status(400).json({
        success: false,
        message: "Workspace slug must be 3-40 lowercase English letters, digits, or hyphens"
      });
    }
    if (!EMAIL_RE.test(ownerEmail)) {
      return res.status(400).json({ success: false, message: "Valid owner email is required" });
    }
    if (!USERNAME_RE.test(ownerUsername)) {
      return res.status(400).json({
        success: false,
        message: "Owner username must be 3-30 letters, numbers, or underscores"
      });
    }
    if (!validPassword(ownerPassword)) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters and include letters and numbers"
      });
    }

    const cp = getControlPlaneDb();
    const plan = cp.get("SELECT * FROM saas_plans WHERE code = ? AND is_active = 1 LIMIT 1", [planCode]);
    if (!plan) {
      return res.status(400).json({ success: false, message: "Invalid subscription plan" });
    }

    const dupSlug = cp.get("SELECT id FROM saas_tenants WHERE slug = ? LIMIT 1", [slug]);
    if (dupSlug) {
      return res.status(409).json({ success: false, message: "Workspace slug is already taken" });
    }
    const dupEmail = cp.get("SELECT id FROM saas_tenants WHERE owner_email = ? LIMIT 1", [ownerEmail]);
    if (dupEmail) {
      return res.status(409).json({ success: false, message: "An account with this email already exists" });
    }

    const tenantId = cp.generateId();
    const dbFilename = `${slug}.db`;
    const now = new Date();
    const trialEndsIso = addDaysIso(now, TRIAL_DAYS_DEFAULT);
    const graceUntilIso = addDaysIso(new Date(trialEndsIso), GRACE_DAYS_DEFAULT);

    const createControlTx = cp.transaction(() => {
      cp.run(
        `
        INSERT INTO saas_tenants (
          id, slug, company_name, owner_email, owner_username, phone,
          currency, language, db_filename, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
        `,
        [tenantId, slug, companyName, ownerEmail, ownerUsername, phone, currency, language, dbFilename]
      );

      cp.run(
        `
        INSERT INTO saas_subscriptions (
          tenant_id, plan_code, provider, billing_cycle, currency, amount_cents,
          status, trial_ends_at, current_period_start, current_period_end, grace_until
        ) VALUES (?, ?, 'trial', 'monthly', ?, 0, 'trialing', ?, ?, ?, ?)
        `,
        [tenantId, plan.code, currency, trialEndsIso, now.toISOString(), trialEndsIso, graceUntilIso]
      );

      return {
        tenant: cp.get("SELECT * FROM saas_tenants WHERE id = ?", [tenantId]),
        subscription: cp.get("SELECT * FROM saas_subscriptions WHERE tenant_id = ?", [tenantId])
      };
    });

    const { tenant, subscription } = createControlTx();

    let provisioned;
    try {
      provisioned = await provisionTenantDatabase(tenant, {
        ownerUsername,
        ownerPassword,
        branchName,
        coaMode,
        phone
      });
    } catch (provErr) {
      // Roll back control-plane tenant record if isolated DB provisioning fails.
      cp.run("DELETE FROM saas_tenants WHERE id = ?", [tenantId]);
      throw provErr;
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error("JWT_SECRET missing");

    const token = jwt.sign(
      {
        id: provisioned.owner.id,
        role: provisioned.owner.role,
        username: provisioned.owner.username,
        branch_id: provisioned.owner.branch_id,
        token_version: Number(provisioned.owner.token_version || 0),
        tenant_id: tenant.id,
        tenant_slug: tenant.slug
      },
      secret,
      { expiresIn: JWT_EXPIRES, algorithm: "HS256" }
    );

    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 24 * 60 * 60 * 1000
    });

    return res.status(201).json({
      success: true,
      token,
      user: {
        id: provisioned.owner.id,
        username: provisioned.owner.username,
        role: provisioned.owner.role,
        branch_id: provisioned.owner.branch_id,
        is_active: provisioned.owner.is_active,
        last_seen: provisioned.owner.last_seen,
        created_at: provisioned.owner.created_at
      },
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        company_name: tenant.company_name,
        owner_email: tenant.owner_email,
        currency: tenant.currency,
        language: tenant.language
      },
      subscription: {
        plan_code: subscription.plan_code,
        status: subscription.status,
        trial_ends_at: subscription.trial_ends_at
      },
      seededAccounts: provisioned.seededAccounts,
      message: "SaaS workspace created with 14-day free trial"
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("SAAS SIGNUP ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create workspace" });
  }
});

const PAYMENT_PROVIDERS_CATALOG = [
  {
    id: "paymob",
    label_ar: "Paymob — بطاقات / ميزة / فودافون كاش / فوري (ج.م)",
    label_en: "Paymob — Cards / Meeza / Mobile Wallets / Fawry (EGP)",
    currency: "EGP"
  },
  {
    id: "paddle",
    label_ar: "Paddle — دفع عالمي وخليجي (USD)",
    label_en: "Paddle — Global & GCC Cards / Apple Pay (USD)",
    currency: "USD"
  },
  {
    id: "lemonsqueezy",
    label_ar: "Lemon Squeezy — دفع عالمي (USD)",
    label_en: "Lemon Squeezy — Global Checkout (USD)",
    currency: "USD"
  },
  {
    id: "manual",
    label_ar: "تحويل يدوي (إنستاباي / فودافون كاش / بنكي)",
    label_en: "Manual Transfer (Instapay / Wallet / Bank)",
    currency: "EGP"
  }
];

function readLocalSetting(key, fallback = "") {
  try {
    const row = db.get("SELECT value FROM settings WHERE key = ? LIMIT 1", [key]);
    return row ? String(row.value || "") : fallback;
  } catch {
    return fallback;
  }
}

function inspectLocalDesktopLicense() {
  const token = readLocalSetting("desktop_license_token", "").trim();
  const savedPubKey = readLocalSetting("desktop_license_public_key", "").trim();
  const publicKeyPem = (process.env.SAAS_LICENSE_PUBLIC_KEY || savedPubKey || "").replace(/\\n/g, "\n");
  if (!token) {
    return {
      configured: false,
      status: "standalone",
      readOnly: false,
      payload: null
    };
  }
  if (!publicKeyPem) {
    return {
      configured: true,
      status: "unverified_key",
      readOnly: false,
      payload: null
    };
  }
  const result = verifyLicenseLease(token, { publicKeyPem });
  return {
    configured: true,
    ...result
  };
}

function billingOverviewAuth(req, res, next) {
  if (process.env.SAAS_MODE === "true") {
    return requireTenantOwner(req, res, next);
  }
  return auth(req, res, (err) => {
    if (err) return next(err);
    if (!isOwnerRole(req.user?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only workspace owners can manage subscriptions and billing"
      });
    }
    req.isDesktopBillingMode = true;
    return next();
  });
}

/* ==========================================
   TENANT OWNER / DESKTOP OWNER: BILLING OVERVIEW & CHECKOUT
========================================== */

router.get("/billing/overview", billingOverviewAuth, (req, res) => {
  try {
    if (req.isDesktopBillingMode) {
      const plans = DEFAULT_SAAS_PLANS.map((p) => ({
        ...p,
        modules: parsePlanModules(p)
      }));
      return res.json({
        success: true,
        mode: "desktop",
        data: {
          mode: "desktop",
          companyName: readLocalSetting("company_name", "Magic Eye Store"),
          currency: readLocalSetting("currency", "EGP"),
          desktopLicense: inspectLocalDesktopLicense(),
          plans,
          providers: PAYMENT_PROVIDERS_CATALOG
        }
      });
    }

    const cp = getControlPlaneDb();
    const tenant = req.saasTenant;
    const subscription = cp.get(
      "SELECT * FROM saas_subscriptions WHERE tenant_id = ? LIMIT 1",
      [tenant.id]
    );
    const plan = subscription
      ? cp.get("SELECT * FROM saas_plans WHERE code = ? LIMIT 1", [subscription.plan_code])
      : null;
    const effectiveStatus = computeEffectiveSubscriptionStatus(subscription);
    const usage = getTenantUsageCounts(tenant);
    const invoices = cp.query(
      "SELECT * FROM saas_invoices WHERE tenant_id = ? ORDER BY id DESC LIMIT 50",
      [tenant.id]
    );
    const leases = cp.query(
      "SELECT lease_id, machine_id, machine_label, plan_code, issued_at, expires_at, grace_until, revoked_at, last_heartbeat_at FROM saas_license_leases WHERE tenant_id = ? ORDER BY id DESC LIMIT 20",
      [tenant.id]
    );
    const plans = cp
      .query("SELECT * FROM saas_plans WHERE is_active = 1 ORDER BY sort_order ASC")
      .map((p) => ({
        ...p,
        modules: parsePlanModules(p)
      }));

    return res.json({
      success: true,
      mode: "saas",
      data: {
        mode: "saas",
        tenant: {
          id: tenant.id,
          slug: tenant.slug,
          company_name: tenant.company_name,
          owner_email: tenant.owner_email,
          currency: tenant.currency
        },
        subscription: subscription
          ? { ...subscription, effective_status: effectiveStatus }
          : null,
        plan: plan ? { ...plan, modules: parsePlanModules(plan) } : null,
        usage,
        invoices,
        desktopLeases: leases,
        plans,
        providers: PAYMENT_PROVIDERS_CATALOG.map((p) =>
          p.id === "manual" ? { ...p, currency: tenant.currency || "EGP" } : p
        )
      }
    });
  } catch (err) {
    console.error("SAAS BILLING OVERVIEW ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load billing overview" });
  }
});

/* ==========================================
   DESKTOP OWNER: ACTIVATE OFFLINE ED25519 LICENSE LEASE
========================================== */

router.post("/license/activate-local", auth, (req, res) => {
  try {
    if (!isOwnerRole(req.user?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only workspace owners can activate a desktop license"
      });
    }
    const token = clean(req.body?.token);
    const providedPublicKey = clean(req.body?.publicKey).replace(/\\n/g, "\n");
    const publicKeyPem = (process.env.SAAS_LICENSE_PUBLIC_KEY || providedPublicKey || "").trim();

    if (!token) {
      return res.status(400).json({ success: false, message: "Signed license token is required" });
    }
    if (!publicKeyPem) {
      return res.status(400).json({
        success: false,
        message: "License verification public key is required"
      });
    }

    const verified = verifyLicenseLease(token, { publicKeyPem });
    if (!verified.valid && verified.status !== "grace_period") {
      return res.status(400).json({
        success: false,
        status: verified.status,
        message: verified.reason || "Invalid or expired desktop license token"
      });
    }

    const upsert = db.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);
    const saveTx = db.transaction(() => {
      upsert.run("desktop_license_token", token);
      if (providedPublicKey) {
        upsert.run("desktop_license_public_key", providedPublicKey);
      }
    });
    saveTx.immediate();

    return res.json({
      success: true,
      data: {
        configured: true,
        ...verified
      },
      message: "Desktop license verified and activated"
    });
  } catch (err) {
    console.error("ACTIVATE LOCAL LICENSE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to activate desktop license" });
  }
});

router.post("/billing/checkout", requireTenantOwner, async (req, res) => {
  try {
    const planCode = clean(req.body?.planCode).toLowerCase();
    const provider = clean(req.body?.provider).toLowerCase();
    const billingCycle = req.body?.billingCycle === "yearly" ? "yearly" : "monthly";
    const currency = req.body?.currency ? clean(req.body.currency).toUpperCase() : undefined;
    const referenceNote = clean(req.body?.referenceNote);

    const result = await createCheckoutSession({
      tenant: req.saasTenant,
      planCode,
      provider,
      billingCycle,
      currency,
      referenceNote
    });

    return res.status(201).json({
      success: true,
      data: result
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("SAAS CHECKOUT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to initiate checkout" });
  }
});

/* ==========================================
   TENANT OWNER: HYBRID DESKTOP ED25519 LEASES
========================================== */

router.post("/license/issue", requireTenantOwner, (req, res) => {
  try {
    const machineId = clean(req.body?.machineId);
    const machineLabel = clean(req.body?.machineLabel);
    const lease = issueDesktopLease({
      tenantId: req.saasTenant.id,
      machineId,
      machineLabel
    });
    return res.status(201).json({
      success: true,
      data: {
        leaseId: lease.leaseId,
        token: lease.token,
        expiresAt: lease.payload.expiresAt,
        graceUntil: lease.payload.graceUntil,
        planCode: lease.payload.planCode
      }
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("ISSUE LICENSE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to issue desktop license" });
  }
});

router.post("/license/:leaseId/revoke", requireTenantOwner, (req, res) => {
  try {
    const lease = revokeDesktopLease({
      tenantId: req.saasTenant.id,
      leaseId: clean(req.params.leaseId),
      reason: clean(req.body?.reason) || "Revoked by workspace owner"
    });
    return res.json({ success: true, data: lease });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("REVOKE LICENSE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to revoke license" });
  }
});

/* ==========================================
   PAYMENT WEBHOOKS (CRYPTOGRAPHICALLY VERIFIED & IDEMPOTENT)
========================================== */

router.post("/webhooks/paymob", (req, res) => {
  try {
    const txObj = req.body?.obj || req.body;
    const receivedHmac = req.query?.hmac || req.headers["x-paymob-hmac"];
    if (!verifyPaymobHmac(txObj, receivedHmac)) {
      return res.status(401).json({ success: false, message: "Invalid Paymob HMAC signature" });
    }
    const normalized = parsePaymobWebhook(req.body);
    const result = processVerifiedWebhookEvent(normalized, req.rawBody || req.body);
    return res.json({ success: true, data: result });
  } catch (err) {
    console.error("PAYMOB WEBHOOK ERROR:", err);
    return res.status(500).json({ success: false, message: "Webhook processing failed" });
  }
});

router.post("/webhooks/paddle", (req, res) => {
  try {
    const sig = req.headers["paddle-signature"];
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    if (!verifyPaddleSignature(rawBody, sig)) {
      return res.status(401).json({ success: false, message: "Invalid Paddle signature" });
    }
    const normalized = parsePaddleWebhook(req.body);
    const result = processVerifiedWebhookEvent(normalized, rawBody);
    return res.json({ success: true, data: result });
  } catch (err) {
    console.error("PADDLE WEBHOOK ERROR:", err);
    return res.status(500).json({ success: false, message: "Webhook processing failed" });
  }
});

router.post("/webhooks/lemonsqueezy", (req, res) => {
  try {
    const sig = req.headers["x-signature"];
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    if (!verifyLemonSqueezySignature(rawBody, sig)) {
      return res.status(401).json({ success: false, message: "Invalid Lemon Squeezy signature" });
    }
    const normalized = parseLemonSqueezyWebhook(req.body);
    const result = processVerifiedWebhookEvent(normalized, rawBody);
    return res.json({ success: true, data: result });
  } catch (err) {
    console.error("LEMON SQUEEZY WEBHOOK ERROR:", err);
    return res.status(500).json({ success: false, message: "Webhook processing failed" });
  }
});

/* ==========================================
   PLATFORM SUPER-ADMIN CONSOLE
========================================== */

router.post("/platform/login", publicLimiter, async (req, res) => {
  try {
    const identifier = clean(req.body?.email || req.body?.username).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!identifier || !password) {
      return res.status(400).json({ success: false, message: "Email/username and password are required" });
    }

    const cp = getControlPlaneDb();
    const admin = cp.get(
      "SELECT * FROM saas_platform_admins WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1",
      [identifier, identifier]
    );
    if (!admin || Number(admin.is_active) !== 1 || !(await bcrypt.compare(password, admin.password_hash))) {
      return res.status(401).json({ success: false, message: "Invalid platform admin credentials" });
    }

    const token = jwt.sign(
      {
        id: admin.id,
        email: admin.email,
        username: admin.username,
        role: admin.role,
        scope: "platform_admin",
        token_version: Number(admin.token_version || 0)
      },
      process.env.JWT_SECRET,
      { expiresIn: "12h", algorithm: "HS256" }
    );

    return res.json({
      success: true,
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        username: admin.username,
        role: admin.role
      }
    });
  } catch (err) {
    console.error("PLATFORM LOGIN ERROR:", err);
    return res.status(500).json({ success: false, message: "Platform login failed" });
  }
});

router.get("/platform/overview", requirePlatformAdmin, (req, res) => {
  try {
    const cp = getControlPlaneDb();
    const tenants = cp.query(`
      SELECT t.*,
             s.plan_code, s.status AS sub_status, s.provider, s.billing_cycle,
             s.currency AS sub_currency, s.amount_cents, s.trial_ends_at,
             s.current_period_end, s.grace_until
      FROM saas_tenants t
      LEFT JOIN saas_subscriptions s ON s.tenant_id = t.id
      ORDER BY t.created_at DESC
    `);

    let activeCount = 0;
    let trialingCount = 0;
    let readOnlyCount = 0;
    let suspendedCount = 0;
    let mrrEgpCents = 0;
    let mrrUsdCents = 0;

    const enriched = tenants.map((row) => {
      const effectiveStatus = computeEffectiveSubscriptionStatus({
        status: row.sub_status,
        trial_ends_at: row.trial_ends_at,
        current_period_end: row.current_period_end,
        grace_until: row.grace_until
      });
      if (row.status === "suspended") suspendedCount += 1;
      else if (effectiveStatus === "active") {
        activeCount += 1;
        const monthly = row.billing_cycle === "yearly"
          ? Math.round(Number(row.amount_cents || 0) / 12)
          : Number(row.amount_cents || 0);
        if (String(row.sub_currency || "EGP").toUpperCase() === "EGP") mrrEgpCents += monthly;
        else mrrUsdCents += monthly;
      } else if (effectiveStatus === "trialing") {
        trialingCount += 1;
      } else {
        readOnlyCount += 1;
      }
      return {
        ...row,
        effective_status: effectiveStatus
      };
    });

    const recentInvoices = cp.query(`
      SELECT i.*, t.company_name, t.slug
      FROM saas_invoices i
      JOIN saas_tenants t ON t.id = i.tenant_id
      ORDER BY i.id DESC
      LIMIT 30
    `);

    const recentWebhooks = cp.query(
      "SELECT id, provider, event_id, event_type, status, error_message, processed_at FROM saas_webhook_events ORDER BY id DESC LIMIT 30"
    );

    return res.json({
      success: true,
      data: {
        metrics: {
          totalTenants: tenants.length,
          activeCount,
          trialingCount,
          readOnlyCount,
          suspendedCount,
          mrrEgpCents,
          mrrUsdCents
        },
        tenants: enriched,
        recentInvoices,
        recentWebhooks
      }
    });
  } catch (err) {
    console.error("PLATFORM OVERVIEW ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load platform metrics" });
  }
});

router.post("/platform/tenants/:tenantId/activate", requirePlatformAdmin, (req, res) => {
  try {
    const result = activateManualSubscription({
      tenantId: clean(req.params.tenantId),
      planCode: clean(req.body?.planCode || "business").toLowerCase(),
      billingCycle: req.body?.billingCycle === "yearly" ? "yearly" : "monthly",
      currency: clean(req.body?.currency || "EGP").toUpperCase(),
      periodDays: req.body?.periodDays !== undefined ? Number(req.body.periodDays) : undefined,
      paymentMethod: clean(req.body?.paymentMethod || "instapay_manual"),
      referenceNote: clean(req.body?.referenceNote)
    });
    return res.json({ success: true, data: result });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("MANUAL ACTIVATE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to activate subscription" });
  }
});

router.post("/platform/tenants/:tenantId/status", requirePlatformAdmin, (req, res) => {
  try {
    const tenantId = clean(req.params.tenantId);
    const nextStatus = clean(req.body?.status).toLowerCase();
    if (!["active", "suspended"].includes(nextStatus)) {
      return res.status(400).json({ success: false, message: "Status must be 'active' or 'suspended'" });
    }
    const cp = getControlPlaneDb();
    const existing = cp.get("SELECT id FROM saas_tenants WHERE id = ? LIMIT 1", [tenantId]);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Tenant not found" });
    }
    cp.run("UPDATE saas_tenants SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [nextStatus, tenantId]);
    return res.json({
      success: true,
      data: cp.get("SELECT * FROM saas_tenants WHERE id = ?", [tenantId])
    });
  } catch (err) {
    console.error("TENANT STATUS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to update tenant status" });
  }
});

module.exports = router;
