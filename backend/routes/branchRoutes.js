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

module.exports = router;
