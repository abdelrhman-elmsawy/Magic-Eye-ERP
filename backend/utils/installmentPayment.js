"use strict";

const { toCents, fromCents } = require("./money");

function paymentError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function applyInstallmentPayment(db, installmentId, requestedAmount, branchId = null, metadata = {}) {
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
      const hasSchedule = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='installment_schedule'").get());
      const nextDue = hasSchedule ? db.prepare("SELECT amount, paid_amount FROM installment_schedule WHERE installment_id=? AND CAST(ROUND(amount*100) AS INTEGER)>CAST(ROUND(paid_amount*100) AS INTEGER) ORDER BY due_date,sequence_no LIMIT 1").get(id) : null;
      amountCents = nextDue ? Math.min(remainingCents,toCents(nextDue.amount)-toCents(nextDue.paid_amount)) : toCents((remainingCents / 100) / months);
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
    let paymentId = null;
    const hasLedger = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='installment_payments'").get());
    if (hasLedger) {
      const paymentDate = metadata.paymentDate || db.prepare("SELECT date('now','localtime') AS today").get().today;
      const scopedBranchId = Number.isSafeInteger(Number(branchId)) && Number(branchId) > 0 ? Number(branchId) : 1;
      const info = db.prepare("INSERT INTO installment_payments (installment_id,branch_id,amount,payment_date,payment_type,note,created_by) VALUES (?,?,?,?,'payment',?,?)")
        .run(id,scopedBranchId,fromCents(amountCents),paymentDate,metadata.note || null,metadata.createdBy || null);
      paymentId = Number(info.lastInsertRowid);
      const collections = require("./installmentCollections");
      const scheduled = Boolean(db.prepare("SELECT 1 FROM installment_schedule WHERE installment_id=? LIMIT 1").get(id));
      const unallocated = collections.allocatePayment(db,paymentId,id,amountCents);
      if (scheduled && toCents(unallocated) > 0) throw paymentError("Payment exceeds the remaining scheduled amount. Reconcile the contract before recording it.",409);
    }
    return {
      paymentId,
      amount: fromCents(amountCents),
      paid: fromCents(nextPaidCents),
      remaining: fromCents(nextRemainingCents)
    };
  }).immediate();
}

module.exports = { applyInstallmentPayment };
