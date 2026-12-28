"use strict";

const crypto = require("crypto");

/**
 * Paymob (Egypt / MENA) Payment Adapter — supports Cards, Meeza, Mobile Wallets
 * (Vodafone Cash / Orange / Etisalat), and Fawry via Paymob Unified Checkout Intention API.
 */

const PAYMOB_HMAC_FIELDS = [
  "amount_cents",
  "created_at",
  "currency",
  "error_occured",
  "has_parent_transaction",
  "id",
  "integration_id",
  "is_3d_secure",
  "is_auth",
  "is_capture",
  "is_refunded",
  "is_standalone_payment",
  "is_voided",
  "order.id",
  "owner",
  "pending",
  "source_data.pan",
  "source_data.sub_type",
  "source_data.type",
  "success"
];

function readNestedField(obj, dottedPath) {
  const parts = dottedPath.split(".");
  let current = obj;
  for (const part of parts) {
    if (current === null || current === undefined) return "";
    current = current[part];
  }
  if (current === null || current === undefined) return "";
  return String(current);
}

function computePaymobHmac(txObj, hmacSecret) {
  const concatenated = PAYMOB_HMAC_FIELDS.map((field) => readNestedField(txObj, field)).join("");
  return crypto.createHmac("sha512", String(hmacSecret)).update(concatenated).digest("hex");
}

function verifyPaymobHmac(txObj, receivedHmac, hmacSecret = process.env.PAYMOB_HMAC_SECRET) {
  if (!txObj || typeof txObj !== "object" || !receivedHmac || !hmacSecret) {
    return false;
  }
  const expected = computePaymobHmac(txObj, hmacSecret);
  const a = Buffer.from(String(receivedHmac).trim().toLowerCase(), "utf8");
  const b = Buffer.from(expected.toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function parsePaymobWebhook(payload) {
  const tx = payload?.obj || payload;
  const eventId = `paymob_${tx?.id || ""}_${tx?.success ? "ok" : "fail"}`;
  const invoiceNumber =
    tx?.order?.merchant_order_id ||
    tx?.payment_key_claims?.extra?.invoice_number ||
    tx?.special_reference ||
    "";

  const isSuccess = tx?.success === true || tx?.success === "true";
  const isRefunded = tx?.is_refunded === true || tx?.is_refunded === "true";
  const isVoided = tx?.is_voided === true || tx?.is_voided === "true";

  let normalizedType = "payment_failed";
  if (isRefunded || isVoided) normalizedType = "payment_refunded";
  else if (isSuccess) normalizedType = "payment_succeeded";

  return {
    provider: "paymob",
    eventId,
    eventType: normalizedType,
    invoiceNumber: String(invoiceNumber).trim(),
    providerPaymentId: tx?.id ? String(tx.id) : null,
    providerCustomerId: tx?.owner ? String(tx.owner) : null,
    amountCents: Number(tx?.amount_cents || 0),
    currency: String(tx?.currency || "EGP").toUpperCase(),
    paymentMethod: String(tx?.source_data?.type || tx?.source_data?.sub_type || "card")
  };
}

async function createPaymobCheckout({ tenant, plan, invoice, billingCycle, env = process.env }) {
  const secretKey = env.PAYMOB_SECRET_KEY;
  const publicKey = env.PAYMOB_PUBLIC_KEY;
  const integrationIdsRaw = env.PAYMOB_INTEGRATION_IDS || "";
  const integrationIds = integrationIdsRaw
    .split(",")
    .map((id) => Number(id.trim()))
    .filter((id) => Number.isInteger(id) && id > 0);

  if (!secretKey || !publicKey || integrationIds.length === 0) {
    if (env.SAAS_BILLING_SANDBOX === "true" || env.NODE_ENV === "test") {
      return {
        provider: "paymob",
        sandbox: true,
        checkoutUrl: `https://accept.paymob.com/unifiedcheckout/?publicKey=sandbox&invoice=${encodeURIComponent(invoice.invoice_number)}`,
        providerReference: `paymob_sbx_${invoice.invoice_number}`
      };
    }
    throw Object.assign(
      new Error("Paymob is not configured on this server (set PAYMOB_SECRET_KEY, PAYMOB_PUBLIC_KEY, PAYMOB_INTEGRATION_IDS)"),
      { status: 503 }
    );
  }

  const baseUrl = env.PAYMOB_API_BASE || "https://accept.paymob.com";
  const response = await fetch(`${baseUrl}/v1/intention/`, {
    method: "POST",
    headers: {
      Authorization: `Token ${secretKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      amount: invoice.amount_cents,
      currency: invoice.currency || "EGP",
      payment_methods: integrationIds,
      special_reference: invoice.invoice_number,
      items: [
        {
          name: `Magic Eye ERP — ${plan.name_en} (${billingCycle})`,
          amount: invoice.amount_cents,
          quantity: 1
        }
      ],
      billing_data: {
        first_name: tenant.owner_username || "Owner",
        last_name: tenant.company_name || "Workspace",
        email: tenant.owner_email,
        phone_number: tenant.phone || "+201000000000",
        country: "EG"
      },
      extras: {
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
    throw Object.assign(new Error(`Paymob checkout creation failed (${response.status}): ${errText.slice(0, 200)}`), {
      status: 502
    });
  }

  const data = await response.json();
  const clientSecret = data?.client_secret;
  if (!clientSecret) {
    throw Object.assign(new Error("Paymob did not return a client_secret"), { status: 502 });
  }

  return {
    provider: "paymob",
    sandbox: false,
    checkoutUrl: `${baseUrl}/unifiedcheckout/?publicKey=${encodeURIComponent(publicKey)}&clientSecret=${encodeURIComponent(clientSecret)}`,
    providerReference: String(data?.id || invoice.invoice_number)
  };
}

module.exports = {
  PAYMOB_HMAC_FIELDS,
  computePaymobHmac,
  verifyPaymobHmac,
  parsePaymobWebhook,
  createPaymobCheckout
};
