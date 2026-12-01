"use strict";
const { toCents, fromCents } = require("./money");
function collectionsError(message, status = 400) {
  const error = new Error(message); error.status = status; return error;
}
function parseDate(value) {
  const date = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw collectionsError("First due date must use YYYY-MM-DD format");
  const parsed = new Date(date + "T00:00:00.000Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw collectionsError("First due date is invalid");
  return date;
}
function addMonthsClamped(dateString, offset) {
  const [year, month, day] = dateString.split("-").map(Number);
  const targetMonth = month - 1 + offset;
  const targetYear = year + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  return [String(targetYear).padStart(4,"0"), String(normalizedMonth+1).padStart(2,"0"), String(Math.min(day,lastDay)).padStart(2,"0")].join("-");
}
function allocatePayment(db, paymentId, installmentId, amountCents) {
  let unallocated = amountCents;
  const rows = db.prepare("SELECT id, amount, paid_amount FROM installment_schedule WHERE installment_id=? AND CAST(ROUND(amount*100) AS INTEGER)>CAST(ROUND(paid_amount*100) AS INTEGER) ORDER BY due_date, sequence_no").all(installmentId);
  for (const row of rows) {
    if (unallocated <= 0) break;
    const dueCents = toCents(row.amount) - toCents(row.paid_amount);
    const applied = Math.min(unallocated, dueCents);
    if (applied <= 0) continue;
    db.prepare("UPDATE installment_schedule SET paid_amount=? WHERE id=?").run(fromCents(toCents(row.paid_amount)+applied),row.id);
    db.prepare("INSERT INTO installment_payment_allocations (payment_id,schedule_id,amount) VALUES (?,?,?)").run(paymentId,row.id,fromCents(applied));
    unallocated -= applied;
  }
  return fromCents(unallocated);
}
function createInstallmentSchedule(db, installment, firstDueDate) {
  const date = parseDate(firstDueDate);
  const existing = db.prepare("SELECT COUNT(*) AS count FROM installment_schedule WHERE installment_id=?").get(installment.id).count;
  if (existing > 0) throw collectionsError("An installment schedule already exists",409);
  const totalCents = toCents(installment.total);
  const paidCents = toCents(installment.paid || 0);
  const remainingCents = toCents(installment.remaining || 0);
  const months = Number(installment.months);
  if (!Number.isSafeInteger(months) || months<1 || months>600 || totalCents<=0 || paidCents<0 || remainingCents<0 || paidCents+remainingCents!==totalCents) throw collectionsError("Installment contract balance or duration is inconsistent; reconcile it before scheduling",409);
  const base = Math.floor(totalCents/months), remainder=totalCents-base*months;
  const insert=db.prepare("INSERT INTO installment_schedule (installment_id,branch_id,sequence_no,due_date,amount,paid_amount) VALUES (?,?,?,?,?,0)");
  for(let index=0;index<months;index+=1) {
    insert.run(installment.id,installment.branch_id,index+1,addMonthsClamped(date,index),fromCents(base+(index<remainder?1:0)));
  }
  const unallocated=db.prepare("SELECT p.id,p.amount FROM installment_payments p WHERE p.installment_id=? AND NOT EXISTS (SELECT 1 FROM installment_payment_allocations a WHERE a.payment_id=p.id) ORDER BY CASE WHEN p.payment_date IS NULL THEN 0 ELSE 1 END,p.payment_date,p.id").all(installment.id);
  for(const receipt of unallocated) {
    const unallocatedCents = toCents(allocatePayment(db,receipt.id,installment.id,toCents(receipt.amount)));
    if(unallocatedCents>0) throw collectionsError("Recorded payments exceed the scheduled contract value; reconcile the ledger before scheduling",409);
  }
  db.prepare("UPDATE installments SET first_due_date=? WHERE id=? AND branch_id=?").run(date,installment.id,installment.branch_id);
  return {firstDueDate:date,installments:months};
}
function recordPayment(db,{installmentId,branchId,amount,paymentDate,paymentType="payment",note=null,createdBy=null}) {
  const cents=toCents(amount); if(cents<=0) throw collectionsError("Payment amount must be at least 0.01");
  const date=parseDate(paymentDate);
  const info=db.prepare("INSERT INTO installment_payments (installment_id,branch_id,amount,payment_date,payment_type,note,created_by) VALUES (?,?,?,?,?,?,?)")
    .run(installmentId,branchId,fromCents(cents),date,paymentType,note,createdBy);
  const paymentId=Number(info.lastInsertRowid);
  const scheduled=db.prepare("SELECT COUNT(*) AS count FROM installment_schedule WHERE installment_id=?").get(installmentId).count>0;
  const unallocated=allocatePayment(db,paymentId,installmentId,cents);
  if(scheduled && toCents(unallocated)>0) throw collectionsError("Payment exceeds the remaining scheduled amount; reconcile the contract before recording it",409);
  return {paymentId,amount:fromCents(cents),paymentDate:date};
}
module.exports={parseDate,addMonthsClamped,createInstallmentSchedule,recordPayment,allocatePayment,collectionsError};
