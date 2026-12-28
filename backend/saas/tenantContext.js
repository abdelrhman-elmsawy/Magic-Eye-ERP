"use strict";

const jwt = require("jsonwebtoken");
const db = require("../db");
const { getControlPlaneDb } = require("./controlPlaneDb");
const { getTenantDb, isValidTenantSlug, normalizeSlug } = require("./tenantDbManager");
const {
  computeEffectiveSubscriptionStatus,
  isWriteAllowedStatus,
  planAllowsModule
} = require("./subscriptionState");

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const ROUTE_MODULE_MAP = [
  { prefix: "/api/accounting", moduleKey: "accounting" },
  { prefix: "/api/treasury", moduleKey: "treasury" },
  { prefix: "/api/documents", moduleKey: "documents" },
  { prefix: "/api/warehouses", moduleKey: "warehouses" },
  { prefix: "/api/subledgers", moduleKey: "finance-ops" },
  { prefix: "/api/finance-ops", moduleKey: "finance-ops" },
  { prefix: "/api/manufacturing", moduleKey: "manufacturing" },
  { prefix: "/api/installments", moduleKey: "installments" }
];

function extractBearerOrCookieToken(req) {
  const header = req.headers?.authorization || "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  return req.cookies?.token || null;
}

function extractSubdomainSlug(req) {
  const host = String(req.headers?.host || "").split(":")[0].toLowerCase();
  const baseDomain = String(process.env.SAAS_BASE_DOMAIN || "").trim().toLowerCase();
  if (!baseDomain || !host.endsWith("." + baseDomain)) return null;
  const sub = host.slice(0, -(baseDomain.length + 1));
  if (!sub || sub.includes(".") || ["www", "app", "api", "admin"].includes(sub)) return null;
  return normalizeSlug(sub);
}

function resolveTenantContextMiddleware(req, res, next) {
  if (process.env.SAAS_MODE !== "true") {
    return next();
  }

  // Platform/SaaS control-plane endpoints & health checks handle their own context.
  const fullPath = req.originalUrl ? req.originalUrl.split("?")[0] : req.path;
  if (
    fullPath === "/" ||
    fullPath === "/health" ||
    fullPath === "/api/csrf-token" ||
    fullPath.startsWith("/api/setup") ||
    fullPath.startsWith("/api/saas")
  ) {
    return next();
  }

  const cp = getControlPlaneDb();
  let tenant = null;

  // 1. Highest trust: authenticated JWT tenant_id claim (never overridden by headers).
  const token = extractBearerOrCookieToken(req);
  if (token && process.env.JWT_SECRET) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
      if (decoded?.tenant_id) {
        tenant = cp.get("SELECT * FROM saas_tenants WHERE id = ? LIMIT 1", [decoded.tenant_id]);
        if (!tenant) {
          return res.status(401).json({
            success: false,
            code: "TENANT_NOT_FOUND",
            message: "Workspace not found for this session"
          });
        }
      }
    } catch {
      // Let downstream auth middleware return the standard 401 for invalid/expired tokens
      // unless this is a public login route.
      if (fullPath !== "/api/auth/login") {
        return res.status(401).json({
          success: false,
          message: "Invalid or expired session"
        });
      }
    }
  }

  // 2. Public login route resolves workspace from body/header/subdomain.
  if (!tenant && fullPath === "/api/auth/login") {
    const rawSlug =
      req.body?.tenantSlug ||
      req.headers?.["x-tenant-slug"] ||
      extractSubdomainSlug(req);
    const slug = normalizeSlug(rawSlug);
    if (!slug || !isValidTenantSlug(slug)) {
      return res.status(400).json({
        success: false,
        code: "TENANT_REQUIRED",
        message: "Valid workspace slug (tenantSlug) is required to sign in"
      });
    }
    tenant = cp.get("SELECT * FROM saas_tenants WHERE slug = ? LIMIT 1", [slug]);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        code: "TENANT_NOT_FOUND",
        message: "Workspace not found"
      });
    }
  }

  if (!tenant) {
    return res.status(401).json({
      success: false,
      code: "TENANT_AUTH_REQUIRED",
      message: "Authenticated workspace context is required"
    });
  }

  if (tenant.status === "suspended") {
    return res.status(403).json({
      success: false,
      code: "TENANT_SUSPENDED",
      message: "This workspace is suspended. Contact platform support."
    });
  }

  const subscription = cp.get(
    "SELECT * FROM saas_subscriptions WHERE tenant_id = ? LIMIT 1",
    [tenant.id]
  );
  const plan = subscription
    ? cp.get("SELECT * FROM saas_plans WHERE code = ? LIMIT 1", [subscription.plan_code])
    : null;
  const effectiveStatus = computeEffectiveSubscriptionStatus(subscription);

  // Enforce plan module entitlement on tenant ERP routes.
  const matchedModule = ROUTE_MODULE_MAP.find((item) => fullPath.startsWith(item.prefix));
  if (matchedModule && plan && !planAllowsModule(plan, matchedModule.moduleKey)) {
    return res.status(402).json({
      success: false,
      code: "PLAN_UPGRADE_REQUIRED",
      module: matchedModule.moduleKey,
      planCode: plan.code,
      message: `Module "${matchedModule.moduleKey}" requires a higher subscription plan`
    });
  }

  // Enforce read-only mode on expired/canceled subscriptions while keeping auth logout/reads working.
  const isAuthSessionRoute =
    fullPath === "/api/auth/login" ||
    fullPath === "/api/auth/logout" ||
    fullPath === "/api/auth/change-password";
  if (
    MUTATING_METHODS.has(req.method) &&
    !isAuthSessionRoute &&
    !isWriteAllowedStatus(effectiveStatus)
  ) {
    return res.status(402).json({
      success: false,
      code: "SUBSCRIPTION_READ_ONLY",
      subscriptionStatus: effectiveStatus,
      message: "Your subscription has expired. Workspace is in read-only mode until renewed."
    });
  }

  const tenantDb = getTenantDb(tenant);

  req.tenant = tenant;
  req.subscription = subscription
    ? { ...subscription, effective_status: effectiveStatus }
    : null;
  req.plan = plan;

  return db.tenantDbStore.run({ tenant, db: tenantDb }, () => next());
}

/**
 * Express middleware factory enforcing SaaS plan resource limits (branches, users, products)
 * cleanly inside tenant write routes when SAAS_MODE=true.
 */
function requirePlanQuota(resourceType) {
  return (req, res, next) => {
    if (process.env.SAAS_MODE !== "true" || !req.plan) {
      return next();
    }

    const tableMap = {
      branches: { table: "branches", where: "is_active = 1", limitField: "max_branches" },
      users: { table: "users", where: "is_active = 1", limitField: "max_users" },
      products: { table: "products", where: "1 = 1", limitField: "max_products" }
    };
    const cfg = tableMap[resourceType];
    if (!cfg) return next();

    const limit = Number(req.plan[cfg.limitField] || 0);
    if (limit <= 0) return next();

    const current = Number(
      db.get(`SELECT COUNT(*) AS total FROM ${cfg.table} WHERE ${cfg.where}`)?.total || 0
    );
    if (current >= limit) {
      return res.status(402).json({
        success: false,
        code: "PLAN_QUOTA_EXCEEDED",
        resource: resourceType,
        current,
        limit,
        planCode: req.plan.code,
        message: `Plan limit reached (${current}/${limit} ${resourceType}). Upgrade your subscription to add more.`
      });
    }
    return next();
  };
}

module.exports = {
  resolveTenantContextMiddleware,
  requirePlanQuota
};
