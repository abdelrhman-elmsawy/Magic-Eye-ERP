"use strict";

const express = require("express");
const router = express.Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);

const db = require("../db");
const auth = require("../middleware/auth");
const branchContext = require("../middleware/branchContext");
const { isFullAdminRole } = require("../utils/rolePolicy");
const logActivity = require("../utils/logger");

const ALLOWED_PARTY_TYPES = new Set(["customer", "supplier"]);
const ALLOWED_ENTRY_TYPES = new Set([
  "opening_balance",
  "invoice",
  "return",
  "payment",
  "receipt",
  "adjustment"
]);

function requireSubledgerRole(req, res, next) {
  const role = String(req.user?.role || "").toLowerCase();
  if (!isFullAdminRole(role) && role !== "accountant") {
    return res.status(403).json({
      success: false,
      message: "Insufficient permissions for financial subledgers"
    });
  }
  return next();
}

function getPartyBalanceCents(branchId, partyType, partyId) {
  const row = db
    .prepare(`
      SELECT COALESCE(SUM(debit_cents - credit_cents), 0) AS balance_cents
      FROM party_ledger_entries
      WHERE branch_id = ? AND party_type = ? AND party_id = ?
    `)
    .get(branchId, partyType, partyId);
  return Number(row?.balance_cents || 0);
}

function assertPartyBranchOwnership(partyType, partyId, branchId) {
  const table = partyType === "customer" ? "customers" : "suppliers";
  const row = db
    .prepare(`SELECT id, branch_id FROM ${table} WHERE id = ? LIMIT 1`)
    .get(partyId);
  // If a real party record exists in another branch, deny cross-branch access.
  if (row && Number(row.branch_id) !== Number(branchId)) {
    throw Object.assign(
      new Error(`${partyType === "customer" ? "Customer" : "Supplier"} not found in active branch`),
      { status: 404 }
    );
  }
}

router.use(auth, branchContext, requireSubledgerRole);

/* =========================
   PARTY PROFILES (CREDIT LIMITS)
========================= */

router.get("/profiles/:partyType/:partyId", (req, res) => {
  try {
    const partyType = String(req.params.partyType || "").toLowerCase();
    const partyId = Number(req.params.partyId);
    if (!ALLOWED_PARTY_TYPES.has(partyType) || !Number.isInteger(partyId) || partyId <= 0) {
      return res.status(400).json({ success: false, message: "Valid partyType and partyId are required" });
    }
    assertPartyBranchOwnership(partyType, partyId, req.branchId);
    const profile = db
      .prepare(`
        SELECT * FROM party_profiles
        WHERE branch_id = ? AND party_type = ? AND party_id = ?
      `)
      .get(req.branchId, partyType, partyId);
    return res.json({
      success: true,
      data: profile || {
        branch_id: req.branchId,
        party_type: partyType,
        party_id: partyId,
        credit_limit_cents: 0,
        opening_balance_cents: 0,
        opening_balance_date: null,
        payment_terms_days: 0
      }
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("GET PARTY PROFILE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load party profile" });
  }
});

router.put("/profiles/:partyType/:partyId", (req, res) => {
  try {
    const partyType = String(req.params.partyType || "").toLowerCase();
    const partyId = Number(req.params.partyId);
    if (!ALLOWED_PARTY_TYPES.has(partyType) || !Number.isInteger(partyId) || partyId <= 0) {
      return res.status(400).json({ success: false, message: "Valid partyType and partyId are required" });
    }
    assertPartyBranchOwnership(partyType, partyId, req.branchId);

    const creditLimitCents = Number(req.body?.credit_limit_cents ?? 0);
    const openingBalanceCents = Number(req.body?.opening_balance_cents ?? 0);
    const openingBalanceDate = req.body?.opening_balance_date
      ? String(req.body.opening_balance_date).trim()
      : null;
    const paymentTermsDays = Number(req.body?.payment_terms_days ?? 0);

    if (!Number.isInteger(creditLimitCents) || creditLimitCents < 0) {
      return res.status(400).json({ success: false, message: "credit_limit_cents must be a non-negative integer" });
    }
    if (!Number.isInteger(openingBalanceCents)) {
      return res.status(400).json({ success: false, message: "opening_balance_cents must be an integer" });
    }
    if (!Number.isInteger(paymentTermsDays) || paymentTermsDays < 0) {
      return res.status(400).json({ success: false, message: "payment_terms_days must be a non-negative integer" });
    }

    db.prepare(`
      INSERT INTO party_profiles (
        branch_id, party_type, party_id, credit_limit_cents,
        opening_balance_cents, opening_balance_date, payment_terms_days, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(branch_id, party_type, party_id)
      DO UPDATE SET
        credit_limit_cents = excluded.credit_limit_cents,
        opening_balance_cents = excluded.opening_balance_cents,
        opening_balance_date = excluded.opening_balance_date,
        payment_terms_days = excluded.payment_terms_days,
        updated_at = CURRENT_TIMESTAMP
    `).run(
      req.branchId,
      partyType,
      partyId,
      creditLimitCents,
      openingBalanceCents,
      openingBalanceDate,
      paymentTermsDays
    );

    const updated = db
      .prepare("SELECT * FROM party_profiles WHERE branch_id = ? AND party_type = ? AND party_id = ?")
      .get(req.branchId, partyType, partyId);
    logActivity(req.user, "UPDATE_PARTY_PROFILE", `Updated ${partyType} #${partyId} profile`, req.ip, req.branchId);
    return res.json({ success: true, data: updated });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("UPDATE PARTY PROFILE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to update party profile" });
  }
});

/* =========================
   PARTY LEDGER & STATEMENTS
========================= */

router.post("/entries", (req, res) => {
  try {
    const partyType = String(req.body?.party_type || "").toLowerCase();
    const partyId = Number(req.body?.party_id);
    const entryType = String(req.body?.entry_type || "").toLowerCase();
    const entryDate = String(req.body?.entry_date || new Date().toISOString().slice(0, 10)).trim();
    const debitCents = Number(req.body?.debit_cents ?? 0);
    const creditCents = Number(req.body?.credit_cents ?? 0);
    const referenceType = String(req.body?.reference_type || "").trim();
    const referenceId = req.body?.reference_id ? Number(req.body.reference_id) : null;
    const description = String(req.body?.description || "").trim();

    if (!ALLOWED_PARTY_TYPES.has(partyType) || !Number.isInteger(partyId) || partyId <= 0) {
      return res.status(400).json({ success: false, message: "Valid party_type and party_id are required" });
    }
    if (!ALLOWED_ENTRY_TYPES.has(entryType)) {
      return res.status(400).json({ success: false, message: "Valid entry_type is required" });
    }
    if (!Number.isInteger(debitCents) || !Number.isInteger(creditCents) || debitCents < 0 || creditCents < 0) {
      return res.status(400).json({ success: false, message: "debit_cents and credit_cents must be non-negative integers" });
    }
    if ((debitCents > 0) === (creditCents > 0)) {
      return res.status(400).json({ success: false, message: "Exactly one of debit_cents or credit_cents must be positive" });
    }

    const insertTx = db.transaction(() => {
      assertPartyBranchOwnership(partyType, partyId, req.branchId);
      if (partyType === "customer" && debitCents > 0) {
        const profile = db
          .prepare("SELECT credit_limit_cents FROM party_profiles WHERE branch_id = ? AND party_type = ? AND party_id = ?")
          .get(req.branchId, partyType, partyId);
        const creditLimit = Number(profile?.credit_limit_cents || 0);
        if (creditLimit > 0) {
          const currentBalance = getPartyBalanceCents(req.branchId, partyType, partyId);
          if (currentBalance + debitCents > creditLimit) {
            throw Object.assign(
              new Error(`Customer credit limit exceeded (limit: ${creditLimit}, projected: ${currentBalance + debitCents})`),
              { status: 409 }
            );
          }
        }
      }

      const result = db
        .prepare(`
          INSERT INTO party_ledger_entries (
            branch_id, party_type, party_id, entry_date, entry_type,
            reference_type, reference_id, debit_cents, credit_cents,
            description, actor_id, actor_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          req.branchId,
          partyType,
          partyId,
          entryDate,
          entryType,
          referenceType,
          referenceId,
          debitCents,
          creditCents,
          description,
          req.user?.id || null,
          req.user?.username || req.user?.name || null
        );
      return db.prepare("SELECT * FROM party_ledger_entries WHERE id = ?").get(result.lastInsertRowid);
    });

    const entry = insertTx.immediate();
    logActivity(req.user, "CREATE_SUBLEDGER_ENTRY", `Added ${entryType} for ${partyType} #${partyId}`, req.ip, req.branchId);
    return res.status(201).json({ success: true, data: entry });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("CREATE SUBLEDGER ENTRY ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create subledger entry" });
  }
});

router.get("/statement/:partyType/:partyId", (req, res) => {
  try {
    const partyType = String(req.params.partyType || "").toLowerCase();
    const partyId = Number(req.params.partyId);
    if (!ALLOWED_PARTY_TYPES.has(partyType) || !Number.isInteger(partyId) || partyId <= 0) {
      return res.status(400).json({ success: false, message: "Valid partyType and partyId are required" });
    }
    assertPartyBranchOwnership(partyType, partyId, req.branchId);

    const fromDate = req.query.from ? String(req.query.from).trim() : null;
    const toDate = req.query.to ? String(req.query.to).trim() : null;

    let openingBalanceCents = 0;
    if (fromDate) {
      const prior = db
        .prepare(`
          SELECT COALESCE(SUM(debit_cents - credit_cents), 0) AS bal
          FROM party_ledger_entries
          WHERE branch_id = ? AND party_type = ? AND party_id = ? AND entry_date < ?
        `)
        .get(req.branchId, partyType, partyId, fromDate);
      openingBalanceCents = Number(prior?.bal || 0);
    }

    const clauses = ["branch_id = ?", "party_type = ?", "party_id = ?"];
    const params = [req.branchId, partyType, partyId];
    if (fromDate) {
      clauses.push("entry_date >= ?");
      params.push(fromDate);
    }
    if (toDate) {
      clauses.push("entry_date <= ?");
      params.push(toDate);
    }

    const rows = db
      .prepare(`
        SELECT * FROM party_ledger_entries
        WHERE ${clauses.join(" AND ")}
        ORDER BY entry_date ASC, id ASC
      `)
      .all(...params);

    let running = openingBalanceCents;
    let totalDebit = 0;
    let totalCredit = 0;
    const lines = rows.map((row) => {
      totalDebit += row.debit_cents;
      totalCredit += row.credit_cents;
      running += row.debit_cents - row.credit_cents;
      return { ...row, running_balance_cents: running };
    });

    const today = new Date().toISOString().slice(0, 10);
    const overdueRow = db
      .prepare(`
        SELECT COUNT(*) AS overdue_count,
               COALESCE(SUM(amount_cents - paid_cents), 0) AS overdue_amount_cents
        FROM installment_schedules
        WHERE branch_id = ? AND party_type = ? AND party_id = ?
          AND status IN ('pending', 'partial', 'overdue')
          AND due_date < ?
      `)
      .get(req.branchId, partyType, partyId, today);

    return res.json({
      success: true,
      data: {
        party_type: partyType,
        party_id: partyId,
        opening_balance_cents: openingBalanceCents,
        total_debit_cents: totalDebit,
        total_credit_cents: totalCredit,
        closing_balance_cents: running,
        overdue_installments: {
          count: Number(overdueRow?.overdue_count || 0),
          amount_cents: Number(overdueRow?.overdue_amount_cents || 0)
        },
        entries: lines
      }
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("GET STATEMENT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to build party statement" });
  }
});

/* =========================
   INSTALLMENT SCHEDULES
========================= */

router.get("/schedules", (req, res) => {
  try {
    const clauses = ["branch_id = ?"];
    const params = [req.branchId];
    if (req.query.party_type && ALLOWED_PARTY_TYPES.has(String(req.query.party_type))) {
      clauses.push("party_type = ?");
      params.push(String(req.query.party_type));
    }
    if (req.query.party_id) {
      const partyId = Number(req.query.party_id);
      if (Number.isInteger(partyId) && partyId > 0) {
        clauses.push("party_id = ?");
        params.push(partyId);
      }
    }
    const rows = db
      .prepare(`
        SELECT * FROM installment_schedules
        WHERE ${clauses.join(" AND ")}
        ORDER BY due_date ASC, id ASC
      `)
      .all(...params);
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST SCHEDULES ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load installment schedules" });
  }
});

router.post("/schedules", (req, res) => {
  try {
    const partyType = String(req.body?.party_type || "").toLowerCase();
    const partyId = Number(req.body?.party_id);
    const dueDate = String(req.body?.due_date || "").trim();
    const amountCents = Number(req.body?.amount_cents);
    const documentId = req.body?.document_id ? Number(req.body.document_id) : null;
    const note = String(req.body?.note || "").trim();

    if (!ALLOWED_PARTY_TYPES.has(partyType) || !Number.isInteger(partyId) || partyId <= 0) {
      return res.status(400).json({ success: false, message: "Valid party_type and party_id are required" });
    }
    if (!dueDate) {
      return res.status(400).json({ success: false, message: "due_date is required" });
    }
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      return res.status(400).json({ success: false, message: "amount_cents must be a positive integer" });
    }
    assertPartyBranchOwnership(partyType, partyId, req.branchId);
    if (documentId !== null) {
      if (!Number.isInteger(documentId) || documentId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid document_id" });
      }
      const doc = db
        .prepare("SELECT id FROM commercial_documents WHERE id = ? AND branch_id = ?")
        .get(documentId, req.branchId);
      if (!doc) {
        return res.status(404).json({ success: false, message: "Document not found in active branch" });
      }
    }

    const result = db
      .prepare(`
        INSERT INTO installment_schedules (
          branch_id, party_type, party_id, document_id, due_date, amount_cents, paid_cents, status, note
        ) VALUES (?, ?, ?, ?, ?, ?, 0, 'pending', ?)
      `)
      .run(req.branchId, partyType, partyId, documentId, dueDate, amountCents, note);

    const created = db.prepare("SELECT * FROM installment_schedules WHERE id = ?").get(result.lastInsertRowid);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("CREATE SCHEDULE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create installment schedule" });
  }
});

router.post("/schedules/:id/pay", (req, res) => {
  try {
    const id = Number(req.params.id);
    const amountCents = Number(req.body?.amount_cents);
    const paymentDate = String(req.body?.payment_date || new Date().toISOString().slice(0, 10)).trim();

    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      return res.status(400).json({ success: false, message: "amount_cents must be a positive integer" });
    }

    const payTx = db.transaction(() => {
      const sched = db
        .prepare("SELECT * FROM installment_schedules WHERE id = ? AND branch_id = ?")
        .get(id, req.branchId);
      if (!sched) {
        throw Object.assign(new Error("Installment schedule not found in active branch"), { status: 404 });
      }
      const remaining = sched.amount_cents - sched.paid_cents;
      if (amountCents > remaining) {
        throw Object.assign(new Error(`Payment exceeds remaining balance (${remaining})`), { status: 409 });
      }

      const newPaid = sched.paid_cents + amountCents;
      const newStatus = newPaid >= sched.amount_cents ? "paid" : "partial";

      db.prepare(`
        UPDATE installment_schedules
        SET paid_cents = ?, status = ?
        WHERE id = ? AND branch_id = ?
      `).run(newPaid, newStatus, id, req.branchId);

      const entryType = sched.party_type === "customer" ? "receipt" : "payment";
      const debit = sched.party_type === "supplier" ? amountCents : 0;
      const credit = sched.party_type === "customer" ? amountCents : 0;

      db.prepare(`
        INSERT INTO party_ledger_entries (
          branch_id, party_type, party_id, entry_date, entry_type,
          reference_type, reference_id, debit_cents, credit_cents,
          description, actor_id, actor_name
        ) VALUES (?, ?, ?, ?, ?, 'installment_schedule', ?, ?, ?, ?, ?, ?)
      `).run(
        req.branchId,
        sched.party_type,
        sched.party_id,
        paymentDate,
        entryType,
        id,
        debit,
        credit,
        `Installment #${id} payment`,
        req.user?.id || null,
        req.user?.username || req.user?.name || null
      );

      return db.prepare("SELECT * FROM installment_schedules WHERE id = ?").get(id);
    });

    const updated = payTx.immediate();
    logActivity(req.user, "PAY_INSTALLMENT_SCHEDULE", `Paid ${amountCents} cents on schedule #${id}`, req.ip, req.branchId);
    return res.json({ success: true, data: updated });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("PAY SCHEDULE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to record installment payment" });
  }
});

module.exports = router;
