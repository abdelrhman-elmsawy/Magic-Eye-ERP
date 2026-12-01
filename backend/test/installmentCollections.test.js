const test = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { migrateInstallmentCollections } = require("../migrations/installmentCollections");
const {
  addMonthsClamped,
  createInstallmentSchedule,
  recordPayment,
  parseDate
} = require("../utils/installmentCollections");

function fixture() {
  const db = new Database(":memory:");
  db.exec(\`
    CREATE TABLE installments (
      id INTEGER PRIMARY KEY,
      branch_id INTEGER NOT NULL,
      total REAL NOT NULL,
      paid REAL NOT NULL,
      remaining REAL NOT NULL,
      months INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO installments (id,branch_id,total,paid,remaining,months)
      VALUES (1,1,100,20,80,3);
  \`);
  migrateInstallmentCollections(db);
  return db;
}

test("monthly schedule clamps month ends and preserves exact cents", () => {
  assert.equal(addMonthsClamped("2026-01-31",1),"2026-02-28");
  assert.equal(addMonthsClamped("2026-01-31",2),"2026-03-31");
  const db=fixture();
  try {
    const contract=db.prepare("SELECT * FROM installments WHERE id=1").get();
    const result=createInstallmentSchedule(db,contract,"2026-01-31");
    assert.deepEqual(result,{firstDueDate:"2026-01-31",installments:3});
    assert.deepEqual(
      db.prepare("SELECT due_date,amount,paid_amount FROM installment_schedule ORDER BY sequence_no").all(),
      [
        {due_date:"2026-01-31",amount:33.34,paid_amount:20},
        {due_date:"2026-02-28",amount:33.33,paid_amount:0},
        {due_date:"2026-03-31",amount:33.33,paid_amount:0}
      ]
    );
    const opening=db.prepare("SELECT payment_date,payment_type,amount FROM installment_payments WHERE installment_id=1").get();
    assert.deepEqual(opening,{payment_date:null,payment_type:"legacy_opening_balance",amount:20});
    assert.throws(()=>createInstallmentSchedule(db,contract,"2026-02-01"),/already exists/i);
  } finally { db.close(); }
});

test("dated payments are immutable receipts allocated to the oldest unpaid due amounts", () => {
  const db=fixture();
  try {
    const contract=db.prepare("SELECT * FROM installments WHERE id=1").get();
    createInstallmentSchedule(db,contract,"2026-01-31");
    const receipt=recordPayment(db,{
      installmentId:1,branchId:1,amount:15,paymentDate:"2026-02-02",
      note:"Cash desk",createdBy:7
    });
    assert.equal(receipt.amount,15);
    assert.deepEqual(
      db.prepare("SELECT amount,paid_amount FROM installment_schedule ORDER BY sequence_no").all(),
      [
        {amount:33.34,paid_amount:33.34},
        {amount:33.33,paid_amount:1.66},
        {amount:33.33,paid_amount:0}
      ]
    );
    assert.deepEqual(
      db.prepare("SELECT amount,payment_date,payment_type,note,created_by FROM installment_payments WHERE id=?").get(receipt.paymentId),
      {amount:15,payment_date:"2026-02-02",payment_type:"payment",note:"Cash desk",created_by:7}
    );
    assert.equal(db.prepare("SELECT SUM(amount) AS total FROM installment_payment_allocations WHERE payment_id=?").get(receipt.paymentId).total,15);
  } finally { db.close(); }
});

test("legacy migration is repeatable and never fabricates receipt dates", () => {
  const db=fixture();
  try {
    migrateInstallmentCollections(db);
    const rows=db.prepare("SELECT payment_date,payment_type,amount FROM installment_payments WHERE installment_id=1").all();
    assert.equal(rows.length,1);
    assert.equal(rows[0].payment_date,null);
    assert.equal(rows[0].amount,20);
  } finally { db.close(); }
});

test("invalid dates are rejected strictly", () => {
  for (const date of ["2026-02-30","2026-2-01","01-02-2026",""]) {
    assert.throws(()=>parseDate(date));
  }
});
