"use strict";

const express = require("express");
const router = express.Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);

const db = require("../db");
const auth = require("../middleware/auth");
const branchContext = require("../middleware/branchContext");
const { isFullAdminRole, normalizeRole } = require("../utils/rolePolicy");
const { toCents, fromCents } = require("../utils/money");
const logActivity = require("../utils/logger");

const KINDS = new Set(["cashbox", "bank"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function canReadTreasury(role) {
  const normalized = normalizeRole(role);
  return isFullAdminRole(normalized) || normalized === "accountant";
}

function requireTreasuryRead(req, res, next) {
  if (!canReadTreasury(req.user?.role)) {
    return res.status(403).json({
      success: false,
      message: "Treasury access is restricted to authorized financial roles"
    });
  }
  return next();
}

function requireTreasuryAdmin(req, res, next) {
  if (!isFullAdminRole(req.user?.role)) {
    return res.status(403).json({
      success: false,
      message: "Only owner, superadmin, or admin can modify treasury records"
    });
  }
  return next();
}

function getAccountBalanceCents(treasuryAccountId) {
  const row = db
    .prepare(`
      SELECT balance_after_cents
      FROM treasury_movements
      WHERE treasury_account_id = ?
      ORDER BY id DESC
      LIMIT 1
    `)
    .get(treasuryAccountId);
  return Number(row?.balance_after_cents || 0);
}

function generateJournalNumber(branchId) {
  const row = db
    .prepare("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM journal_entries")
    .get();
  return `JE-TR-B${branchId}-${String(Number(row?.next_id || 1)).padStart(6, "0")}`;
}

function postLinkedJournal({ branchId, entryDate, description, sourceType, debitAccountId, creditAccountId, amountCents, user, memo }) {
  const entryNumber = generateJournalNumber(branchId);
  const header = db
    .prepare(`
      INSERT INTO journal_entries (
        entry_number, branch_id, entry_date, description, status,
        source_type, currency_code, exchange_rate, created_by, created_by_name
      ) VALUES (?, ?, ?, ?, 'draft', ?, 'EGP', 1, ?, ?)
    `)
    .run(
      entryNumber,
      branchId,
      entryDate,
      description,
      sourceType,
      user?.id || null,
      user?.username || user?.name || null
    );

  const entryId = Number(header.lastInsertRowid);
  const insertLine = db.prepare(`
    INSERT INTO journal_lines (
      entry_id, account_id, branch_id, debit_cents, credit_cents,
      currency_code, exchange_rate, line_memo
    ) VALUES (?, ?, ?, ?, ?, 'EGP', 1, ?)
  `);

  insertLine.run(entryId, debitAccountId, branchId, amountCents, 0, memo || "");
  insertLine.run(entryId, creditAccountId, branchId, 0, amountCents, memo || "");

  db.prepare(`
    UPDATE journal_entries
    SET status = 'posted',
        posted_by = ?,
        posted_by_name = ?,
        posted_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(user?.id || null, user?.username || user?.name || null, entryId);

  return entryId;
}

router.use(auth, branchContext);

/* =========================
   CASHBOXES & BANK ACCOUNTS
========================= */

router.get("/accounts", requireTreasuryRead, (req, res) => {
  try {
    const accounts = db
      .prepare(`
        SELECT
          ta.*,
          aa.code AS gl_account_code,
          aa.name_ar AS gl_account_name_ar,
          aa.name_en AS gl_account_name_en
        FROM treasury_accounts ta
        LEFT JOIN accounting_accounts aa ON aa.id = ta.gl_account_id
        WHERE ta.branch_id = ?
        ORDER BY ta.kind ASC, ta.code ASC
      `)
      .all(req.branchId)
      .map((row) => {
        const balanceCents = getAccountBalanceCents(row.id);
        return {
          ...row,
          balance_cents: balanceCents,
          balance: fromCents(balanceCents)
        };
      });

    return res.json({ success: true, data: accounts });
  } catch (err) {
    console.error("LIST TREASURY ACCOUNTS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load treasury accounts" });
  }
});

router.post("/accounts", requireTreasuryAdmin, (req, res) => {
  try {
    const code = String(req.body?.code || "").trim();
    const nameAr = String(req.body?.name_ar || "").trim();
    const nameEn = String(req.body?.name_en || "").trim();
    const kind = String(req.body?.kind || "").trim().toLowerCase();
    const bankName = String(req.body?.bank_name || "").trim();
    const accountNumber = String(req.body?.account_number || "").trim();
    let glAccountId = req.body?.gl_account_id != null && req.body.gl_account_id !== ""
      ? Number(req.body.gl_account_id)
      : null;

    if (!code || !/^[A-Za-z0-9._-]{2,24}$/.test(code)) {
      return res.status(400).json({ success: false, message: "Valid treasury account code is required" });
    }
    if (!nameAr || !nameEn) {
      return res.status(400).json({ success: false, message: "Both Arabic and English names are required" });
    }
    if (!KINDS.has(kind)) {
      return res.status(400).json({ success: false, message: "kind must be 'cashbox' or 'bank'" });
    }

    if (glAccountId === null) {
      const defaultCode = kind === "cashbox" ? "1100" : "1110";
      const glRow = db.prepare("SELECT id FROM accounting_accounts WHERE code = ?").get(defaultCode);
      glAccountId = glRow?.id || null;
    } else {
      const glRow = db
        .prepare("SELECT id, is_active, allow_manual_posting FROM accounting_accounts WHERE id = ?")
        .get(glAccountId);
      if (!glRow || !glRow.is_active || !glRow.allow_manual_posting) {
        return res.status(400).json({ success: false, message: "Linked GL account must be active and postable" });
      }
    }

    const exists = db.prepare("SELECT id FROM treasury_accounts WHERE code = ?").get(code);
    if (exists) {
      return res.status(409).json({ success: false, message: "Treasury account code already exists" });
    }

    const result = db
      .prepare(`
        INSERT INTO treasury_accounts (
          branch_id, code, name_ar, name_en, kind, gl_account_id,
          bank_name, account_number, currency_code, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'EGP', 1)
      `)
      .run(req.branchId, code, nameAr, nameEn, kind, glAccountId, bankName, accountNumber);

    const created = db.prepare("SELECT * FROM treasury_accounts WHERE id = ?").get(result.lastInsertRowid);
    logActivity(
      req.user,
      "CREATE_TREASURY_ACCOUNT",
      `Created ${kind} ${created.code} (${created.name_en})`,
      req.ip,
      req.branchId
    );

    return res.status(201).json({
      success: true,
      data: { ...created, balance_cents: 0, balance: 0 }
    });
  } catch (err) {
    console.error("CREATE TREASURY ACCOUNT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create treasury account" });
  }
});

/* =========================
   TREASURY MOVEMENTS
========================= */

router.get("/movements", requireTreasuryRead, (req, res) => {
  try {
    const accountIdRaw = req.query.treasuryAccountId ?? req.query.treasury_account_id;
    const conditions = ["tm.branch_id = ?"];
    const params = [req.branchId];

    if (accountIdRaw !== undefined && accountIdRaw !== "") {
      const accountId = Number(accountIdRaw);
      if (!Number.isInteger(accountId) || accountId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid treasuryAccountId" });
      }
      conditions.push("tm.treasury_account_id = ?");
      params.push(accountId);
    }

    const rows = db
      .prepare(`
        SELECT
          tm.*,
          ta.code AS treasury_code,
          ta.name_ar AS treasury_name_ar,
          ta.name_en AS treasury_name_en,
          ta.kind AS treasury_kind,
          aa.code AS counter_account_code,
          je.entry_number AS journal_entry_number
        FROM treasury_movements tm
        JOIN treasury_accounts ta ON ta.id = tm.treasury_account_id
        LEFT JOIN accounting_accounts aa ON aa.id = tm.counter_account_id
        LEFT JOIN journal_entries je ON je.id = tm.journal_entry_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY tm.id DESC
        LIMIT 200
      `)
      .all(...params)
      .map((row) => ({
        ...row,
        amount: fromCents(row.amount_cents),
        balance_before: fromCents(row.balance_before_cents),
        balance_after: fromCents(row.balance_after_cents)
      }));

    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST TREASURY MOVEMENTS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load treasury movements" });
  }
});

router.post("/movements", requireTreasuryAdmin, (req, res) => {
  try {
    const treasuryAccountId = Number(req.body?.treasury_account_id);
    const movementType = String(req.body?.movement_type || "").trim().toLowerCase();
    const counterAccountId = Number(req.body?.counter_account_id);
    const amountRaw = Number(req.body?.amount);
    const reference = String(req.body?.reference || "").trim();
    const note = String(req.body?.note || "").trim();
    const entryDate = String(req.body?.entry_date || new Date().toISOString().slice(0, 10)).trim();

    if (!Number.isInteger(treasuryAccountId) || treasuryAccountId <= 0) {
      return res.status(400).json({ success: false, message: "Valid treasury_account_id is required" });
    }
    if (!["receipt", "payment"].includes(movementType)) {
      return res.status(400).json({ success: false, message: "movement_type must be 'receipt' or 'payment'" });
    }
    if (!Number.isInteger(counterAccountId) || counterAccountId <= 0) {
      return res.status(400).json({ success: false, message: "Valid counter_account_id is required" });
    }
    if (!Number.isFinite(amountRaw) || amountRaw <= 0) {
      return res.status(400).json({ success: false, message: "amount must be a positive number" });
    }
    if (!DATE_RE.test(entryDate)) {
      return res.status(400).json({ success: false, message: "Valid entry_date (YYYY-MM-DD) is required" });
    }

    const amountCents = toCents(amountRaw);
    if (amountCents <= 0) {
      return res.status(400).json({ success: false, message: "amount must be at least 0.01" });
    }

    const moveTx = db.transaction(() => {
      const account = db
        .prepare("SELECT * FROM treasury_accounts WHERE id = ? AND branch_id = ?")
        .get(treasuryAccountId, req.branchId);
      if (!account) {
        const err = new Error("Treasury account not found in active branch");
        err.status = 404;
        throw err;
      }
      if (!account.is_active) {
        const err = new Error("Treasury account is inactive");
        err.status = 409;
        throw err;
      }
      if (!account.gl_account_id) {
        const err = new Error("Treasury account has no linked GL account");
        err.status = 400;
        throw err;
      }

      const counter = db
        .prepare("SELECT * FROM accounting_accounts WHERE id = ?")
        .get(counterAccountId);
      if (!counter || !counter.is_active || !counter.allow_manual_posting) {
        const err = new Error("Counter GL account must be active and postable");
        err.status = 400;
        throw err;
      }

      const beforeCents = getAccountBalanceCents(account.id);
      if (movementType === "payment" && beforeCents < amountCents) {
        const err = new Error("Insufficient treasury balance for payment");
        err.status = 409;
        throw err;
      }
      const afterCents = movementType === "receipt" ? beforeCents + amountCents : beforeCents - amountCents;

      const debitAccountId = movementType === "receipt" ? account.gl_account_id : counter.id;
      const creditAccountId = movementType === "receipt" ? counter.id : account.gl_account_id;
      const desc = note || `${movementType === "receipt" ? "Receipt into" : "Payment from"} ${account.code}`;

      const journalEntryId = postLinkedJournal({
        branchId: req.branchId,
        entryDate,
        description: desc,
        sourceType: `treasury_${movementType}`,
        debitAccountId,
        creditAccountId,
        amountCents,
        user: req.user,
        memo: reference || note
      });

      const insert = db
        .prepare(`
          INSERT INTO treasury_movements (
            treasury_account_id, branch_id, movement_type, amount_cents,
            balance_before_cents, balance_after_cents, counter_account_id,
            journal_entry_id, reference, note, actor_id, actor_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          account.id,
          req.branchId,
          movementType,
          amountCents,
          beforeCents,
          afterCents,
          counter.id,
          journalEntryId,
          reference,
          note,
          req.user?.id || null,
          req.user?.username || req.user?.name || null
        );

      return db.prepare("SELECT * FROM treasury_movements WHERE id = ?").get(insert.lastInsertRowid);
    });

    const created = moveTx.immediate();
    logActivity(
      req.user,
      movementType === "receipt" ? "TREASURY_RECEIPT" : "TREASURY_PAYMENT",
      `${movementType} ${fromCents(created.amount_cents)} EGP on treasury #${created.treasury_account_id}`,
      req.ip,
      req.branchId
    );

    return res.status(201).json({
      success: true,
      data: {
        ...created,
        amount: fromCents(created.amount_cents),
        balance_before: fromCents(created.balance_before_cents),
        balance_after: fromCents(created.balance_after_cents)
      }
    });
  } catch (err) {
    if (err?.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("TREASURY MOVEMENT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to record treasury movement" });
  }
});

router.post("/transfers", requireTreasuryAdmin, (req, res) => {
  try {
    const fromAccountId = Number(req.body?.from_account_id);
    const toAccountId = Number(req.body?.to_account_id);
    const amountRaw = Number(req.body?.amount);
    const reference = String(req.body?.reference || "").trim();
    const note = String(req.body?.note || "").trim();
    const entryDate = String(req.body?.entry_date || new Date().toISOString().slice(0, 10)).trim();

    if (!Number.isInteger(fromAccountId) || fromAccountId <= 0 || !Number.isInteger(toAccountId) || toAccountId <= 0) {
      return res.status(400).json({ success: false, message: "Valid from_account_id and to_account_id are required" });
    }
    if (fromAccountId === toAccountId) {
      return res.status(400).json({ success: false, message: "Source and destination accounts must be different" });
    }
    if (!Number.isFinite(amountRaw) || amountRaw <= 0) {
      return res.status(400).json({ success: false, message: "amount must be a positive number" });
    }
    if (!DATE_RE.test(entryDate)) {
      return res.status(400).json({ success: false, message: "Valid entry_date (YYYY-MM-DD) is required" });
    }

    const amountCents = toCents(amountRaw);
    const transferTx = db.transaction(() => {
      const fromAcc = db
        .prepare("SELECT * FROM treasury_accounts WHERE id = ? AND branch_id = ?")
        .get(fromAccountId, req.branchId);
      const toAcc = db
        .prepare("SELECT * FROM treasury_accounts WHERE id = ? AND branch_id = ?")
        .get(toAccountId, req.branchId);

      if (!fromAcc || !toAcc) {
        const err = new Error("Source or destination treasury account not found in active branch");
        err.status = 404;
        throw err;
      }
      if (!fromAcc.is_active || !toAcc.is_active) {
        const err = new Error("Both treasury accounts must be active");
        err.status = 409;
        throw err;
      }

      const fromBefore = getAccountBalanceCents(fromAcc.id);
      if (fromBefore < amountCents) {
        const err = new Error("Insufficient balance in source treasury account");
        err.status = 409;
        throw err;
      }
      const fromAfter = fromBefore - amountCents;
      const toBefore = getAccountBalanceCents(toAcc.id);
      const toAfter = toBefore + amountCents;

      let journalEntryId = null;
      if (fromAcc.gl_account_id && toAcc.gl_account_id) {
        journalEntryId = postLinkedJournal({
          branchId: req.branchId,
          entryDate,
          description: note || `Transfer from ${fromAcc.code} to ${toAcc.code}`,
          sourceType: "treasury_transfer",
          debitAccountId: toAcc.gl_account_id,
          creditAccountId: fromAcc.gl_account_id,
          amountCents,
          user: req.user,
          memo: reference || note
        });
      }

      const insertMove = db.prepare(`
        INSERT INTO treasury_movements (
          treasury_account_id, branch_id, movement_type, amount_cents,
          balance_before_cents, balance_after_cents, counter_account_id,
          journal_entry_id, reference, note, actor_id, actor_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const outRes = insertMove.run(
        fromAcc.id,
        req.branchId,
        "transfer_out",
        amountCents,
        fromBefore,
        fromAfter,
        toAcc.gl_account_id || null,
        journalEntryId,
        reference,
        note,
        req.user?.id || null,
        req.user?.username || req.user?.name || null
      );

      const inRes = insertMove.run(
        toAcc.id,
        req.branchId,
        "transfer_in",
        amountCents,
        toBefore,
        toAfter,
        fromAcc.gl_account_id || null,
        journalEntryId,
        reference,
        note,
        req.user?.id || null,
        req.user?.username || req.user?.name || null
      );

      return {
        journal_entry_id: journalEntryId,
        out_movement: db.prepare("SELECT * FROM treasury_movements WHERE id = ?").get(outRes.lastInsertRowid),
        in_movement: db.prepare("SELECT * FROM treasury_movements WHERE id = ?").get(inRes.lastInsertRowid)
      };
    });

    const outcome = transferTx.immediate();
    logActivity(
      req.user,
      "TREASURY_TRANSFER",
      `Transferred ${fromCents(amountCents)} EGP from #${fromAccountId} to #${toAccountId}`,
      req.ip,
      req.branchId
    );

    return res.status(201).json({
      success: true,
      data: outcome
    });
  } catch (err) {
    if (err?.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("TREASURY TRANSFER ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to transfer funds" });
  }
});

module.exports = router;
