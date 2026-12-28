"use strict";

const crypto = require("crypto");
const { getControlPlaneDb } = require("./controlPlaneDb");
const {
  GRACE_DAYS_DEFAULT,
  computeEffectiveSubscriptionStatus,
  isWriteAllowedStatus,
  parsePlanModules,
  addDaysIso
} = require("./subscriptionState");

/**
 * Ed25519 Offline-Capable Desktop Monthly License Leasing.
 *
 * Token format: ME1.<base64url(JSON payload)>.<base64url(Ed25519 signature)>
 * Desktop Electron verifies signatures completely offline using the public key,
 * renews silently when online, and gracefully drops to read-only (never deleting
 * customer data) if expired past grace period.
 */

let ephemeralKeyPair = null;

function resolveSigningKeys(env = process.env) {
  if (env.SAAS_LICENSE_PRIVATE_KEY && env.SAAS_LICENSE_PUBLIC_KEY) {
    return {
      privateKey: env.SAAS_LICENSE_PRIVATE_KEY.replace(/\\n/g, "\n"),
      publicKey: env.SAAS_LICENSE_PUBLIC_KEY.replace(/\\n/g, "\n")
    };
  }
  if (env.NODE_ENV === "production") {
    throw Object.assign(
      new Error("SAAS_LICENSE_PRIVATE_KEY and SAAS_LICENSE_PUBLIC_KEY must be configured in production"),
      { status: 503 }
    );
  }
  if (!ephemeralKeyPair) {
    ephemeralKeyPair = crypto.generateKeyPairSync("ed25519", {
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" }
    });
  }
  return ephemeralKeyPair;
}

function signLicensePayload(payload, privateKeyPem) {
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.sign(null, Buffer.from(`ME1.${encodedPayload}`, "utf8"), privateKeyPem);
  return `ME1.${encodedPayload}.${sig.toString("base64url")}`;
}

function issueDesktopLease({
  tenantId,
  machineId,
  machineLabel = "",
  leaseDays = 30,
  env = process.env
}) {
  const cleanMachineId = String(machineId || "").trim();
  if (!/^[A-Za-z0-9._:-]{6,120}$/.test(cleanMachineId)) {
    throw Object.assign(new Error("Valid machineId (6-120 safe chars) is required"), { status: 400 });
  }

  const cp = getControlPlaneDb();
  const tenant = cp.get("SELECT * FROM saas_tenants WHERE id = ? AND status = 'active' LIMIT 1", [tenantId]);
  if (!tenant) {
    throw Object.assign(new Error("Active tenant not found"), { status: 404 });
  }

  const subscription = cp.get("SELECT * FROM saas_subscriptions WHERE tenant_id = ? LIMIT 1", [tenantId]);
  const effectiveStatus = computeEffectiveSubscriptionStatus(subscription);
  if (!subscription || !isWriteAllowedStatus(effectiveStatus)) {
    throw Object.assign(new Error("Active subscription is required to issue a desktop license"), { status: 402 });
  }

  const plan = cp.get("SELECT * FROM saas_plans WHERE code = ? LIMIT 1", [subscription.plan_code]);
  if (!plan || (Number(plan.desktop_license_allowed) !== 1 && effectiveStatus !== "trialing")) {
    throw Object.assign(
      new Error("Your current plan does not include the Desktop POS license. Upgrade to Business or Enterprise."),
      { status: 402 }
    );
  }

  const now = new Date();
  const requestedExpiry = new Date(now.getTime() + Math.min(Math.max(1, leaseDays), 35) * 86400000);
  const subEndRaw = effectiveStatus === "trialing" ? subscription.trial_ends_at : subscription.current_period_end;
  const subEndDate = subEndRaw ? new Date(subEndRaw) : requestedExpiry;
  const effectiveExpiry = subEndDate < requestedExpiry ? subEndDate : requestedExpiry;
  const graceUntilIso = addDaysIso(effectiveExpiry, GRACE_DAYS_DEFAULT);

  const leaseId = crypto.randomUUID();
  cp.run(
    `
    INSERT INTO saas_license_leases (
      lease_id, tenant_id, machine_id, machine_label, plan_code,
      issued_at, expires_at, grace_until, last_heartbeat_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `,
    [
      leaseId,
      tenant.id,
      cleanMachineId,
      String(machineLabel || "").trim().slice(0, 100),
      plan.code,
      now.toISOString(),
      effectiveExpiry.toISOString(),
      graceUntilIso
    ]
  );

  const payload = {
    v: 1,
    leaseId,
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    companyName: tenant.company_name,
    planCode: plan.code,
    modules: parsePlanModules(plan),
    maxBranches: Number(plan.max_branches),
    maxUsers: Number(plan.max_users),
    machineId: cleanMachineId,
    issuedAt: now.toISOString(),
    expiresAt: effectiveExpiry.toISOString(),
    graceUntil: graceUntilIso
  };

  const keys = resolveSigningKeys(env);
  const token = signLicensePayload(payload, keys.privateKey);

  return {
    leaseId,
    token,
    publicKey: keys.publicKey,
    payload
  };
}

function revokeDesktopLease({ tenantId, leaseId, reason = "Revoked by owner" }) {
  const cp = getControlPlaneDb();
  const lease = cp.get(
    "SELECT * FROM saas_license_leases WHERE lease_id = ? AND tenant_id = ? LIMIT 1",
    [leaseId, tenantId]
  );
  if (!lease) {
    throw Object.assign(new Error("Desktop license lease not found"), { status: 404 });
  }
  cp.run(
    `
    UPDATE saas_license_leases
    SET revoked_at = CURRENT_TIMESTAMP, revoked_reason = ?
    WHERE lease_id = ? AND tenant_id = ?
    `,
    [String(reason || "").slice(0, 160), leaseId, tenantId]
  );
  return cp.get("SELECT * FROM saas_license_leases WHERE lease_id = ?", [leaseId]);
}

module.exports = {
  resolveSigningKeys,
  signLicensePayload,
  issueDesktopLease,
  revokeDesktopLease
};
