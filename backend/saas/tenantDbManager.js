"use strict";

const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");

const { openAndBootstrapDatabase } = require("../db");
const { seedDefaultAccounts } = require("../migrations/accountingCore");

const TENANT_SLUG_RE = /^[a-z0-9][a-z0-9-]{2,40}$/;
const MAX_OPEN_TENANTS = Number(process.env.SAAS_MAX_OPEN_TENANTS) || 50;

const pool = new Map(); // tenantId -> { wrapper, lastUsedAt, filePath }

function resolveTenantsDirectory(env = process.env) {
  if (env.SAAS_TENANTS_DIR) {
    return path.resolve(env.SAAS_TENANTS_DIR);
  }
  const baseDir = env.SAAS_DATA_DIR
    ? path.resolve(env.SAAS_DATA_DIR)
    : path.join(__dirname, "..", "saas-data");
  return path.join(baseDir, "tenants");
}

function normalizeSlug(raw) {
  const cleaned = String(raw || "")
    .trim()
    .slice(0, 120)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-");
  let start = 0;
  let end = cleaned.length;
  while (start < end && cleaned[start] === "-") start += 1;
  while (end > start && cleaned[end - 1] === "-") end -= 1;
  return cleaned.slice(start, end).slice(0, 40);
}

function isValidTenantSlug(slug) {
  return TENANT_SLUG_RE.test(String(slug || ""));
}

function resolveTenantDbPath(dbFilename, env = process.env) {
  const safeName = String(dbFilename || "").trim();
  if (!/^[a-z0-9][a-z0-9-]{2,40}\.db$/.test(safeName)) {
    throw new Error("Invalid tenant database filename");
  }
  const tenantsDir = resolveTenantsDirectory(env);
  fs.mkdirSync(tenantsDir, { recursive: true });
  const fullPath = path.resolve(tenantsDir, safeName);
  if (!fullPath.startsWith(tenantsDir + path.sep)) {
    throw new Error("Tenant database path escaped tenants directory");
  }
  return fullPath;
}

function evictOldestIfNeeded() {
  if (pool.size < MAX_OPEN_TENANTS) return;
  let oldestKey = null;
  let oldestTime = Infinity;
  for (const [key, entry] of pool.entries()) {
    if (entry.lastUsedAt < oldestTime) {
      oldestTime = entry.lastUsedAt;
      oldestKey = key;
    }
  }
  if (oldestKey) {
    const victim = pool.get(oldestKey);
    pool.delete(oldestKey);
    try {
      if (victim?.wrapper?.raw?.open) victim.wrapper.raw.close();
    } catch {}
  }
}

function getTenantDb(tenant, env = process.env) {
  if (!tenant?.id || !tenant?.db_filename) {
    throw new Error("Valid tenant record with id and db_filename is required");
  }

  const expectedPath = resolveTenantDbPath(tenant.db_filename, env);
  const cached = pool.get(tenant.id);
  if (cached && cached.filePath === expectedPath && cached.wrapper?.raw?.open) {
    cached.lastUsedAt = Date.now();
    return cached.wrapper;
  }

  evictOldestIfNeeded();

  const wrapper = openAndBootstrapDatabase(expectedPath, {
    cleanSlate: true,
    skipDefaultAdmin: true,
    currencyCode: tenant.currency || "EGP",
    handlePendingStartupOps: false
  });

  pool.set(tenant.id, {
    wrapper,
    filePath: expectedPath,
    lastUsedAt: Date.now()
  });
  return wrapper;
}

/**
 * Provision a brand-new, physically isolated, clean-slate SQLite database for a
 * newly signed-up SaaS subscriber. Zero shared rows from any other tenant.
 */
async function provisionTenantDatabase(tenant, options = {}, env = process.env) {
  const {
    ownerUsername,
    ownerPassword,
    branchName,
    branchCode = "MAIN",
    coaMode = "empty",
    phone = "",
    address = "",
    bcryptRounds = Number(process.env.BCRYPT_ROUNDS) || 10
  } = options;

  const wrapper = getTenantDb(tenant, env);
  const passwordHash = await bcrypt.hash(ownerPassword, bcryptRounds);

  const tx = wrapper.transaction(() => {
    const existingUsers = Number(wrapper.get("SELECT COUNT(*) AS total FROM users")?.total || 0);
    if (existingUsers > 0) {
      throw Object.assign(new Error("Tenant database is already provisioned"), { status: 409 });
    }

    const effectiveBranchName = String(branchName || "").trim() ||
      (tenant.language === "en" ? "Main Branch" : "الفرع الرئيسي");
    const effectiveCode = String(branchCode || "MAIN").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "") || "MAIN";

    const branchInfo = wrapper.run(
      "INSERT INTO branches (code, name, is_active, is_default) VALUES (?, ?, 1, 1)",
      [effectiveCode, effectiveBranchName]
    );
    const branchId = Number(branchInfo.lastInsertRowid);

    const userInfo = wrapper.run(
      `
      INSERT INTO users (username, password, role, branch_id, is_active, token_version, last_seen)
      VALUES (?, ?, 'owner', ?, 1, 0, CURRENT_TIMESTAMP)
      `,
      [ownerUsername, passwordHash, branchId]
    );
    const ownerId = Number(userInfo.lastInsertRowid);

    const upsertSetting = wrapper.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);
    const settings = {
      company_name: tenant.company_name,
      phone: phone || tenant.phone || "",
      address: address || "",
      currency: tenant.currency || "EGP",
      language: tenant.language || "ar",
      theme: "dark",
      printer_width: "80mm",
      logo: "",
      setup_completed: "1",
      tenant_id: tenant.id,
      tenant_slug: tenant.slug,
      coa_mode: coaMode === "standard" ? "standard" : "empty"
    };
    for (const [k, v] of Object.entries(settings)) {
      upsertSetting.run(k, String(v));
    }

    let seededAccounts = 0;
    if (coaMode === "standard") {
      seededAccounts = seedDefaultAccounts(wrapper.raw, tenant.currency || "EGP");
    }

    wrapper.run(
      `
      INSERT INTO logs (user_id, username, action, details, branch_id)
      VALUES (?, ?, 'SAAS_TENANT_PROVISIONED', ?, ?)
      `,
      [ownerId, ownerUsername, `Tenant ${tenant.slug} provisioned (COA=${coaMode})`, branchId]
    );

    const owner = wrapper.get(
      "SELECT id, username, role, branch_id, is_active, token_version, last_seen, created_at FROM users WHERE id = ?",
      [ownerId]
    );
    return { owner, branchId, seededAccounts, settings };
  });

  return tx.immediate();
}

function closeTenantDb(tenantId) {
  const entry = pool.get(tenantId);
  if (!entry) return;
  pool.delete(tenantId);
  try {
    if (entry.wrapper?.raw?.open) entry.wrapper.raw.close();
  } catch {}
}

function closeAllTenantDbs() {
  for (const [tenantId] of pool.entries()) {
    closeTenantDb(tenantId);
  }
}

function getTenantUsageCounts(tenant, env = process.env) {
  const wrapper = getTenantDb(tenant, env);
  const branches = Number(wrapper.get("SELECT COUNT(*) AS total FROM branches WHERE is_active = 1")?.total || 0);
  const users = Number(wrapper.get("SELECT COUNT(*) AS total FROM users WHERE is_active = 1")?.total || 0);
  const products = Number(wrapper.get("SELECT COUNT(*) AS total FROM products")?.total || 0);
  return { branches, users, products };
}

module.exports = {
  resolveTenantsDirectory,
  normalizeSlug,
  isValidTenantSlug,
  resolveTenantDbPath,
  getTenantDb,
  provisionTenantDatabase,
  closeTenantDb,
  closeAllTenantDbs,
  getTenantUsageCounts
};
