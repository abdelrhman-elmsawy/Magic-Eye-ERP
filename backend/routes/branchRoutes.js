"use strict";

const router = require("express").Router();
const db = require("../db");
const auth = require("../middleware/auth");
const { isOwnerRole, normalizeRole } = require("../utils/rolePolicy");

const BRANCH_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,19}$/;
const BRANCH_NAME_MAX = 80;

function clean(value) {
  return String(value ?? "").trim();
}

function ownerOnly(req, res, next) {
  if (!isOwnerRole(req.user?.role)) {
    return res.status(403).json({
      success: false,
      message: "Only an owner or superadmin can manage branches"
    });
  }
  return next();
}

function countBranchRecords(branchId) {
  const tables = [
    "products",
    "sales",
    "purchases",
    "customers",
    "suppliers",
    "installments",
    "logs"
  ];
  return tables.reduce((total, table) => {
    const row = db.get(
      "SELECT COUNT(*) AS total FROM " + table + " WHERE branch_id=?",
      [branchId]
    );
    return total + Number(row?.total || 0);
  }, 0);
}

/**
 * Local users can only discover their own active branch.
 * Owner-controlled roles can discover the full registry, including inactive
 * placeholders that require human verification.
 */
router.get("/", auth, (req, res) => {
  try {
    const role = normalizeRole(req.user.role);
    const rows = isOwnerRole(role)
      ? db.query(
          "SELECT id, code, name, is_active, is_default, created_at, updated_at FROM branches ORDER BY is_default DESC, id ASC"
        )
      : db.query(
          "SELECT id, code, name, is_active, is_default, created_at, updated_at FROM branches WHERE id=? AND is_active=1",
          [req.user.branch_id]
        );

    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error("Load branches error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load branches"
    });
  }
});

router.post("/", auth, ownerOnly, (req, res) => {
  const code = clean(req.body.code).toUpperCase();
  const name = clean(req.body.name);

  if (!BRANCH_CODE_PATTERN.test(code) || !name || name.length > BRANCH_NAME_MAX) {
    return res.status(400).json({
      success: false,
      message: "Provide a valid branch code and a name up to 80 characters"
    });
  }

  try {
    const result = db.run(
      "INSERT INTO branches (code, name, is_active, is_default) VALUES (?, ?, 1, 0)",
      [code, name]
    );
    const branch = db.get(
      "SELECT id, code, name, is_active, is_default, created_at, updated_at FROM branches WHERE id=?",
      [result.lastInsertRowid]
    );
    return res.status(201).json({ success: true, data: branch });
  } catch (error) {
    if (String(error.code || "").includes("CONSTRAINT")) {
      return res.status(409).json({
        success: false,
        message: "A branch with this code already exists"
      });
    }
    console.error("Create branch error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create branch"
    });
  }
});

/**
 * Branch IDs are immutable. Codes/names may be corrected by an owner.
 * An active branch cannot be disabled while users or operational records are
 * still assigned to it.
 */
router.patch("/:id", auth, ownerOnly, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: "Invalid branch id" });
  }

  const current = db.get(
    "SELECT id, code, name, is_active, is_default FROM branches WHERE id=?",
    [id]
  );
  if (!current) {
    return res.status(404).json({ success: false, message: "Branch not found" });
  }

  const code = req.body.code === undefined
    ? current.code
    : clean(req.body.code).toUpperCase();
  const name = req.body.name === undefined
    ? current.name
    : clean(req.body.name);
  const isActive = req.body.is_active === undefined
    ? Number(current.is_active)
    : (req.body.is_active === true || req.body.is_active === 1 ? 1
      : (req.body.is_active === false || req.body.is_active === 0 ? 0 : -1));

  if (!BRANCH_CODE_PATTERN.test(code) || !name || name.length > BRANCH_NAME_MAX || ![0, 1].includes(isActive)) {
    return res.status(400).json({
      success: false,
      message: "Invalid branch code, name, or active status"
    });
  }

  if (Number(current.is_default) === 1 && isActive === 0) {
    return res.status(409).json({
      success: false,
      message: "The default branch cannot be deactivated"
    });
  }

  if (Number(current.is_active) === 1 && isActive === 0) {
    const users = Number(db.get(
      "SELECT COUNT(*) AS total FROM users WHERE branch_id=? AND is_active=1",
      [id]
    )?.total || 0);
    const records = countBranchRecords(id);
    if (users > 0 || records > 0) {
      return res.status(409).json({
        success: false,
        code: "BRANCH_IN_USE",
        message: "Reassign active users and records before deactivating this branch",
        usage: { activeUsers: users, operationalRecords: records }
      });
    }
  }

  try {
    db.run(
      "UPDATE branches SET code=?, name=?, is_active=?, updated_at=CURRENT_TIMESTAMP WHERE id=?",
      [code, name, isActive, id]
    );
    const updated = db.get(
      "SELECT id, code, name, is_active, is_default, created_at, updated_at FROM branches WHERE id=?",
      [id]
    );
    return res.json({ success: true, data: updated });
  } catch (error) {
    if (String(error.code || "").includes("CONSTRAINT")) {
      return res.status(409).json({
        success: false,
        message: "A branch with this code already exists"
      });
    }
    console.error("Update branch error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update branch"
    });
  }
});


const LEGACY_TABLES = Object.freeze({
  products: {
    order: 10,
    preview: "id, name, barcode, category, quantity, min_quantity"
  },
  customers: {
    order: 20,
    preview: "id, name, phone, address"
  },
  suppliers: {
    order: 30,
    preview: "id, name, company, phone, address"
  },
  sales: {
    order: 40,
    preview: "id, product_name, customer_name, quantity, created_at"
  },
  purchases: {
    order: 50,
    preview: "id, product_name, supplier_name, quantity, created_at"
  },
  installments: {
    order: 60,
    preview: "id, customer_name, product_name, created_at"
  },
  logs: {
    order: 70,
    preview: "id, username, action, created_at"
  }
});

function validRecordSelections(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 7) return null;
  const seen = new Set();
  const normalized = [];
  let total = 0;

  for (const item of value) {
    if (!item || typeof item !== "object" || !Object.hasOwn(LEGACY_TABLES, item.table)) {
      return null;
    }
    if (!Array.isArray(item.ids) || item.ids.length === 0 || item.ids.length > 500) {
      return null;
    }

    const ids = [];
    for (const rawId of item.ids) {
      const id = Number(rawId);
      if (!Number.isSafeInteger(id) || id <= 0) return null;
      const key = item.table + ":" + id;
      if (seen.has(key)) return null;
      seen.add(key);
      ids.push(id);
      total += 1;
      if (total > 500) return null;
    }
    normalized.push({ table: item.table, ids });
  }

  return normalized.sort((a, b) =>
    LEGACY_TABLES[a.table].order - LEGACY_TABLES[b.table].order
  );
}

/**
 * Lists counts of legacy records that have not yet been explicitly assigned.
 * This is intentionally restricted to owner-controlled roles.
 */
router.get("/legacy/summary", auth, ownerOnly, (req, res) => {
  try {
    const data = Object.keys(LEGACY_TABLES).map((table) => ({
      table,
      unassigned: Number(db.get(
        "SELECT COUNT(*) AS total FROM " + table + " WHERE branch_id IS NULL"
      )?.total || 0)
    }));
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Load unassigned legacy summary error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load legacy data summary"
    });
  }
});

/**
 * Returns a bounded, non-financial preview. IDs are explicit assignment
 * handles; the caller must still submit a separate confirmation request.
 */
router.get("/legacy/preview/:table", auth, ownerOnly, (req, res) => {
  const table = req.params.table;
  if (!Object.hasOwn(LEGACY_TABLES, table)) {
    return res.status(400).json({ success: false, message: "Unsupported legacy data type" });
  }

  const requestedLimit = Number(req.query.limit ?? 100);
  const requestedOffset = Number(req.query.offset ?? 0);
  const limit = Number.isSafeInteger(requestedLimit) && requestedLimit >= 1 && requestedLimit <= 100
    ? requestedLimit
    : 100;

  if (!Number.isSafeInteger(requestedOffset) || requestedOffset < 0 || requestedOffset > 1000000) {
    return res.status(400).json({
      success: false,
      message: "Invalid legacy preview offset"
    });
  }

  try {
    const config = LEGACY_TABLES[table];
    const rows = db.query(
      "SELECT " + config.preview + " FROM " + table +
      " WHERE branch_id IS NULL ORDER BY id ASC LIMIT ? OFFSET ?",
      [limit, requestedOffset]
    );
    const total = Number(db.get(
      "SELECT COUNT(*) AS total FROM " + table + " WHERE branch_id IS NULL"
    )?.total || 0);

    const nextOffset = requestedOffset + rows.length;
    return res.json({
      success: true,
      table,
      data: rows,
      pagination: {
        limit,
        offset: requestedOffset,
        returned: rows.length,
        remaining: Math.max(0, total - nextOffset),
        nextOffset: nextOffset < total ? nextOffset : null,
        total
      }
    });
  } catch (error) {
    console.error("Preview unassigned legacy data error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to preview unassigned legacy data"
    });
  }
});

/**
 * Explicit owner-only legacy assignment:
 * - creates a verified pre-assignment backup
 * - only updates caller-selected record IDs
 * - maps parent/master records before transactions
 * - fails atomically on missing rows or cross-branch relationships
 * - never infers a branch from user assignment or old localStorage state
 */
router.post("/legacy/assign", auth, ownerOnly, async (req, res) => {
  const branchId = Number(req.body.branch_id);
  const selections = validRecordSelections(req.body.records);

  if (!Number.isSafeInteger(branchId) || branchId <= 0 || !selections) {
    return res.status(400).json({
      success: false,
      message: "Select one active branch and explicit record IDs"
    });
  }

  const targetBranch = db.get(
    "SELECT id, name FROM branches WHERE id=? AND is_active=1",
    [branchId]
  );
  if (!targetBranch) {
    return res.status(409).json({
      success: false,
      message: "The target branch is not active"
    });
  }

  const totalRequested = selections.reduce((sum, item) => sum + item.ids.length, 0);

  try {
    const backupPath = await db.backup();
    const assigned = db.transaction(() => {
      const results = [];

      for (const item of selections) {
        const table = item.table;
        let count = 0;

        for (const id of item.ids) {
          const existing = db.get(
            "SELECT id, branch_id FROM " + table + " WHERE id=?",
            [id]
          );
          if (!existing) {
            const error = new Error("A selected legacy record no longer exists");
            error.status = 409;
            throw error;
          }
          if (existing.branch_id !== null && existing.branch_id !== undefined) {
            const error = new Error("A selected record is already assigned to a branch");
            error.status = 409;
            throw error;
          }

          const update = db.run(
            "UPDATE " + table + " SET branch_id=? WHERE id=? AND branch_id IS NULL",
            [branchId, id]
          );
          if (update.changes !== 1) {
            const error = new Error("A selected legacy record could not be assigned");
            error.status = 409;
            throw error;
          }
          count += 1;
        }

        results.push({ table, assigned: count });
      }

      db.run(
        "INSERT INTO logs (user_id, username, action, details, ip_address, branch_id) VALUES (?, ?, ?, ?, ?, ?)",
        [
          req.user.id,
          req.user.username,
          "LEGACY_BRANCH_ASSIGN",
          JSON.stringify({ branchId, targetBranch: targetBranch.name, records: results }),
          String(req.ip || "").slice(0, 100),
          branchId
        ]
      );

      return results;
    }).immediate();

    return res.json({
      success: true,
      branch: targetBranch,
      backupCreated: Boolean(backupPath),
      assigned: assigned,
      totalAssigned: totalRequested,
      message: "Selected legacy records were assigned successfully"
    });
  } catch (error) {
    if (error.status === 409 || String(error.code || "").includes("CONSTRAINT")) {
      return res.status(409).json({
        success: false,
        code: "LEGACY_ASSIGNMENT_CONFLICT",
        message: error.status ? error.message
          : "The selection contains linked records owned by a different branch"
      });
    }
    console.error("Assign legacy records error:", error);
    return res.status(500).json({
      success: false,
      message: "Legacy assignment failed; the database transaction was rolled back"
    });
  }
});

module.exports = router;
