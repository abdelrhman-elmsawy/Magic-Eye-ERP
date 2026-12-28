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

const CHECK_TRANSITIONS = {
  pending: new Set(["deposited", "cleared", "bounced", "cancelled"]),
  deposited: new Set(["cleared", "bounced"]),
  cleared: new Set(),
  bounced: new Set(["deposited", "cancelled"]),
  cancelled: new Set()
};

function requireFinanceOpsRole(req, res, next) {
  const role = String(req.user?.role || "").toLowerCase();
  if (!isFullAdminRole(role) && role !== "accountant") {
    return res.status(403).json({
      success: false,
      message: "Insufficient permissions for fixed assets, checks, and expenses"
    });
  }
  return next();
}

function generateExpenseNumber(branchId) {
  const row = db
    .prepare("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM operational_expenses")
    .get();
  return `EXP-B${branchId}-${String(Number(row?.next_id || 1)).padStart(6, "0")}`;
}

router.use(auth, branchContext, requireFinanceOpsRole);

/* =========================
   FIXED ASSETS
========================= */

router.get("/assets", (req, res) => {
  try {
    const rows = db
      .prepare("SELECT * FROM fixed_assets WHERE branch_id = ? ORDER BY id DESC")
      .all(req.branchId);
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST ASSETS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load fixed assets" });
  }
});

router.post("/assets", (req, res) => {
  try {
    const assetCode = String(req.body?.asset_code || "").trim();
    const nameAr = String(req.body?.name_ar || "").trim();
    const nameEn = String(req.body?.name_en || "").trim();
    const category = String(req.body?.category || "general").trim();
    const purchaseDate = String(req.body?.purchase_date || new Date().toISOString().slice(0, 10)).trim();
    const costCents = Number(req.body?.cost_cents);
    const salvageCents = Number(req.body?.salvage_cents ?? 0);
    const usefulLifeMonths = Number(req.body?.useful_life_months);
    const notes = String(req.body?.notes || "").trim();

    if (!assetCode || !nameAr || !nameEn) {
      return res.status(400).json({ success: false, message: "asset_code, name_ar, and name_en are required" });
    }
    if (!Number.isInteger(costCents) || costCents <= 0) {
      return res.status(400).json({ success: false, message: "cost_cents must be a positive integer" });
    }
    if (!Number.isInteger(salvageCents) || salvageCents < 0 || salvageCents > costCents) {
      return res.status(400).json({ success: false, message: "salvage_cents must be between 0 and cost_cents" });
    }
    if (!Number.isInteger(usefulLifeMonths) || usefulLifeMonths <= 0) {
      return res.status(400).json({ success: false, message: "useful_life_months must be a positive integer" });
    }

    const exists = db.prepare("SELECT id FROM fixed_assets WHERE asset_code = ?").get(assetCode);
    if (exists) {
      return res.status(409).json({ success: false, message: "Asset code already exists" });
    }

    const result = db
      .prepare(`
        INSERT INTO fixed_assets (
          branch_id, asset_code, name_ar, name_en, category, purchase_date,
          cost_cents, salvage_cents, useful_life_months, accumulated_depreciation_cents, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'active', ?)
      `)
      .run(
        req.branchId,
        assetCode,
        nameAr,
        nameEn,
        category,
        purchaseDate,
        costCents,
        salvageCents,
        usefulLifeMonths,
        notes
      );

    const created = db.prepare("SELECT * FROM fixed_assets WHERE id = ?").get(result.lastInsertRowid);
    logActivity(req.user, "CREATE_FIXED_ASSET", `Created asset ${assetCode}`, req.ip, req.branchId);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error("CREATE ASSET ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create fixed asset" });
  }
});

router.post("/assets/:id/depreciate", (req, res) => {
  try {
    const id = Number(req.params.id);
    const periodDate = String(req.body?.period_date || new Date().toISOString().slice(0, 10)).trim();
    const note = String(req.body?.note || "").trim();

    const deprTx = db.transaction(() => {
      const asset = db
        .prepare("SELECT * FROM fixed_assets WHERE id = ? AND branch_id = ?")
        .get(id, req.branchId);
      if (!asset) {
        throw Object.assign(new Error("Fixed asset not found in active branch"), { status: 404 });
      }
      if (asset.status !== "active") {
        throw Object.assign(new Error(`Asset cannot be depreciated in status ${asset.status}`), { status: 409 });
      }

      const depreciableRemaining =
        asset.cost_cents - asset.salvage_cents - asset.accumulated_depreciation_cents;
      if (depreciableRemaining <= 0) {
        throw Object.assign(new Error("Asset is already fully depreciated"), { status: 409 });
      }

      const monthlyDefault = Math.ceil((asset.cost_cents - asset.salvage_cents) / asset.useful_life_months);
      const requested = req.body?.amount_cents !== undefined ? Number(req.body.amount_cents) : monthlyDefault;
      if (!Number.isInteger(requested) || requested <= 0) {
        throw Object.assign(new Error("amount_cents must be a positive integer"), { status: 400 });
      }
      const amountCents = Math.min(requested, depreciableRemaining);

      const entryResult = db
        .prepare(`
          INSERT INTO asset_depreciation_entries (
            asset_id, branch_id, period_date, amount_cents, note, actor_id, actor_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          asset.id,
          req.branchId,
          periodDate,
          amountCents,
          note,
          req.user?.id || null,
          req.user?.username || req.user?.name || null
        );

      const newAccum = asset.accumulated_depreciation_cents + amountCents;
      const newStatus =
        newAccum >= asset.cost_cents - asset.salvage_cents ? "fully_depreciated" : "active";

      db.prepare(`
        UPDATE fixed_assets
        SET accumulated_depreciation_cents = ?, status = ?
        WHERE id = ? AND branch_id = ?
      `).run(newAccum, newStatus, asset.id, req.branchId);

      return {
        asset: db.prepare("SELECT * FROM fixed_assets WHERE id = ?").get(asset.id),
        entry: db.prepare("SELECT * FROM asset_depreciation_entries WHERE id = ?").get(entryResult.lastInsertRowid)
      };
    });

    const result = deprTx.immediate();
    logActivity(req.user, "DEPRECIATE_ASSET", `Depreciated asset #${id} by ${result.entry.amount_cents} cents`, req.ip, req.branchId);
    return res.status(201).json({ success: true, data: result });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("DEPRECIATE ASSET ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to depreciate asset" });
  }
});

/* =========================
   CHECKS REGISTER
========================= */

router.get("/checks", (req, res) => {
  try {
    const clauses = ["branch_id = ?"];
    const params = [req.branchId];
    if (["receivable", "payable"].includes(req.query.direction)) {
      clauses.push("direction = ?");
      params.push(req.query.direction);
    }
    if (req.query.status) {
      clauses.push("status = ?");
      params.push(String(req.query.status));
    }
    const rows = db
      .prepare(`SELECT * FROM checks_register WHERE ${clauses.join(" AND ")} ORDER BY due_date ASC, id DESC`)
      .all(...params);
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST CHECKS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load checks" });
  }
});

router.post("/checks", (req, res) => {
  try {
    const checkNumber = String(req.body?.check_number || "").trim();
    const direction = String(req.body?.direction || "").toLowerCase();
    const bankName = String(req.body?.bank_name || "").trim();
    const partyType = ["customer", "supplier", "none"].includes(req.body?.party_type)
      ? req.body.party_type
      : "none";
    const partyId = req.body?.party_id ? Number(req.body.party_id) : null;
    const partyName = String(req.body?.party_name || "").trim();
    const issueDate = String(req.body?.issue_date || new Date().toISOString().slice(0, 10)).trim();
    const dueDate = String(req.body?.due_date || "").trim();
    const amountCents = Number(req.body?.amount_cents);
    const notes = String(req.body?.notes || "").trim();

    if (!checkNumber || !["receivable", "payable"].includes(direction) || !dueDate) {
      return res.status(400).json({ success: false, message: "check_number, direction, and due_date are required" });
    }
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      return res.status(400).json({ success: false, message: "amount_cents must be a positive integer" });
    }

    if (partyId !== null) {
      if (!Number.isSafeInteger(partyId) || partyId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid party_id" });
      }
      if (partyType === "customer" || partyType === "supplier") {
        const table = partyType === "customer" ? "customers" : "suppliers";
        const party = db
          .prepare(`SELECT id FROM ${table} WHERE id = ? AND branch_id = ?`)
          .get(partyId, req.branchId);
        if (!party) {
          return res.status(404).json({ success: false, message: "Party not found in active branch" });
        }
      }
    }

    const exists = db
      .prepare("SELECT id FROM checks_register WHERE branch_id = ? AND check_number = ? AND direction = ?")
      .get(req.branchId, checkNumber, direction);
    if (exists) {
      return res.status(409).json({ success: false, message: "Check number already exists for this direction" });
    }

    const result = db
      .prepare(`
        INSERT INTO checks_register (
          branch_id, check_number, direction, bank_name, party_type, party_id,
          party_name, issue_date, due_date, amount_cents, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
      `)
      .run(
        req.branchId,
        checkNumber,
        direction,
        bankName,
        partyType,
        partyId,
        partyName,
        issueDate,
        dueDate,
        amountCents,
        notes
      );

    const created = db.prepare("SELECT * FROM checks_register WHERE id = ?").get(result.lastInsertRowid);
    logActivity(req.user, "CREATE_CHECK", `Registered ${direction} check ${checkNumber}`, req.ip, req.branchId);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error("CREATE CHECK ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to register check" });
  }
});

router.post("/checks/:id/status", (req, res) => {
  try {
    const id = Number(req.params.id);
    const nextStatus = String(req.body?.status || "").toLowerCase();
    const check = db
      .prepare("SELECT * FROM checks_register WHERE id = ? AND branch_id = ?")
      .get(id, req.branchId);
    if (!check) {
      return res.status(404).json({ success: false, message: "Check not found in active branch" });
    }
    const allowed = CHECK_TRANSITIONS[check.status] || new Set();
    if (!allowed.has(nextStatus)) {
      return res.status(409).json({
        success: false,
        message: `Invalid transition from ${check.status} to ${nextStatus}`
      });
    }

    db.prepare(`
      UPDATE checks_register
      SET status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND branch_id = ?
    `).run(nextStatus, id, req.branchId);

    const updated = db.prepare("SELECT * FROM checks_register WHERE id = ?").get(id);
    logActivity(req.user, "UPDATE_CHECK_STATUS", `Check ${check.check_number} -> ${nextStatus}`, req.ip, req.branchId);
    return res.json({ success: true, data: updated });
  } catch (err) {
    console.error("UPDATE CHECK STATUS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to update check status" });
  }
});

/* =========================
   OPERATIONAL EXPENSES
========================= */

router.get("/expenses", (req, res) => {
  try {
    const rows = db
      .prepare("SELECT * FROM operational_expenses WHERE branch_id = ? ORDER BY expense_date DESC, id DESC")
      .all(req.branchId);
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST EXPENSES ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load expenses" });
  }
});

router.post("/expenses", (req, res) => {
  try {
    const category = String(req.body?.category || "general").trim();
    const expenseDate = String(req.body?.expense_date || new Date().toISOString().slice(0, 10)).trim();
    const amountCents = Number(req.body?.amount_cents);
    const accountId = req.body?.account_id ? Number(req.body.account_id) : null;
    const description = String(req.body?.description || "").trim();

    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      return res.status(400).json({ success: false, message: "amount_cents must be a positive integer" });
    }
    if (accountId !== null) {
      if (!Number.isSafeInteger(accountId) || accountId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid account_id" });
      }
      const account = db
        .prepare("SELECT id FROM accounting_accounts WHERE id = ? AND is_active = 1")
        .get(accountId);
      if (!account) {
        return res.status(404).json({ success: false, message: "Accounting account not found or inactive" });
      }
    }

    const expenseNumber = generateExpenseNumber(req.branchId);
    const result = db
      .prepare(`
        INSERT INTO operational_expenses (
          branch_id, expense_number, category, expense_date, amount_cents,
          account_id, description, status, actor_id, actor_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
      `)
      .run(
        req.branchId,
        expenseNumber,
        category,
        expenseDate,
        amountCents,
        accountId,
        description,
        req.user?.id || null,
        req.user?.username || req.user?.name || null
      );

    const created = db.prepare("SELECT * FROM operational_expenses WHERE id = ?").get(result.lastInsertRowid);
    logActivity(req.user, "CREATE_EXPENSE", `Created expense ${expenseNumber}`, req.ip, req.branchId);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error("CREATE EXPENSE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create expense" });
  }
});

router.post("/expenses/:id/post", (req, res) => {
  try {
    const id = Number(req.params.id);
    const exp = db
      .prepare("SELECT * FROM operational_expenses WHERE id = ? AND branch_id = ?")
      .get(id, req.branchId);
    if (!exp) {
      return res.status(404).json({ success: false, message: "Expense not found in active branch" });
    }
    if (exp.status !== "draft") {
      return res.status(409).json({ success: false, message: "Only draft expenses can be posted" });
    }
    db.prepare("UPDATE operational_expenses SET status = 'posted' WHERE id = ? AND branch_id = ?")
      .run(id, req.branchId);
    const updated = db.prepare("SELECT * FROM operational_expenses WHERE id = ?").get(id);
    logActivity(req.user, "POST_EXPENSE", `Posted expense ${exp.expense_number}`, req.ip, req.branchId);
    return res.json({ success: true, data: updated });
  } catch (err) {
    console.error("POST EXPENSE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to post expense" });
  }
});

module.exports = router;
