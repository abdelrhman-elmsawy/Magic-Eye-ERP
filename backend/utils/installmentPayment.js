"use strict";

const { toCents, fromCents } = require("./money");

function applyInstallmentPayment(db, installmentId, requestedAmount) {
  const id = Number(installmentId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    const error = new Error("Invalid installment id"); error.status = 400; throw error;
  }

  return db.transaction(() => {
    const item = db.prepare("SELECT id, total, paid, remaining, months FROM installments WHERE id=? LIMIT 1").get(id);
    if (!item) {
      const error = new Error("Installment not found"); error.status = 404; throw error;
    }

    let remainingCents;
    let paidCents;
    try {
      remainingCents = toCents(item.remaining);
      paidCents = toCents(item.paid);
    } catch {
      const error = new Error("Installment balance is invalid"); error.status = 409; throw error;
    }
    if (remainingCents < 0 || paidCents < 0) {
      const error = new Error("Installment balance is invalid"); error.status = 409; throw error;
    }

    const hasExplicitAmount = requestedAmount !== undefined && requestedAmount !== null && requestedAmount !== "";
    let amountCents;
    if (hasExplicitAmount) {
      const rawAmount = Number(requestedAmount);
      if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
        const error = new Error("Invalid payment amount"); error.status = 400; throw error;
      }
      amountCents = toCents(rawAmount);
    } else {
      const months = Math.max(1, Math.trunc(Number(item.months) || 1));
      // Match the existing UI rule: distribute the current remaining balance
      // across the configured month count, then normalize the result to cents.
      amountCents = toCents((remainingCents / 100) / months);
    }
    if (amountCents <= 0) {
      const error = new Error("Payment amount must be at least 0.01"); error.status = 400; throw error;
    }
    if (amountCents > remainingCents) {
      const error = new Error("Payment amount cannot exceed the remaining balance"); error.status = 400; throw error;
    }

    const nextPaidCents = paidCents + amountCents;
    const nextRemainingCents = remainingCents - amountCents;
    const updated = db.prepare("UPDATE installments SET paid=?, remaining=? WHERE id=? AND CAST(ROUND(remaining * 100) AS INTEGER)>=?").run(
      fromCents(nextPaidCents), fromCents(nextRemainingCents), id, amountCents
    );
    if (updated.changes !== 1) {
      const error = new Error("Installment balance changed. Refresh and try again."); error.status = 409; throw error;
    }
    return { amount: fromCents(amountCents), paid: fromCents(nextPaidCents), remaining: fromCents(nextRemainingCents) };
  }).immediate();
}

module.exports = { applyInstallmentPayment };
