"use strict";

/**
 * Subscription lifecycle evaluation & plan entitlement rules.
 *
 * State machine:
 *   trialing -> active | grace_period | read_only | canceled
 *   active   -> past_due | grace_period | read_only | canceled
 *   past_due -> active | grace_period | read_only | canceled
 *   grace_period -> active | read_only | canceled
 *   read_only -> active | canceled (customer data stays readable & exportable!)
 */

const GRACE_DAYS_DEFAULT = Number(process.env.SAAS_GRACE_DAYS) || 7;
const TRIAL_DAYS_DEFAULT = Number(process.env.SAAS_TRIAL_DAYS) || 14;

function parseDateMs(value) {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function computeEffectiveSubscriptionStatus(subscription, nowMs = Date.now()) {
  if (!subscription) return "read_only";
  const rawStatus = String(subscription.status || "read_only").toLowerCase();
  if (rawStatus === "canceled") return "canceled";

  const graceMs = parseDateMs(subscription.grace_until);

  if (rawStatus === "trialing") {
    const trialEndMs = parseDateMs(subscription.trial_ends_at);
    if (trialEndMs !== null && nowMs > trialEndMs) {
      if (graceMs !== null && nowMs <= graceMs) return "grace_period";
      return "read_only";
    }
    return "trialing";
  }

  if (rawStatus === "active") {
    const periodEndMs = parseDateMs(subscription.current_period_end);
    if (periodEndMs !== null && nowMs > periodEndMs) {
      if (graceMs !== null && nowMs <= graceMs) return "grace_period";
      return "read_only";
    }
    return "active";
  }

  if (rawStatus === "past_due" || rawStatus === "grace_period") {
    if (graceMs !== null && nowMs <= graceMs) return "grace_period";
    return "read_only";
  }

  return "read_only";
}

function isWriteAllowedStatus(effectiveStatus) {
  return ["trialing", "active", "grace_period"].includes(effectiveStatus);
}

function parsePlanModules(plan) {
  if (!plan?.modules_json) return ["*"];
  try {
    const parsed = JSON.parse(plan.modules_json);
    return Array.isArray(parsed) ? parsed : ["*"];
  } catch {
    return ["*"];
  }
}

function planAllowsModule(plan, moduleKey) {
  if (!plan || !moduleKey) return true;
  const modules = parsePlanModules(plan);
  return modules.includes("*") || modules.includes(String(moduleKey).toLowerCase());
}

function computePlanPriceCents(plan, currency = "EGP", billingCycle = "monthly") {
  const isYearly = billingCycle === "yearly";
  const isEgp = String(currency || "EGP").toUpperCase() === "EGP";
  if (isEgp) {
    return isYearly ? Number(plan.price_egp_yearly_cents) : Number(plan.price_egp_monthly_cents);
  }
  return isYearly ? Number(plan.price_usd_yearly_cents) : Number(plan.price_usd_monthly_cents);
}

function addDaysIso(baseDate, days) {
  const date = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);
  return date.toISOString();
}

module.exports = {
  GRACE_DAYS_DEFAULT,
  TRIAL_DAYS_DEFAULT,
  computeEffectiveSubscriptionStatus,
  isWriteAllowedStatus,
  parsePlanModules,
  planAllowsModule,
  computePlanPriceCents,
  addDaysIso
};
