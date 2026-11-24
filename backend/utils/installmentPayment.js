"use strict";

function applyInstallmentPayment(db, installmentId, requestedAmount) {
  const id = Number(installmentId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    const error = new Error("Invalid installment id");
    error.status = 400;
    throw error;
  }

  return db.transaction(() => {
    const item = db.prepare(
      "SELECT id, total, paid, remaining, months FROM installments WHERE id=? LIMIT 1"
    ).get(id);

    if (!item) {
      const error = new Error("Installment not found");
      error.status = 404;
      throw error;
    }

    const hasExplicitAmount =
      requestedAmount !== undefined &&
      requestedAmount !== null &&
      requestedAmount !== "";

    const defaultAmount =
      Number(item.remaining) / Math.max(1, Number(item.months) || 1);

    const amount = hasExplicitAmount ? Number(requestedAmount) : defaultAmount;

    if (!Number.isFinite(amount) || amount <= 0) {
      const error = new Error("Invalid payment amount");
      error.status = 400;
      throw error;
    }

    if (amount > Number(item.remaining)) {
      const error = new Error("Payment amount cannot exceed the remaining balance");
      error.status = 400;
      throw error;
    }

    const updated = db.prepare(`
      UPDATE installments
      SET paid=paid+?, remaining=remaining-?
      WHERE id=? AND remaining>=?
    `).run(amount, amount, id, amount);

    if (updated.changes !== 1) {
      const error = new Error("Installment balance changed. Refresh and try again.");
      error.status = 409;
      throw error;
    }

    const fresh = db.prepare(
      "SELECT paid, remaining FROM installments WHERE id=?"
    ).get(id);

    return {
      amount,
      paid: Number(fresh.paid),
      remaining: Number(fresh.remaining)
    };
  }).immediate();
}

module.exports = { applyInstallmentPayment };
