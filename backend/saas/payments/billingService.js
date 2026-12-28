"use strict";

const crypto = require("crypto");
const { getControlPlaneDb } = require("../controlPlaneDb");
const {
  GRACE_DAYS_DEFAULT,
  computePlanPriceCents,
  addDaysIso
} = require("../subscriptionState");
const { createPaymobCheckout } = require("./paymobAdapter");
const { createGlobalCheckout } = require("./paddleAdapter");

const ALLOWED_PROVIDERS = new Set(["paymob", "paddle", "lemonsqueezy", "manual"]);

function generateInvoiceNumber() {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `INV-SAAS-${stamp}-${rand}`;
}

async function createCheckoutSession({
  tenant,
  planCode,
  provider,
  billingCycle = "monthly",
  currency,
  referenceNote = ""
}) {
  const normalizedProvider = String(provider || "").toLowerCase();
  const normalizedCycle = billingCycle === "yearly" ? "yearly" : "monthly";
  if (!ALLOWED_PROVIDERS.has(normalizedProvider)) {
    throw Object.assign(new Error("Unsupported payment provider"), { status: 400 });
  }

  const cp = getControlPlaneDb();
  const plan = cp.get("SELECT * FROM saas_plans WHERE code = ? AND is_active = 1 LIMIT 1", [planCode]);
  if (!plan) {
    throw Object.assign(new Error("Selected subscription plan not found"), { status: 404 });
  }

  const resolvedCurrency = normalizedProvider === "paymob"
    ? "EGP"
    : String(currency || (normalizedProvider === "manual" ? tenant.currency || "EGP" : "USD")).toUpperCase();
  const amountCents = computePlanPriceCents(plan, resolvedCurrency, normalizedCycle);
  const subscription = cp.get("SELECT * FROM saas_subscriptions WHERE tenant_id = ? LIMIT 1", [tenant.id]);

  const invoiceNumber = generateInvoiceNumber();
  const insert = cp.run(
    `
    INSERT INTO saas_invoices (
      invoice_number, tenant_id, subscription_id, plan_code, provider,
      billing_cycle, currency, amount_cents, status, payment_method, reference_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `,
    [
      invoiceNumber,
      tenant.id,
      subscription?.id || null,
      plan.code,
      normalizedProvider,
      normalizedCycle,
      resolvedCurrency,
      amountCents,
      normalizedProvider === "manual" ? "manual_transfer" : normalizedProvider,
      String(referenceNote || "").slice(0, 240)
    ]
  );

  const invoice = cp.get("SELECT * FROM saas_invoices WHERE id = ?", [insert.lastInsertRowid]);

  if (normalizedProvider === "manual") {
    return {
      invoice,
      checkout: {
        provider: "manual",
        checkoutUrl: null,
        instructionsAr:
          "تم تسجيل طلب التفعيل اليدوي (إنستاباي / فودافون كاش / تحويل بنكي). أرسل رقم الفاتورة مع إيصال التحويل لتفعيل اشتراكك فوراً.",
        instructionsEn:
          "Manual bank/Instapay/wallet transfer invoice created. Share your invoice number and transfer receipt with support for immediate activation."
      }
    };
  }

  const checkout = normalizedProvider === "paymob"
    ? await createPaymobCheckout({ tenant, plan, invoice, billingCycle: normalizedCycle })
    : await createGlobalCheckout({ provider: normalizedProvider, tenant, plan, invoice, billingCycle: normalizedCycle });

  if (checkout.providerReference) {
    cp.run(
      "UPDATE saas_invoices SET provider_payment_id = ? WHERE id = ?",
      [checkout.providerReference, invoice.id]
    );
  }

  return { invoice, checkout };
}

function processVerifiedWebhookEvent(normalizedEvent, rawPayload) {
  const cp = getControlPlaneDb();
  const payloadHash = crypto
    .createHash("sha256")
    .update(Buffer.isBuffer(rawPayload) ? rawPayload : JSON.stringify(rawPayload || {}))
    .digest("hex");

  const tx = cp.transaction(() => {
    const existing = cp.get(
      "SELECT id, status FROM saas_webhook_events WHERE provider = ? AND event_id = ? LIMIT 1",
      [normalizedEvent.provider, normalizedEvent.eventId]
    );
    if (existing) {
      return { duplicate: true, eventId: normalizedEvent.eventId, status: existing.status };
    }

    let invoice = null;
    if (normalizedEvent.invoiceNumber) {
      invoice = cp.get(
        "SELECT * FROM saas_invoices WHERE invoice_number = ? LIMIT 1",
        [normalizedEvent.invoiceNumber]
      );
    }

    const tenantId = invoice?.tenant_id || normalizedEvent.tenantId || null;
    if (!tenantId) {
      cp.run(
        `
        INSERT INTO saas_webhook_events (provider, event_id, event_type, payload_hash, status, error_message)
        VALUES (?, ?, ?, ?, 'ignored', 'No matching invoice or tenant')
        `,
        [normalizedEvent.provider, normalizedEvent.eventId, normalizedEvent.eventType, payloadHash]
      );
      return { duplicate: false, ignored: true };
    }

    const now = new Date();
    if (normalizedEvent.eventType === "payment_succeeded") {
      const planCode = invoice?.plan_code || normalizedEvent.planCode || "business";
      const billingCycle = invoice?.billing_cycle || normalizedEvent.billingCycle || "monthly";
      const periodDays = billingCycle === "yearly" ? 365 : 30;
      const periodEndIso = addDaysIso(now, periodDays);
      const graceUntilIso = addDaysIso(new Date(periodEndIso), GRACE_DAYS_DEFAULT);

      if (invoice) {
        cp.run(
          `
          UPDATE saas_invoices
          SET status = 'paid',
              provider_payment_id = COALESCE(?, provider_payment_id),
              payment_method = COALESCE(?, payment_method),
              paid_at = CURRENT_TIMESTAMP
          WHERE id = ?
          `,
          [normalizedEvent.providerPaymentId, normalizedEvent.paymentMethod, invoice.id]
        );
      }

      const sub = cp.get("SELECT id FROM saas_subscriptions WHERE tenant_id = ? LIMIT 1", [tenantId]);
      if (sub) {
        cp.run(
          `
          UPDATE saas_subscriptions
          SET plan_code = ?,
              provider = ?,
              provider_customer_id = COALESCE(?, provider_customer_id),
              provider_subscription_id = COALESCE(?, provider_subscription_id),
              billing_cycle = ?,
              currency = ?,
              amount_cents = ?,
              status = 'active',
              current_period_start = ?,
              current_period_end = ?,
              grace_until = ?,
              canceled_at = NULL,
              updated_at = CURRENT_TIMESTAMP
          WHERE tenant_id = ?
          `,
          [
            planCode,
            normalizedEvent.provider,
            normalizedEvent.providerCustomerId,
            normalizedEvent.providerSubscriptionId,
            billingCycle,
            invoice?.currency || normalizedEvent.currency || "EGP",
            invoice?.amount_cents ?? normalizedEvent.amountCents ?? 0,
            now.toISOString(),
            periodEndIso,
            graceUntilIso,
            tenantId
          ]
        );
      }
    } else if (normalizedEvent.eventType === "payment_failed") {
      if (invoice) {
        cp.run("UPDATE saas_invoices SET status = 'failed' WHERE id = ?", [invoice.id]);
      }
      const graceUntilIso = addDaysIso(now, GRACE_DAYS_DEFAULT);
      cp.run(
        `
        UPDATE saas_subscriptions
        SET status = 'past_due',
            grace_until = COALESCE(grace_until, ?),
            updated_at = CURRENT_TIMESTAMP
        WHERE tenant_id = ?
        `,
        [graceUntilIso, tenantId]
      );
    } else if (normalizedEvent.eventType === "subscription_canceled") {
      cp.run(
        `
        UPDATE saas_subscriptions
        SET status = 'canceled',
            canceled_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE tenant_id = ?
        `,
        [tenantId]
      );
    } else if (normalizedEvent.eventType === "payment_refunded" && invoice) {
      cp.run("UPDATE saas_invoices SET status = 'refunded' WHERE id = ?", [invoice.id]);
    }

    cp.run(
      `
      INSERT INTO saas_webhook_events (provider, event_id, event_type, payload_hash, status)
      VALUES (?, ?, ?, ?, 'processed')
      `,
      [normalizedEvent.provider, normalizedEvent.eventId, normalizedEvent.eventType, payloadHash]
    );

    return {
      duplicate: false,
      processed: true,
      tenantId,
      eventType: normalizedEvent.eventType
    };
  });

  return tx();
}

function activateManualSubscription({
  tenantId,
  planCode,
  billingCycle = "monthly",
  currency = "EGP",
  periodDays,
  paymentMethod = "instapay_manual",
  referenceNote = ""
}) {
  const cp = getControlPlaneDb();
  const tenant = cp.get("SELECT * FROM saas_tenants WHERE id = ? LIMIT 1", [tenantId]);
  if (!tenant) throw Object.assign(new Error("Tenant not found"), { status: 404 });

  const plan = cp.get("SELECT * FROM saas_plans WHERE code = ? LIMIT 1", [planCode]);
  if (!plan) throw Object.assign(new Error("Plan not found"), { status: 404 });

  const normalizedCycle = billingCycle === "yearly" ? "yearly" : "monthly";
  const resolvedDays = Number.isInteger(periodDays) && periodDays > 0
    ? periodDays
    : (normalizedCycle === "yearly" ? 365 : 30);
  const amountCents = computePlanPriceCents(plan, currency, normalizedCycle);
  const now = new Date();
  const periodEndIso = addDaysIso(now, resolvedDays);
  const graceUntilIso = addDaysIso(new Date(periodEndIso), GRACE_DAYS_DEFAULT);

  const tx = cp.transaction(() => {
    const sub = cp.get("SELECT id FROM saas_subscriptions WHERE tenant_id = ? LIMIT 1", [tenantId]);
    if (sub) {
      cp.run(
        `
        UPDATE saas_subscriptions
        SET plan_code = ?,
            provider = 'manual',
            billing_cycle = ?,
            currency = ?,
            amount_cents = ?,
            status = 'active',
            current_period_start = ?,
            current_period_end = ?,
            grace_until = ?,
            canceled_at = NULL,
            updated_at = CURRENT_TIMESTAMP
        WHERE tenant_id = ?
        `,
        [
          plan.code,
          normalizedCycle,
          String(currency || "EGP").toUpperCase(),
          amountCents,
          now.toISOString(),
          periodEndIso,
          graceUntilIso,
          tenantId
        ]
      );
    }

    const invoiceNumber = generateInvoiceNumber();
    cp.run(
      `
      INSERT INTO saas_invoices (
        invoice_number, tenant_id, subscription_id, plan_code, provider,
        billing_cycle, currency, amount_cents, status, payment_method, reference_note, paid_at
      ) VALUES (?, ?, ?, ?, 'manual', ?, ?, ?, 'paid', ?, ?, CURRENT_TIMESTAMP)
      `,
      [
        invoiceNumber,
        tenantId,
        sub?.id || null,
        plan.code,
        normalizedCycle,
        String(currency || "EGP").toUpperCase(),
        amountCents,
        paymentMethod,
        String(referenceNote || "Platform admin manual activation").slice(0, 240)
      ]
    );

    return {
      subscription: cp.get("SELECT * FROM saas_subscriptions WHERE tenant_id = ?", [tenantId]),
      invoice: cp.get("SELECT * FROM saas_invoices WHERE invoice_number = ?", [invoiceNumber])
    };
  });

  return tx();
}

module.exports = {
  createCheckoutSession,
  processVerifiedWebhookEvent,
  activateManualSubscription
};
