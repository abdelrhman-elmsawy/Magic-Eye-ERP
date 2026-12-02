"use strict";

const { toCents, fromCents } = require("./money");

function paymentError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function applyInstallmentPayment(db, installmentId, requestedAmount, branchId = null, actor = null) {
  const id = Number(installmentId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw paymentError("Invalid installment id", 400);
  }

  const hasBranchScope = Number.isSafeInteger(Number(branchId)) && Number(branchId) > 0;
  const branchPredicate = hasBranchScope ? " AND branch_id=?" : "";
  const branchParams = hasBranchScope ? [Number(branchId)] : [];

  return db.transaction(() => {
    const item = db.prepare(
      "SELECT id, total, paid, remaining, months FROM installments WHERE id=?" + branchPredicate + " LIMIT 1"
    ).get(id, ...branchParams);
    if (!item) {
      throw paymentError("Installment not found", 404);
    }

    let totalCents;
    let remainingCents;
    let paidCents;
    try {
      totalCents = toCents(item.total);
      remainingCents = toCents(item.remaining);
      paidCents = toCents(item.paid);
    } catch {
      throw paymentError("Installment balance is invalid", 409);
    }

    if (
      totalCents <= 0 ||
      remainingCents < 0 ||
      paidCents < 0 ||
      paidCents > totalCents ||
      paidCents + remainingCents !== totalCents
    ) {
      throw paymentError(
        "Installment balance is inconsistent. Reconcile the contract before recording another payment.",
        409
      );
    }

    const explicit = requestedAmount !== undefined &&
      requestedAmount !== null &&
      requestedAmount !== "";
    let amountCents;

    if (explicit) {
      const rawAmount = Number(requestedAmount);
      if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
        throw paymentError("Invalid payment amount", 400);
      }
      try {
        amountCents = toCents(rawAmount);
      } catch {
        throw paymentError("Invalid payment amount", 400);
      }
    } else {
      const months = Math.max(1, Math.trunc(Number(item.months) || 1));
      amountCents = toCents((remainingCents / 100) / months);
    }

    if (amountCents <= 0) {
      throw paymentError("Payment amount must be at least 0.01", 400);
    }
    if (amountCents > remainingCents) {
      throw paymentError("Payment amount cannot exceed the remaining balance", 400);
    }

    const nextPaidCents = paidCents + amountCents;
    const nextRemainingCents = remainingCents - amountCents;
    const updated = db.prepare(
      `
      UPDATE installments
      SET paid=?, remaining=?
      WHERE id=?${branchPredicate}
        AND CAST(ROUND(total * 100) AS INTEGER)=?
        AND CAST(ROUND(paid * 100) AS INTEGER)=?
        AND CAST(ROUND(remaining * 100) AS INTEGER)>=?
      `
    ).run(
      fromCents(nextPaidCents),
      fromCents(nextRemainingCents),
      id,
      ...branchParams,
      totalCents,
      paidCents,
      amountCents
    );

    if (updated.changes !== 1) {
      throw paymentError("Installment balance changed. Refresh and try again.", 409);
    }

    const actorId = Number.isSafeInteger(Number(actor?.id)) && Number(actor.id) > 0
      ? Number(actor.id)
      : null;
    const actorUsername = String(actor?.username || "").trim().slice(0, 100) || null;
    const ledgerEntry = db.prepare(
      `
      INSERT INTO installment_payments
      (
        installment_id, branch_id, amount, paid_before, paid_after,
        remaining_after, entry_type, created_by, created_by_username
      )
      VALUES (?, ?, ?, ?, ?, ?, 'payment', ?, ?)
      `
    ).run(
      id,
      hasBranchScope ? Number(branchId) : null,
      fromCents(amountCents),
      fromCents(paidCents),
      fromCents(nextPaidCents),
      fromCents(nextRemainingCents),
      actorId,
      actorUsername
    );

    return {
      amount: fromCents(amountCents),
      paid: fromCents(nextPaidCents),
      remaining: fromCents(nextRemainingCents),
      paymentId: ledgerEntry.lastInsertRowid
    };
  }).immediate();
}

module.exports = { applyInstallmentPayment };
