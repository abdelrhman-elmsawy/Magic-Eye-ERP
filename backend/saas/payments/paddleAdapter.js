"use strict";

const crypto = require("crypto");

/**
 * Global / GCC Payment Adapter — supports Paddle Billing v2 (Merchant of Record)
 * and Lemon Squeezy with cryptographic HMAC-SHA256 webhook verification.
 */

function verifyPaddleSignature(
  rawBody,
  signatureHeader,
  webhookSecret = process.env.PADDLE_WEBHOOK_SECRET,
  options = {}
) {
  if (!rawBody || !signatureHeader || !webhookSecret) return false;

  const parts = {};
  for (const segment of String(signatureHeader).split(";")) {
    const [k, v] = segment.split("=").map((s) => s.trim());
    if (k && v) parts[k] = v;
  }

  const ts = Number(parts.ts);
  const h1 = parts.h1;
  if (!Number.isFinite(ts) || !h1) return false;

  const maxAgeSeconds = Number(options.maxAgeSeconds ?? 300);
  const nowSeconds = Math.floor((options.nowMs ?? Date.now()) / 1000);
  if (maxAgeSeconds > 0 && Math.abs(nowSeconds - ts) > maxAgeSeconds) {
    return false;
  }

  const payload = `${parts.ts}:${Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody)}`;
  const expected = crypto.createHmac("sha256", String(webhookSecret)).update(payload).digest("hex");

  const a = Buffer.from(h1.toLowerCase(), "utf8");
  const b = Buffer.from(expected.toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyLemonSqueezySignature(
  rawBody,
  signatureHeader,
  webhookSecret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET
) {
  if (!rawBody || !signatureHeader || !webhookSecret) return false;
  const payload = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), "utf8");
  const expected = crypto.createHmac("sha256", String(webhookSecret)).update(payload).digest("hex");

  const a = Buffer.from(String(signatureHeader).trim().toLowerCase(), "utf8");
  const b = Buffer.from(expected.toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function parsePaddleWebhook(body) {
  const eventTypeRaw = String(body?.event_type || "").toLowerCase();
  const data = body?.data || {};
  const custom = data?.custom_data || {};

  let normalizedType = "ignored";
  if (["transaction.completed", "transaction.paid", "subscription.activated"].includes(eventTypeRaw)) {
    normalizedType = "payment_succeeded";
  } else if (["transaction.payment_failed", "subscription.past_due"].includes(eventTypeRaw)) {
    normalizedType = "payment_failed";
  } else if (eventTypeRaw === "subscription.canceled") {
    normalizedType = "subscription_canceled";
  }

  return {
    provider: "paddle",
    eventId: String(body?.event_id || `paddle_${data?.id || Date.now()}_${eventTypeRaw}`),
    eventType: normalizedType,
    invoiceNumber: String(custom.invoice_number || "").trim(),
    tenantId: custom.tenant_id ? String(custom.tenant_id) : null,
    planCode: custom.plan_code ? String(custom.plan_code) : null,
    billingCycle: custom.billing_cycle === "yearly" ? "yearly" : "monthly",
    providerPaymentId: data?.id ? String(data.id) : null,
    providerCustomerId: data?.customer_id ? String(data.customer_id) : null,
    providerSubscriptionId: data?.subscription_id ? String(data.subscription_id) : null,
    amountCents: Number(data?.details?.totals?.total || 0),
    currency: String(data?.currency_code || "USD").toUpperCase(),
    paymentMethod: "paddle_global"
  };
}

function parseLemonSqueezyWebhook(body) {
  const eventName = String(body?.meta?.event_name || "").toLowerCase();
  const custom = body?.meta?.custom_data || {};
  const attrs = body?.data?.attributes || {};

  let normalizedType = "ignored";
  if (["order_created", "subscription_created", "subscription_payment_success"].includes(eventName)) {
    normalizedType = "payment_succeeded";
  } else if (eventName === "subscription_payment_failed") {
    normalizedType = "payment_failed";
  } else if (["subscription_cancelled", "subscription_expired"].includes(eventName)) {
    normalizedType = "subscription_canceled";
  }

  return {
    provider: "lemonsqueezy",
    eventId: String(body?.meta?.webhook_id || `ls_${body?.data?.id || Date.now()}_${eventName}`),
    eventType: normalizedType,
    invoiceNumber: String(custom.invoice_number || "").trim(),
    tenantId: custom.tenant_id ? String(custom.tenant_id) : null,
    planCode: custom.plan_code ? String(custom.plan_code) : null,
    billingCycle: custom.billing_cycle === "yearly" ? "yearly" : "monthly",
    providerPaymentId: body?.data?.id ? String(body.data.id) : null,
    providerCustomerId: attrs?.customer_id ? String(attrs.customer_id) : null,
    providerSubscriptionId: attrs?.subscription_id ? String(attrs.subscription_id) : null,
    amountCents: Number(attrs?.total || 0),
    currency: String(attrs?.currency || "USD").toUpperCase(),
    paymentMethod: "lemonsqueezy_global"
  };
}

async function createGlobalCheckout({ provider, tenant, plan, invoice, billingCycle, env = process.env }) {
  if (provider === "paddle") {
    const apiKey = env.PADDLE_API_KEY;
    const priceEnvKey = `PADDLE_PRICE_${plan.code.toUpperCase()}_${billingCycle.toUpperCase()}`;
    const priceId = env[priceEnvKey];

    if (!apiKey || !priceId) {
      if (env.SAAS_BILLING_SANDBOX === "true" || env.NODE_ENV === "test") {
        return {
          provider: "paddle",
          sandbox: true,
          checkoutUrl: `https://sandbox-buy.paddle.com/checkout?invoice=${encodeURIComponent(invoice.invoice_number)}&plan=${encodeURIComponent(plan.code)}`,
          providerReference: `paddle_sbx_${invoice.invoice_number}`
        };
      }
      throw Object.assign(
        new Error(`Paddle is not configured (set PADDLE_API_KEY and ${priceEnvKey})`),
        { status: 503 }
      );
    }

    const baseUrl = env.PADDLE_API_BASE || "https://api.paddle.com";
    const response = await fetch(`${baseUrl}/transactions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        items: [{ price_id: priceId, quantity: 1 }],
        custom_data: {
          tenant_id: tenant.id,
          tenant_slug: tenant.slug,
          invoice_number: invoice.invoice_number,
          plan_code: plan.code,
          billing_cycle: billingCycle
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw Object.assign(new Error(`Paddle checkout failed (${response.status}): ${errText.slice(0, 200)}`), {
        status: 502
      });
    }

    const data = await response.json();
    const url = data?.data?.checkout?.url;
    if (!url) {
      throw Object.assign(new Error("Paddle did not return a checkout URL"), { status: 502 });
    }
    return {
      provider: "paddle",
      sandbox: false,
      checkoutUrl: url,
      providerReference: String(data?.data?.id || invoice.invoice_number)
    };
  }

  if (provider === "lemonsqueezy") {
    const apiKey = env.LEMONSQUEEZY_API_KEY;
    const storeId = env.LEMONSQUEEZY_STORE_ID;
    const variantEnvKey = `LEMONSQUEEZY_VARIANT_${plan.code.toUpperCase()}_${billingCycle.toUpperCase()}`;
    const variantId = env[variantEnvKey];

    if (!apiKey || !storeId || !variantId) {
      if (env.SAAS_BILLING_SANDBOX === "true" || env.NODE_ENV === "test") {
        return {
          provider: "lemonsqueezy",
          sandbox: true,
          checkoutUrl: `https://magiceye.lemonsqueezy.com/checkout/sandbox?invoice=${encodeURIComponent(invoice.invoice_number)}`,
          providerReference: `ls_sbx_${invoice.invoice_number}`
        };
      }
      throw Object.assign(
        new Error(`Lemon Squeezy is not configured (set LEMONSQUEEZY_API_KEY, LEMONSQUEEZY_STORE_ID, and ${variantEnvKey})`),
        { status: 503 }
      );
    }

    const response = await fetch("https://api.lemonsqueezy.com/v1/checkouts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/vnd.api+json",
        "Content-Type": "application/vnd.api+json"
      },
      body: JSON.stringify({
        data: {
          type: "checkouts",
          attributes: {
            checkout_data: {
              email: tenant.owner_email,
              name: tenant.company_name,
              custom: {
                tenant_id: tenant.id,
                tenant_slug: tenant.slug,
                invoice_number: invoice.invoice_number,
                plan_code: plan.code,
                billing_cycle: billingCycle
              }
            }
          },
          relationships: {
            store: { data: { type: "stores", id: String(storeId) } },
            variant: { data: { type: "variants", id: String(variantId) } }
          }
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw Object.assign(new Error(`Lemon Squeezy checkout failed (${response.status}): ${errText.slice(0, 200)}`), {
        status: 502
      });
    }

    const data = await response.json();
    const url = data?.data?.attributes?.url;
    if (!url) {
      throw Object.assign(new Error("Lemon Squeezy did not return a checkout URL"), { status: 502 });
    }
    return {
      provider: "lemonsqueezy",
      sandbox: false,
      checkoutUrl: url,
      providerReference: String(data?.data?.id || invoice.invoice_number)
    };
  }

  throw Object.assign(new Error(`Unsupported global provider: ${provider}`), { status: 400 });
}

module.exports = {
  verifyPaddleSignature,
  verifyLemonSqueezySignature,
  parsePaddleWebhook,
  parseLemonSqueezyWebhook,
  createGlobalCheckout
};
