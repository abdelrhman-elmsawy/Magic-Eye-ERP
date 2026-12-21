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

const ACCOUNT_TYPES = new Set(["asset", "liability", "equity", "revenue", "expense"]);
const NORMAL_BALANCES = new Set(["debit", "credit"]);
const JOURNAL_STATUSES = new Set(["draft", "posted", "reversed"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function canReadAccounting(role) {
  const normalized = normalizeRole(role);
  return isFullAdminRole(normalized) || normalized === "accountant";
}

function requireAccountingRead(req, res, next) {
  if (!canReadAccounting(req.user?.role)) {
    return res.status(403).json({
      success: false,
      message: "Accounting access is restricted to authorized financial roles"
    });
  }
  return next();
}

function requireAccountingAdmin(req, res, next) {
  if (!isFullAdminRole(req.user?.role)) {
    return res.status(403).json({
      success: false,
      message: "Only owner, superadmin, or admin can modify accounting records"
    });
  }
  return next();
}

function generateEntryNumber(branchId) {
  const row = db
    .prepare("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM journal_entries")
    .get();
  const seq = String(Number(row?.next_id || 1)).padStart(6, "0");
  return `JE-B${branchId}-${seq}`;
}

function hydrateJournalEntry(entry) {
  const lines = db
    .prepare(`
      SELECT
        jl.id,
        jl.entry_id,
        jl.account_id,
        aa.code AS account_code,
        aa.name_ar AS account_name_ar,
        aa.name_en AS account_name_en,
        aa.account_type,
        jl.debit_cents,
        jl.credit_cents,
        jl.currency_code,
        jl.exchange_rate,
        jl.line_memo
      FROM journal_lines jl
      JOIN accounting_accounts aa ON aa.id = jl.account_id
      WHERE jl.entry_id = ?
      ORDER BY jl.id ASC
    `)
    .all(entry.id)
    .map((line) => ({
      ...line,
      debit: fromCents(line.debit_cents),
      credit: fromCents(line.credit_cents)
    }));

  const totalDebitCents = lines.reduce((sum, line) => sum + Number(line.debit_cents || 0), 0);
  const totalCreditCents = lines.reduce((sum, line) => sum + Number(line.credit_cents || 0), 0);

  return {
    ...entry,
    total_debit_cents: totalDebitCents,
    total_credit_cents: totalCreditCents,
    total_debit: fromCents(totalDebitCents),
    total_credit: fromCents(totalCreditCents),
    is_balanced: totalDebitCents > 0 && totalDebitCents === totalCreditCents,
    lines
  };
}

function parsePositiveCents(value) {
  if (value === undefined || value === null || value === "") return 0;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error("Line debit and credit amounts must be non-negative numbers");
  }
  return toCents(num);
}

router.use(auth, branchContext);

/* =========================
   CHART OF ACCOUNTS
========================= */

router.get("/accounts", requireAccountingRead, (req, res) => {
  try {
    const typeFilter = String(req.query.type || "").trim().toLowerCase();
    const activeOnly = String(req.query.activeOnly || "").toLowerCase() === "true";

    const conditions = [];
    const params = [];

    if (typeFilter) {
      if (!ACCOUNT_TYPES.has(typeFilter)) {
        return res.status(400).json({ success: false, message: "Invalid account type filter" });
      }
      conditions.push("account_type = ?");
      params.push(typeFilter);
    }

    if (activeOnly) {
      conditions.push("is_active = 1");
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const accounts = db
      .prepare(`
        SELECT id, code, name_ar, name_en, account_type, normal_balance,
               parent_id, currency_code, allow_manual_posting, is_active, is_system,
               created_at, updated_at
        FROM accounting_accounts
        ${where}
        ORDER BY code ASC
      `)
      .all(...params);

    return res.json({ success: true, data: accounts });
  } catch (err) {
    console.error("LIST ACCOUNTS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load chart of accounts" });
  }
});

router.post("/accounts", requireAccountingAdmin, (req, res) => {
  try {
    const code = String(req.body?.code || "").trim();
    const nameAr = String(req.body?.name_ar || "").trim();
    const nameEn = String(req.body?.name_en || "").trim();
    const accountType = String(req.body?.account_type || "").trim().toLowerCase();
    const normalBalance = String(
      req.body?.normal_balance || (["asset", "expense"].includes(accountType) ? "debit" : "credit")
    )
      .trim()
      .toLowerCase();
    const parentId = req.body?.parent_id != null && req.body.parent_id !== "" ? Number(req.body.parent_id) : null;
    const allowManualPosting = req.body?.allow_manual_posting === false || req.body?.allow_manual_posting === 0 ? 0 : 1;

    if (!code || !/^[A-Za-z0-9._-]{2,20}$/.test(code)) {
      return res.status(400).json({ success: false, message: "Valid account code is required" });
    }
    if (!nameAr || !nameEn) {
      return res.status(400).json({ success: false, message: "Both Arabic and English account names are required" });
    }
    if (!ACCOUNT_TYPES.has(accountType)) {
      return res.status(400).json({ success: false, message: "Invalid account_type" });
    }
    if (!NORMAL_BALANCES.has(normalBalance)) {
      return res.status(400).json({ success: false, message: "Invalid normal_balance" });
    }

    if (parentId !== null) {
      if (!Number.isInteger(parentId) || parentId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid parent_id" });
      }
      const parent = db.prepare("SELECT id FROM accounting_accounts WHERE id = ?").get(parentId);
      if (!parent) {
        return res.status(404).json({ success: false, message: "Parent account not found" });
      }
    }

    const existing = db.prepare("SELECT id FROM accounting_accounts WHERE code = ?").get(code);
    if (existing) {
      return res.status(409).json({ success: false, message: "Account code already exists" });
    }

    const result = db
      .prepare(`
        INSERT INTO accounting_accounts (
          code, name_ar, name_en, account_type, normal_balance,
          parent_id, currency_code, allow_manual_posting, is_active, is_system
        ) VALUES (?, ?, ?, ?, ?, ?, 'EGP', ?, 1, 0)
      `)
      .run(code, nameAr, nameEn, accountType, normalBalance, parentId, allowManualPosting);

    const created = db.prepare("SELECT * FROM accounting_accounts WHERE id = ?").get(result.lastInsertRowid);
    logActivity(
      req.user,
      "CREATE_ACCOUNT",
      `Created account ${created.code} (${created.name_en})`,
      req.ip,
      req.branchId
    );

    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error("CREATE ACCOUNT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create account" });
  }
});

router.put("/accounts/:id", requireAccountingAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid account id" });
    }

    const current = db.prepare("SELECT * FROM accounting_accounts WHERE id = ?").get(id);
    if (!current) {
      return res.status(404).json({ success: false, message: "Account not found" });
    }

    const nameAr = req.body?.name_ar !== undefined ? String(req.body.name_ar).trim() : current.name_ar;
    const nameEn = req.body?.name_en !== undefined ? String(req.body.name_en).trim() : current.name_en;
    const isActive =
      req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : current.is_active;
    const allowManualPosting =
      req.body?.allow_manual_posting !== undefined
        ? (req.body.allow_manual_posting ? 1 : 0)
        : current.allow_manual_posting;

    if (!nameAr || !nameEn) {
      return res.status(400).json({ success: false, message: "Both Arabic and English account names are required" });
    }

    db.prepare(`
      UPDATE accounting_accounts
      SET name_ar = ?, name_en = ?, is_active = ?, allow_manual_posting = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(nameAr, nameEn, isActive, allowManualPosting, id);

    const updated = db.prepare("SELECT * FROM accounting_accounts WHERE id = ?").get(id);
    logActivity(
      req.user,
      "UPDATE_ACCOUNT",
      `Updated account ${updated.code}`,
      req.ip,
      req.branchId
    );

    return res.json({ success: true, data: updated });
  } catch (err) {
    console.error("UPDATE ACCOUNT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to update account" });
  }
});

/* =========================
   GENERAL JOURNAL ENTRIES
========================= */

router.get("/journals", requireAccountingRead, (req, res) => {
  try {
    const statusFilter = String(req.query.status || "").trim().toLowerCase();
    const from = String(req.query.from || "").trim();
    const to = String(req.query.to || "").trim();

    const conditions = ["branch_id = ?"];
    const params = [req.branchId];

    if (statusFilter) {
      if (!JOURNAL_STATUSES.has(statusFilter)) {
        return res.status(400).json({ success: false, message: "Invalid journal status filter" });
      }
      conditions.push("status = ?");
      params.push(statusFilter);
    }
    if (from && DATE_RE.test(from)) {
      conditions.push("entry_date >= ?");
      params.push(from);
    }
    if (to && DATE_RE.test(to)) {
      conditions.push("entry_date <= ?");
      params.push(to);
    }

    const entries = db
      .prepare(`
        SELECT *
        FROM journal_entries
        WHERE ${conditions.join(" AND ")}
        ORDER BY entry_date DESC, id DESC
        LIMIT 200
      `)
      .all(...params)
      .map(hydrateJournalEntry);

    return res.json({ success: true, data: entries });
  } catch (err) {
    console.error("LIST JOURNALS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load journal entries" });
  }
});

router.post("/journals", requireAccountingAdmin, (req, res) => {
  try {
    const entryDate = String(req.body?.entry_date || "").trim();
    const description = String(req.body?.description || "").trim();
    const currencyCode = String(req.body?.currency_code || "EGP").trim().toUpperCase();
    const exchangeRate = req.body?.exchange_rate !== undefined ? Number(req.body.exchange_rate) : 1;
    const rawLines = Array.isArray(req.body?.lines) ? req.body.lines : [];

    if (!DATE_RE.test(entryDate)) {
      return res.status(400).json({ success: false, message: "Valid entry_date (YYYY-MM-DD) is required" });
    }
    if (!description) {
      return res.status(400).json({ success: false, message: "Journal entry description is required" });
    }
    if (currencyCode !== "EGP") {
      return res.status(400).json({ success: false, message: "Only base currency EGP is currently enabled" });
    }
    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
      return res.status(400).json({ success: false, message: "exchange_rate must be a positive number" });
    }
    if (rawLines.length < 2) {
      return res.status(400).json({ success: false, message: "At least two journal lines are required" });
    }

    let preparedLines;
    try {
      preparedLines = rawLines.map((line) => {
        const accountId = Number(line?.account_id);
        if (!Number.isInteger(accountId) || accountId <= 0) {
          throw new Error("Each journal line requires a valid account_id");
        }
        const debitCents = parsePositiveCents(line?.debit);
        const creditCents = parsePositiveCents(line?.credit);
        if ((debitCents > 0 && creditCents > 0) || (debitCents === 0 && creditCents === 0)) {
          throw new Error("Each journal line must have either a positive debit or a positive credit (not both)");
        }
        return {
          account_id: accountId,
          debit_cents: debitCents,
          credit_cents: creditCents,
          line_memo: String(line?.line_memo || "").trim()
        };
      });
    } catch (validationErr) {
      return res.status(400).json({ success: false, message: validationErr.message });
    }

    const totalDebit = preparedLines.reduce((sum, l) => sum + l.debit_cents, 0);
    const totalCredit = preparedLines.reduce((sum, l) => sum + l.credit_cents, 0);
    if (totalDebit <= 0 || totalDebit !== totalCredit) {
      return res.status(400).json({
        success: false,
        message: "Journal entry is not balanced: total debit must equal total credit"
      });
    }

    const findAccount = db.prepare("SELECT id, code, is_active, allow_manual_posting FROM accounting_accounts WHERE id = ?");
    for (const line of preparedLines) {
      const account = findAccount.get(line.account_id);
      if (!account) {
        return res.status(400).json({ success: false, message: `Account id ${line.account_id} does not exist` });
      }
      if (!account.is_active) {
        return res.status(400).json({ success: false, message: `Account ${account.code} is inactive` });
      }
      if (!account.allow_manual_posting) {
        return res.status(400).json({
          success: false,
          message: `Account ${account.code} is a header/non-postable account`
        });
      }
    }

    const createTx = db.transaction(() => {
      const entryNumber = generateEntryNumber(req.branchId);
      const insertEntry = db
        .prepare(`
          INSERT INTO journal_entries (
            entry_number, branch_id, entry_date, description, status,
            source_type, currency_code, exchange_rate, created_by, created_by_name
          ) VALUES (?, ?, ?, ?, 'draft', 'manual', ?, ?, ?, ?)
        `)
        .run(
          entryNumber,
          req.branchId,
          entryDate,
          description,
          currencyCode,
          exchangeRate,
          req.user?.id || null,
          req.user?.username || req.user?.name || null
        );

      const entryId = Number(insertEntry.lastInsertRowid);
      const insertLine = db.prepare(`
        INSERT INTO journal_lines (
          entry_id, account_id, branch_id, debit_cents, credit_cents,
          currency_code, exchange_rate, line_memo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const line of preparedLines) {
        insertLine.run(
          entryId,
          line.account_id,
          req.branchId,
          line.debit_cents,
          line.credit_cents,
          currencyCode,
          exchangeRate,
          line.line_memo
        );
      }

      return db.prepare("SELECT * FROM journal_entries WHERE id = ?").get(entryId);
    });

    const created = createTx.immediate();
    logActivity(
      req.user,
      "CREATE_JOURNAL_DRAFT",
      `Created draft journal entry ${created.entry_number}`,
      req.ip,
      req.branchId
    );

    return res.status(201).json({ success: true, data: hydrateJournalEntry(created) });
  } catch (err) {
    console.error("CREATE JOURNAL ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create journal entry" });
  }
});

router.post("/journals/:id/post", requireAccountingAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid journal entry id" });
    }

    const postTx = db.transaction(() => {
      const entry = db
        .prepare("SELECT * FROM journal_entries WHERE id = ? AND branch_id = ?")
        .get(id, req.branchId);

      if (!entry) {
        const err = new Error("Journal entry not found in active branch");
        err.status = 404;
        throw err;
      }
      if (entry.status !== "draft") {
        const err = new Error(`Only draft entries can be posted (current status: ${entry.status})`);
        err.status = 409;
        throw err;
      }

      const totals = db
        .prepare(`
          SELECT
            COUNT(*) AS line_count,
            COALESCE(SUM(debit_cents), 0) AS total_debit,
            COALESCE(SUM(credit_cents), 0) AS total_credit
          FROM journal_lines
          WHERE entry_id = ?
        `)
        .get(id);

      if (
        Number(totals?.line_count || 0) < 2 ||
        Number(totals?.total_debit || 0) <= 0 ||
        Number(totals?.total_debit || 0) !== Number(totals?.total_credit || 0)
      ) {
        const err = new Error("Journal entry is unbalanced and cannot be posted");
        err.status = 400;
        throw err;
      }

      db.prepare(`
        UPDATE journal_entries
        SET status = 'posted',
            posted_by = ?,
            posted_by_name = ?,
            posted_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(req.user?.id || null, req.user?.username || req.user?.name || null, id);

      return db.prepare("SELECT * FROM journal_entries WHERE id = ?").get(id);
    });

    const posted = postTx.immediate();
    logActivity(
      req.user,
      "POST_JOURNAL_ENTRY",
      `Posted journal entry ${posted.entry_number}`,
      req.ip,
      req.branchId
    );

    return res.json({ success: true, data: hydrateJournalEntry(posted) });
  } catch (err) {
    if (err?.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("POST JOURNAL ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to post journal entry" });
  }
});

router.post("/journals/:id/reverse", requireAccountingAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    const reason = String(req.body?.reason || "").trim();
    const reversalDate = String(req.body?.entry_date || new Date().toISOString().slice(0, 10)).trim();

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid journal entry id" });
    }
    if (!reason) {
      return res.status(400).json({ success: false, message: "A reversal reason is required" });
    }
    if (!DATE_RE.test(reversalDate)) {
      return res.status(400).json({ success: false, message: "Valid reversal entry_date (YYYY-MM-DD) is required" });
    }

    const reverseTx = db.transaction(() => {
      const original = db
        .prepare("SELECT * FROM journal_entries WHERE id = ? AND branch_id = ?")
        .get(id, req.branchId);

      if (!original) {
        const err = new Error("Journal entry not found in active branch");
        err.status = 404;
        throw err;
      }
      if (original.status !== "posted") {
        const err = new Error(`Only posted entries can be reversed (current status: ${original.status})`);
        err.status = 409;
        throw err;
      }

      const lines = db
        .prepare("SELECT * FROM journal_lines WHERE entry_id = ? ORDER BY id ASC")
        .all(id);

      const reversalNumber = generateEntryNumber(req.branchId);
      const revInsert = db
        .prepare(`
          INSERT INTO journal_entries (
            entry_number, branch_id, entry_date, description, status,
            source_type, source_id, currency_code, exchange_rate,
            reversed_entry_id, reversal_reason, created_by, created_by_name
          ) VALUES (?, ?, ?, ?, 'draft', 'reversal', ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          reversalNumber,
          req.branchId,
          reversalDate,
          `Reversal of ${original.entry_number}: ${reason}`,
          original.id,
          original.currency_code,
          original.exchange_rate,
          original.id,
          reason,
          req.user?.id || null,
          req.user?.username || req.user?.name || null
        );

      const revId = Number(revInsert.lastInsertRowid);
      const insertLine = db.prepare(`
        INSERT INTO journal_lines (
          entry_id, account_id, branch_id, debit_cents, credit_cents,
          currency_code, exchange_rate, line_memo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const line of lines) {
        insertLine.run(
          revId,
          line.account_id,
          req.branchId,
          line.credit_cents,
          line.debit_cents,
          line.currency_code,
          line.exchange_rate,
          line.line_memo
        );
      }

      db.prepare(`
        UPDATE journal_entries
        SET status = 'posted',
            posted_by = ?,
            posted_by_name = ?,
            posted_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(req.user?.id || null, req.user?.username || req.user?.name || null, revId);

      db.prepare(`
        UPDATE journal_entries
        SET status = 'reversed',
            reversed_entry_id = ?,
            reversal_reason = ?
        WHERE id = ?
      `).run(revId, reason, original.id);

      return {
        original: db.prepare("SELECT * FROM journal_entries WHERE id = ?").get(original.id),
        reversal: db.prepare("SELECT * FROM journal_entries WHERE id = ?").get(revId)
      };
    });

    const outcome = reverseTx.immediate();
    logActivity(
      req.user,
      "REVERSE_JOURNAL_ENTRY",
      `Reversed ${outcome.original.entry_number} via ${outcome.reversal.entry_number}`,
      req.ip,
      req.branchId
    );

    return res.status(201).json({
      success: true,
      data: {
        original: hydrateJournalEntry(outcome.original),
        reversal: hydrateJournalEntry(outcome.reversal)
      }
    });
  } catch (err) {
    if (err?.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("REVERSE JOURNAL ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to reverse journal entry" });
  }
});

/* =========================
   PHASE 5 — GENERAL LEDGER & FINANCIAL STATEMENTS
   Computed strictly from posted/reversed journal entries
   in the server-resolved active branch using integer cents.
========================= */

function normalizeDateParam(value) {
  const raw = String(value || "").trim();
  return DATE_RE.test(raw) ? raw : null;
}

function signedDeltaCents(normalBalance, debitCents, creditCents) {
  return normalBalance === "credit"
    ? Number(creditCents || 0) - Number(debitCents || 0)
    : Number(debitCents || 0) - Number(creditCents || 0);
}

router.get("/ledger", requireAccountingRead, (req, res) => {
  try {
    const accountIdRaw = req.query.accountId ?? req.query.account_id;
    const from = normalizeDateParam(req.query.from);
    const to = normalizeDateParam(req.query.to);

    if (req.query.from && !from) {
      return res.status(400).json({ success: false, message: "Invalid from date (expected YYYY-MM-DD)" });
    }
    if (req.query.to && !to) {
      return res.status(400).json({ success: false, message: "Invalid to date (expected YYYY-MM-DD)" });
    }

    let account = null;
    if (accountIdRaw !== undefined && accountIdRaw !== "") {
      const accountId = Number(accountIdRaw);
      if (!Number.isInteger(accountId) || accountId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid accountId" });
      }
      account = db
        .prepare("SELECT id, code, name_ar, name_en, account_type, normal_balance FROM accounting_accounts WHERE id = ?")
        .get(accountId);
      if (!account) {
        return res.status(404).json({ success: false, message: "Account not found" });
      }
    }

    const baseConditions = ["je.branch_id = ?", "je.status IN ('posted', 'reversed')"];
    const baseParams = [req.branchId];
    if (account) {
      baseConditions.push("jl.account_id = ?");
      baseParams.push(account.id);
    }

    let openingBalanceCents = 0;
    if (from && account) {
      const openRow = db
        .prepare(`
          SELECT
            COALESCE(SUM(jl.debit_cents), 0) AS debit_cents,
            COALESCE(SUM(jl.credit_cents), 0) AS credit_cents
          FROM journal_lines jl
          JOIN journal_entries je ON je.id = jl.entry_id
          WHERE ${baseConditions.join(" AND ")} AND je.entry_date < ?
        `)
        .get(...baseParams, from);
      openingBalanceCents = signedDeltaCents(
        account.normal_balance,
        openRow?.debit_cents,
        openRow?.credit_cents
      );
    }

    const lineConditions = [...baseConditions];
    const lineParams = [...baseParams];
    if (from) {
      lineConditions.push("je.entry_date >= ?");
      lineParams.push(from);
    }
    if (to) {
      lineConditions.push("je.entry_date <= ?");
      lineParams.push(to);
    }

    const rawLines = db
      .prepare(`
        SELECT
          jl.id,
          jl.entry_id,
          je.entry_number,
          je.entry_date,
          je.description,
          je.status,
          je.source_type,
          jl.account_id,
          aa.code AS account_code,
          aa.name_ar AS account_name_ar,
          aa.name_en AS account_name_en,
          aa.account_type,
          aa.normal_balance,
          jl.debit_cents,
          jl.credit_cents,
          jl.line_memo
        FROM journal_lines jl
        JOIN journal_entries je ON je.id = jl.entry_id
        JOIN accounting_accounts aa ON aa.id = jl.account_id
        WHERE ${lineConditions.join(" AND ")}
        ORDER BY je.entry_date ASC, je.id ASC, jl.id ASC
      `)
      .all(...lineParams);

    let runningCents = openingBalanceCents;
    let totalDebitCents = 0;
    let totalCreditCents = 0;

    const lines = rawLines.map((line) => {
      totalDebitCents += Number(line.debit_cents || 0);
      totalCreditCents += Number(line.credit_cents || 0);
      if (account) {
        runningCents += signedDeltaCents(account.normal_balance, line.debit_cents, line.credit_cents);
      }
      return {
        ...line,
        debit: fromCents(line.debit_cents),
        credit: fromCents(line.credit_cents),
        ...(account
          ? { running_balance_cents: runningCents, running_balance: fromCents(runningCents) }
          : {})
      };
    });

    return res.json({
      success: true,
      data: {
        branch_id: req.branchId,
        account,
        from,
        to,
        opening_balance_cents: account ? openingBalanceCents : null,
        opening_balance: account ? fromCents(openingBalanceCents) : null,
        closing_balance_cents: account ? runningCents : null,
        closing_balance: account ? fromCents(runningCents) : null,
        total_debit_cents: totalDebitCents,
        total_credit_cents: totalCreditCents,
        total_debit: fromCents(totalDebitCents),
        total_credit: fromCents(totalCreditCents),
        lines
      }
    });
  } catch (err) {
    console.error("LEDGER ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load general ledger" });
  }
});

router.get("/trial-balance", requireAccountingRead, (req, res) => {
  try {
    const from = normalizeDateParam(req.query.from);
    const to = normalizeDateParam(req.query.to);

    if (req.query.from && !from) {
      return res.status(400).json({ success: false, message: "Invalid from date (expected YYYY-MM-DD)" });
    }
    if (req.query.to && !to) {
      return res.status(400).json({ success: false, message: "Invalid to date (expected YYYY-MM-DD)" });
    }

    const joinConditions = [
      "je.id = jl.entry_id",
      "je.branch_id = ?",
      "je.status IN ('posted', 'reversed')"
    ];
    const params = [req.branchId];
    if (from) {
      joinConditions.push("je.entry_date >= ?");
      params.push(from);
    }
    if (to) {
      joinConditions.push("je.entry_date <= ?");
      params.push(to);
    }

    const rows = db
      .prepare(`
        SELECT
          aa.id AS account_id,
          aa.code,
          aa.name_ar,
          aa.name_en,
          aa.account_type,
          aa.normal_balance,
          COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.debit_cents ELSE 0 END), 0) AS debit_cents,
          COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.credit_cents ELSE 0 END), 0) AS credit_cents
        FROM accounting_accounts aa
        LEFT JOIN journal_lines jl ON jl.account_id = aa.id
        LEFT JOIN journal_entries je ON ${joinConditions.join(" AND ")}
        GROUP BY aa.id
        HAVING debit_cents <> 0 OR credit_cents <> 0
        ORDER BY aa.code ASC
      `)
      .all(...params)
      .map((row) => {
        const netCents = Number(row.debit_cents || 0) - Number(row.credit_cents || 0);
        const netDebitCents = netCents > 0 ? netCents : 0;
        const netCreditCents = netCents < 0 ? Math.abs(netCents) : 0;
        return {
          ...row,
          debit: fromCents(row.debit_cents),
          credit: fromCents(row.credit_cents),
          net_debit_cents: netDebitCents,
          net_credit_cents: netCreditCents,
          net_debit: fromCents(netDebitCents),
          net_credit: fromCents(netCreditCents)
        };
      });

    const totalDebitCents = rows.reduce((sum, r) => sum + Number(r.debit_cents || 0), 0);
    const totalCreditCents = rows.reduce((sum, r) => sum + Number(r.credit_cents || 0), 0);
    const totalNetDebitCents = rows.reduce((sum, r) => sum + Number(r.net_debit_cents || 0), 0);
    const totalNetCreditCents = rows.reduce((sum, r) => sum + Number(r.net_credit_cents || 0), 0);

    return res.json({
      success: true,
      data: {
        branch_id: req.branchId,
        currency_code: "EGP",
        from,
        to,
        accounts: rows,
        total_debit_cents: totalDebitCents,
        total_credit_cents: totalCreditCents,
        total_debit: fromCents(totalDebitCents),
        total_credit: fromCents(totalCreditCents),
        total_net_debit_cents: totalNetDebitCents,
        total_net_credit_cents: totalNetCreditCents,
        total_net_debit: fromCents(totalNetDebitCents),
        total_net_credit: fromCents(totalNetCreditCents),
        is_balanced: totalDebitCents === totalCreditCents && totalNetDebitCents === totalNetCreditCents
      }
    });
  } catch (err) {
    console.error("TRIAL BALANCE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load trial balance" });
  }
});

router.get("/income-statement", requireAccountingRead, (req, res) => {
  try {
    const from = normalizeDateParam(req.query.from);
    const to = normalizeDateParam(req.query.to);

    if (req.query.from && !from) {
      return res.status(400).json({ success: false, message: "Invalid from date (expected YYYY-MM-DD)" });
    }
    if (req.query.to && !to) {
      return res.status(400).json({ success: false, message: "Invalid to date (expected YYYY-MM-DD)" });
    }

    const conditions = ["je.branch_id = ?", "je.status IN ('posted', 'reversed')", "aa.account_type IN ('revenue', 'expense')"];
    const params = [req.branchId];
    if (from) {
      conditions.push("je.entry_date >= ?");
      params.push(from);
    }
    if (to) {
      conditions.push("je.entry_date <= ?");
      params.push(to);
    }

    const rows = db
      .prepare(`
        SELECT
          aa.id AS account_id,
          aa.code,
          aa.name_ar,
          aa.name_en,
          aa.account_type,
          aa.normal_balance,
          COALESCE(SUM(jl.debit_cents), 0) AS debit_cents,
          COALESCE(SUM(jl.credit_cents), 0) AS credit_cents
        FROM journal_lines jl
        JOIN journal_entries je ON je.id = jl.entry_id
        JOIN accounting_accounts aa ON aa.id = jl.account_id
        WHERE ${conditions.join(" AND ")}
        GROUP BY aa.id
        ORDER BY aa.code ASC
      `)
      .all(...params);

    const revenue = [];
    const expenses = [];
    let totalRevenueCents = 0;
    let totalExpenseCents = 0;

    for (const row of rows) {
      const amountCents = signedDeltaCents(row.normal_balance, row.debit_cents, row.credit_cents);
      const item = {
        account_id: row.account_id,
        code: row.code,
        name_ar: row.name_ar,
        name_en: row.name_en,
        amount_cents: amountCents,
        amount: fromCents(amountCents)
      };
      if (row.account_type === "revenue") {
        totalRevenueCents += amountCents;
        revenue.push(item);
      } else {
        totalExpenseCents += amountCents;
        expenses.push(item);
      }
    }

    const netIncomeCents = totalRevenueCents - totalExpenseCents;

    return res.json({
      success: true,
      data: {
        branch_id: req.branchId,
        currency_code: "EGP",
        basis: "accrual",
        from,
        to,
        revenue,
        expenses,
        total_revenue_cents: totalRevenueCents,
        total_expense_cents: totalExpenseCents,
        net_income_cents: netIncomeCents,
        total_revenue: fromCents(totalRevenueCents),
        total_expense: fromCents(totalExpenseCents),
        net_income: fromCents(netIncomeCents)
      }
    });
  } catch (err) {
    console.error("INCOME STATEMENT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load income statement" });
  }
});

router.get("/balance-sheet", requireAccountingRead, (req, res) => {
  try {
    const asOf = normalizeDateParam(req.query.asOf ?? req.query.as_of);
    if ((req.query.asOf || req.query.as_of) && !asOf) {
      return res.status(400).json({ success: false, message: "Invalid asOf date (expected YYYY-MM-DD)" });
    }

    const conditions = ["je.branch_id = ?", "je.status IN ('posted', 'reversed')"];
    const params = [req.branchId];
    if (asOf) {
      conditions.push("je.entry_date <= ?");
      params.push(asOf);
    }

    const rows = db
      .prepare(`
        SELECT
          aa.id AS account_id,
          aa.code,
          aa.name_ar,
          aa.name_en,
          aa.account_type,
          aa.normal_balance,
          COALESCE(SUM(jl.debit_cents), 0) AS debit_cents,
          COALESCE(SUM(jl.credit_cents), 0) AS credit_cents
        FROM journal_lines jl
        JOIN journal_entries je ON je.id = jl.entry_id
        JOIN accounting_accounts aa ON aa.id = jl.account_id
        WHERE ${conditions.join(" AND ")}
        GROUP BY aa.id
        ORDER BY aa.code ASC
      `)
      .all(...params);

    const assets = [];
    const liabilities = [];
    const equity = [];
    let totalAssetsCents = 0;
    let totalLiabilitiesCents = 0;
    let totalEquityCents = 0;
    let currentEarningsCents = 0;

    for (const row of rows) {
      const amountCents = signedDeltaCents(row.normal_balance, row.debit_cents, row.credit_cents);
      const item = {
        account_id: row.account_id,
        code: row.code,
        name_ar: row.name_ar,
        name_en: row.name_en,
        amount_cents: amountCents,
        amount: fromCents(amountCents)
      };

      if (row.account_type === "asset") {
        totalAssetsCents += amountCents;
        assets.push(item);
      } else if (row.account_type === "liability") {
        totalLiabilitiesCents += amountCents;
        liabilities.push(item);
      } else if (row.account_type === "equity") {
        totalEquityCents += amountCents;
        equity.push(item);
      } else if (row.account_type === "revenue") {
        currentEarningsCents += amountCents;
      } else if (row.account_type === "expense") {
        currentEarningsCents -= amountCents;
      }
    }

    const totalEquityWithEarningsCents = totalEquityCents + currentEarningsCents;
    const totalLiabilitiesAndEquityCents = totalLiabilitiesCents + totalEquityWithEarningsCents;

    return res.json({
      success: true,
      data: {
        branch_id: req.branchId,
        currency_code: "EGP",
        basis: "accrual",
        as_of: asOf,
        assets,
        liabilities,
        equity,
        current_earnings_cents: currentEarningsCents,
        current_earnings: fromCents(currentEarningsCents),
        total_assets_cents: totalAssetsCents,
        total_liabilities_cents: totalLiabilitiesCents,
        total_equity_cents: totalEquityCents,
        total_equity_with_earnings_cents: totalEquityWithEarningsCents,
        total_liabilities_and_equity_cents: totalLiabilitiesAndEquityCents,
        total_assets: fromCents(totalAssetsCents),
        total_liabilities: fromCents(totalLiabilitiesCents),
        total_equity: fromCents(totalEquityCents),
        total_equity_with_earnings: fromCents(totalEquityWithEarningsCents),
        total_liabilities_and_equity: fromCents(totalLiabilitiesAndEquityCents),
        is_balanced: totalAssetsCents === totalLiabilitiesAndEquityCents
      }
    });
  } catch (err) {
    console.error("BALANCE SHEET ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load balance sheet" });
  }
});

module.exports = router;
