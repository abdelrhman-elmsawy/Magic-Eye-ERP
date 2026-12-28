"use strict";

const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");

const DEFAULT_SAAS_PLANS = [
  {
    code: "starter",
    name_ar: "الباقة الأساسية (Starter)",
    name_en: "Starter Plan",
    description_ar: "مثالية للمحل الواحد ونقاط البيع وإدارة المخزون والعملاء.",
    description_en: "Ideal for single-branch stores: POS, inventory, customers & reports.",
    price_egp_monthly_cents: 34900,
    price_egp_yearly_cents: 335000,
    price_usd_monthly_cents: 1200,
    price_usd_yearly_cents: 11500,
    max_branches: 1,
    max_users: 3,
    max_products: 500,
    desktop_license_allowed: 0,
    modules_json: JSON.stringify([
      "dashboard", "products", "sales", "purchases", "customers", "suppliers", "reports", "alerts"
    ]),
    sort_order: 1
  },
  {
    code: "business",
    name_ar: "باقة الأعمال (Business)",
    name_en: "Business Plan",
    description_ar: "للشركات متعددة الفروع: محاسبة القيد المزدوج، الخزينة، المستندات، الأقساط، وترخيص سطح المكتب.",
    description_en: "For multi-branch teams: double-entry accounting, treasury, documents, installments & desktop license.",
    price_egp_monthly_cents: 79900,
    price_egp_yearly_cents: 767000,
    price_usd_monthly_cents: 2900,
    price_usd_yearly_cents: 27800,
    max_branches: 5,
    max_users: 15,
    max_products: 10000,
    desktop_license_allowed: 1,
    modules_json: JSON.stringify([
      "dashboard", "products", "sales", "purchases", "customers", "suppliers",
      "reports", "alerts", "installments", "accounting", "treasury",
      "documents", "warehouses", "finance-ops"
    ]),
    sort_order: 2
  },
  {
    code: "enterprise",
    name_ar: "باقة المؤسسات (Enterprise)",
    name_en: "Enterprise Plan",
    description_ar: "كل الوحدات بلا قيود: التصنيع BOM، الأصول الثابتة، الفروع المتعددة، ونسخ سطح مكتب هجينة.",
    description_en: "Unlimited operations: manufacturing BOM, fixed assets, multi-branch & hybrid desktop licensing.",
    price_egp_monthly_cents: 149900,
    price_egp_yearly_cents: 1439000,
    price_usd_monthly_cents: 5900,
    price_usd_yearly_cents: 56600,
    max_branches: 100,
    max_users: 200,
    max_products: 1000000,
    desktop_license_allowed: 1,
    modules_json: JSON.stringify(["*"]),
    sort_order: 3
  }
];

function resolveControlPlanePath(env = process.env) {
  if (env.SAAS_CONTROL_DB_FILE) {
    return path.resolve(env.SAAS_CONTROL_DB_FILE);
  }
  const baseDir = env.SAAS_DATA_DIR
    ? path.resolve(env.SAAS_DATA_DIR)
    : path.join(__dirname, "..", "saas-data");
  return path.join(baseDir, "control-plane.db");
}

function createControlPlaneDb(dbFilePath = resolveControlPlanePath()) {
  fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
  const raw = new Database(dbFilePath);

  raw.pragma("journal_mode = WAL");
  raw.pragma("foreign_keys = ON");
  raw.pragma("synchronous = NORMAL");

  raw.exec(`
    CREATE TABLE IF NOT EXISTS saas_plans (
      code TEXT PRIMARY KEY,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      description_ar TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      price_egp_monthly_cents INTEGER NOT NULL CHECK (price_egp_monthly_cents >= 0),
      price_egp_yearly_cents INTEGER NOT NULL CHECK (price_egp_yearly_cents >= 0),
      price_usd_monthly_cents INTEGER NOT NULL CHECK (price_usd_monthly_cents >= 0),
      price_usd_yearly_cents INTEGER NOT NULL CHECK (price_usd_yearly_cents >= 0),
      max_branches INTEGER NOT NULL CHECK (max_branches > 0),
      max_users INTEGER NOT NULL CHECK (max_users > 0),
      max_products INTEGER NOT NULL CHECK (max_products > 0),
      desktop_license_allowed INTEGER NOT NULL DEFAULT 0 CHECK (desktop_license_allowed IN (0, 1)),
      modules_json TEXT NOT NULL DEFAULT '["*"]',
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS saas_tenants (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      company_name TEXT NOT NULL,
      owner_email TEXT NOT NULL UNIQUE,
      owner_username TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      currency TEXT NOT NULL DEFAULT 'EGP',
      language TEXT NOT NULL DEFAULT 'ar',
      db_filename TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_saas_tenants_slug ON saas_tenants(slug);
    CREATE INDEX IF NOT EXISTS idx_saas_tenants_email ON saas_tenants(owner_email);

    CREATE TABLE IF NOT EXISTS saas_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL UNIQUE REFERENCES saas_tenants(id) ON DELETE CASCADE,
      plan_code TEXT NOT NULL REFERENCES saas_plans(code),
      provider TEXT NOT NULL DEFAULT 'trial'
        CHECK (provider IN ('trial', 'paymob', 'paddle', 'lemonsqueezy', 'manual')),
      provider_customer_id TEXT,
      provider_subscription_id TEXT,
      billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
      currency TEXT NOT NULL DEFAULT 'EGP',
      amount_cents INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
      status TEXT NOT NULL DEFAULT 'trialing'
        CHECK (status IN ('trialing', 'active', 'past_due', 'grace_period', 'read_only', 'canceled')),
      trial_ends_at TEXT,
      current_period_start TEXT,
      current_period_end TEXT,
      grace_until TEXT,
      canceled_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_saas_subscriptions_status
      ON saas_subscriptions(status, current_period_end);

    CREATE TABLE IF NOT EXISTS saas_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      tenant_id TEXT NOT NULL REFERENCES saas_tenants(id) ON DELETE CASCADE,
      subscription_id INTEGER REFERENCES saas_subscriptions(id),
      plan_code TEXT NOT NULL,
      provider TEXT NOT NULL CHECK (provider IN ('paymob', 'paddle', 'lemonsqueezy', 'manual')),
      provider_payment_id TEXT,
      billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
      currency TEXT NOT NULL DEFAULT 'EGP',
      amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
      payment_method TEXT NOT NULL DEFAULT '',
      reference_note TEXT NOT NULL DEFAULT '',
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_saas_invoices_tenant
      ON saas_invoices(tenant_id, id DESC);

    CREATE TABLE IF NOT EXISTS saas_webhook_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT NOT NULL,
      event_id TEXT NOT NULL,
      event_type TEXT NOT NULL DEFAULT '',
      payload_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'processed' CHECK (status IN ('processed', 'ignored', 'failed')),
      error_message TEXT NOT NULL DEFAULT '',
      processed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (provider, event_id)
    );

    CREATE TABLE IF NOT EXISTS saas_license_leases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lease_id TEXT NOT NULL UNIQUE,
      tenant_id TEXT NOT NULL REFERENCES saas_tenants(id) ON DELETE CASCADE,
      machine_id TEXT NOT NULL,
      machine_label TEXT NOT NULL DEFAULT '',
      plan_code TEXT NOT NULL,
      issued_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      grace_until TEXT NOT NULL,
      revoked_at TEXT,
      revoked_reason TEXT NOT NULL DEFAULT '',
      last_heartbeat_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_saas_leases_tenant
      ON saas_license_leases(tenant_id, machine_id);

    CREATE TABLE IF NOT EXISTS saas_platform_admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'platform_owner' CHECK (role IN ('platform_owner', 'platform_support')),
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      token_version INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed canonical SaaS plans idempotently.
  const insertPlan = raw.prepare(`
    INSERT OR IGNORE INTO saas_plans (
      code, name_ar, name_en, description_ar, description_en,
      price_egp_monthly_cents, price_egp_yearly_cents,
      price_usd_monthly_cents, price_usd_yearly_cents,
      max_branches, max_users, max_products,
      desktop_license_allowed, modules_json, is_active, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  for (const plan of DEFAULT_SAAS_PLANS) {
    insertPlan.run(
      plan.code,
      plan.name_ar,
      plan.name_en,
      plan.description_ar,
      plan.description_en,
      plan.price_egp_monthly_cents,
      plan.price_egp_yearly_cents,
      plan.price_usd_monthly_cents,
      plan.price_usd_yearly_cents,
      plan.max_branches,
      plan.max_users,
      plan.max_products,
      plan.desktop_license_allowed,
      plan.modules_json,
      plan.sort_order
    );
  }

  // Optional env-configured Platform Super-Admin bootstrap.
  if (process.env.PLATFORM_ADMIN_EMAIL && process.env.PLATFORM_ADMIN_PASS) {
    const email = String(process.env.PLATFORM_ADMIN_EMAIL).trim().toLowerCase();
    const username = String(process.env.PLATFORM_ADMIN_USER || "platform_owner").trim();
    const existing = raw.prepare("SELECT id FROM saas_platform_admins WHERE email = ?").get(email);
    if (!existing) {
      const hash = bcrypt.hashSync(process.env.PLATFORM_ADMIN_PASS, 10);
      raw.prepare(`
        INSERT INTO saas_platform_admins (email, username, password_hash, role, is_active)
        VALUES (?, ?, ?, 'platform_owner', 1)
      `).run(email, username, hash);
    }
  }

  return {
    raw,
    filePath: dbFilePath,
    get: (sql, params = []) => raw.prepare(sql).get(...params),
    query: (sql, params = []) => raw.prepare(sql).all(...params),
    run: (sql, params = []) => raw.prepare(sql).run(...params),
    transaction: (fn) => raw.transaction(fn),
    close: () => {
      if (raw.open) raw.close();
    },
    generateId: () => crypto.randomUUID()
  };
}

let singletonControlPlane = null;

function getControlPlaneDb() {
  const expectedPath = resolveControlPlanePath();
  if (!singletonControlPlane || singletonControlPlane.filePath !== expectedPath || !singletonControlPlane.raw.open) {
    if (singletonControlPlane?.raw?.open) {
      try { singletonControlPlane.close(); } catch {}
    }
    singletonControlPlane = createControlPlaneDb(expectedPath);
  }
  return singletonControlPlane;
}

function resetControlPlaneSingleton() {
  if (singletonControlPlane?.raw?.open) {
    try { singletonControlPlane.close(); } catch {}
  }
  singletonControlPlane = null;
}

module.exports = {
  DEFAULT_SAAS_PLANS,
  resolveControlPlanePath,
  createControlPlaneDb,
  getControlPlaneDb,
  resetControlPlaneSingleton
};
