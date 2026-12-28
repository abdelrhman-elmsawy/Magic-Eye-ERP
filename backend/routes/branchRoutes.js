"use strict";

const router = require("express").Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);
const db = require("../db");
const auth = require("../middleware/auth");
const { requirePlanQuota } = require("../saas/tenantContext");
const { isOwnerRole, normalizeRole } = require("../utils/rolePolicy");
const { resolvePerformanceRange } = require("../utils/reportingPerformance");

const BRANCH_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,19}$/;
const BRANCH_NAME_MAX = 80;
const ACTIVITY_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,29}$/;
const ACTIVITY_NAME_MAX = 100;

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
          "SELECT b.id, b.code, b.name, b.is_active, b.is_default, b.activity_id, " +
          "a.code AS activity_code, a.name AS activity_name, " +
          "b.created_at, b.updated_at FROM branches b " +
          "LEFT JOIN business_activities a ON a.id=b.activity_id " +
          "ORDER BY b.is_default DESC, b.id ASC"
        )
      : db.query(
          "SELECT b.id, b.code, b.name, b.is_active, b.is_default, b.activity_id, " +
          "a.code AS activity_code, a.name AS activity_name, " +
          "b.created_at, b.updated_at FROM branches b " +
          "LEFT JOIN business_activities a ON a.id=b.activity_id " +
          "WHERE b.id=? AND b.is_active=1",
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

router.get("/activities", auth, ownerOnly, (req, res) => {
  try {
    const range = resolvePerformanceRange(req.query);
    const hasBranchFilter = req.query.branchId !== undefined && req.query.branchId !== "";
    const branchId = hasBranchFilter ? Number(req.query.branchId) : null;
    if (hasBranchFilter && (!Number.isSafeInteger(branchId) || branchId <= 0)) {
      return res.status(400).json({ success: false, message: "Invalid branch id" });
    }
    if (branchId !== null) {
      const branch = db.get("SELECT id, activity_id FROM branches WHERE id=?", [branchId]);
      if (!branch) {
        return res.status(404).json({ success: false, message: "Branch not found" });
      }
      if (branch.activity_id === null || branch.activity_id === undefined) {
        return res.status(409).json({ success: false, message: "Selected branch is not assigned to a business activity" });
      }
    }
    const rows = db.query(
      "WITH sales_summary AS (" +
      "SELECT b.activity_id, COUNT(*) AS sales_count, COALESCE(SUM(s.total), 0) AS sales_total " +
      "FROM sales s JOIN branches b ON b.id=s.branch_id " +
      "WHERE date(s.created_at, 'localtime') BETWEEN date(?) AND date(?) AND (? IS NULL OR b.id=?) " +
      "GROUP BY b.activity_id), " +
      "purchase_summary AS (" +
      "SELECT b.activity_id, COUNT(*) AS purchase_count, COALESCE(SUM(p.total), 0) AS purchase_total " +
      "FROM purchases p JOIN branches b ON b.id=p.branch_id " +
      "WHERE date(p.created_at, 'localtime') BETWEEN date(?) AND date(?) AND (? IS NULL OR b.id=?) " +
      "GROUP BY b.activity_id) " +
      "SELECT a.id, a.code, a.name, a.is_active, a.created_at, a.updated_at, " +
      "(SELECT COUNT(*) FROM branches ab WHERE ab.activity_id=a.id AND (? IS NULL OR ab.id=?)) AS branch_count, " +
      "(SELECT COUNT(*) FROM branches ab WHERE ab.activity_id=a.id AND ab.is_active=1 AND (? IS NULL OR ab.id=?)) AS active_branch_count, " +
      "COALESCE(ss.sales_count, 0) AS sales_count, COALESCE(ss.sales_total, 0) AS sales_total, " +
      "COALESCE(ps.purchase_count, 0) AS purchase_count, COALESCE(ps.purchase_total, 0) AS purchase_total, " +
      "(SELECT COUNT(*) FROM products p JOIN branches pb ON pb.id=p.branch_id WHERE pb.activity_id=a.id AND (? IS NULL OR pb.id=?)) AS product_count, " +
      "(SELECT COALESCE(SUM(p.quantity), 0) FROM products p JOIN branches pb ON pb.id=p.branch_id WHERE pb.activity_id=a.id AND (? IS NULL OR pb.id=?)) AS stock_units, " +
      "(SELECT COUNT(*) FROM customers c JOIN branches cb ON cb.id=c.branch_id WHERE cb.activity_id=a.id AND (? IS NULL OR cb.id=?)) AS customer_count " +
      "FROM business_activities a " +
      "LEFT JOIN sales_summary ss ON ss.activity_id=a.id " +
      "LEFT JOIN purchase_summary ps ON ps.activity_id=a.id " +
      "ORDER BY a.is_active DESC, a.name COLLATE NOCASE ASC, a.id ASC",
      [
        range.startDate, range.endDate, branchId, branchId,
        range.startDate, range.endDate, branchId, branchId,
        branchId, branchId, branchId, branchId,
        branchId, branchId, branchId, branchId, branchId, branchId
      ]
    );
    return res.json({ success: true, range, scope: { branchId }, data: rows });
  } catch (error) {
    if (error.status === 400) {
      return res.status(400).json({ success: false, message: error.message });
    }
    console.error("Load business activities error:", error);
    return res.status(500).json({ success: false, message: "Failed to load business activities" });
  }
});

router.post("/activities", auth, ownerOnly, (req, res) => {
  const code = clean(req.body.code).toUpperCase();
  const name = clean(req.body.name);
  if (!ACTIVITY_CODE_PATTERN.test(code) || !name || name.length > ACTIVITY_NAME_MAX) {
    return res.status(400).json({
      success: false,
      message: "Provide a valid activity code and a name up to 100 characters"
    });
  }

  try {
    const result = db.run(
      "INSERT INTO business_activities (code, name, is_active) VALUES (?, ?, 1)",
      [code, name]
    );
    const activity = db.get(
      "SELECT id, code, name, is_active, created_at, updated_at, 0 AS branch_count, " +
      "0 AS active_branch_count, 0 AS sales_count, 0 AS sales_total, " +
      "0 AS purchase_count, 0 AS purchase_total, 0 AS product_count, " +
      "0 AS stock_units, 0 AS customer_count " +
      "FROM business_activities WHERE id=?",
      [result.lastInsertRowid]
    );
    return res.status(201).json({ success: true, data: activity });
  } catch (error) {
    if (String(error.code || "").includes("CONSTRAINT")) {
      return res.status(409).json({ success: false, message: "An activity with this code already exists" });
    }
    console.error("Create business activity error:", error);
    return res.status(500).json({ success: false, message: "Failed to create business activity" });
  }
});

router.patch("/activities/:id", auth, ownerOnly, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: "Invalid activity id" });
  }
  const current = db.get(
    "SELECT id, code, name, is_active FROM business_activities WHERE id=?",
    [id]
  );
  if (!current) {
    return res.status(404).json({ success: false, message: "Business activity not found" });
  }

  const code = req.body.code === undefined ? current.code : clean(req.body.code).toUpperCase();
  const name = req.body.name === undefined ? current.name : clean(req.body.name);
  const isActive = req.body.is_active === undefined
    ? Number(current.is_active)
    : (req.body.is_active === true || req.body.is_active === 1 ? 1
      : (req.body.is_active === false || req.body.is_active === 0 ? 0 : -1));
  if (!ACTIVITY_CODE_PATTERN.test(code) || !name || name.length > ACTIVITY_NAME_MAX || ![0, 1].includes(isActive)) {
    return res.status(400).json({ success: false, message: "Invalid activity code, name, or active status" });
  }

  try {
    db.run(
      "UPDATE business_activities SET code=?, name=?, is_active=?, updated_at=CURRENT_TIMESTAMP WHERE id=?",
      [code, name, isActive, id]
    );
    const updated = db.get(
      "SELECT id, code, name, is_active, created_at, updated_at " +
      "FROM business_activities WHERE id=?",
      [id]
    );
    return res.json({ success: true, data: updated });
  } catch (error) {
    if (String(error.message || "").includes("assigned to a branch")) {
      return res.status(409).json({
        success: false,
        code: "ACTIVITY_IN_USE",
        message: "Reassign branches before deactivating this activity"
      });
    }
    if (String(error.code || "").includes("CONSTRAINT")) {
      return res.status(409).json({ success: false, message: "An activity with this code already exists" });
    }
    console.error("Update business activity error:", error);
    return res.status(500).json({ success: false, message: "Failed to update business activity" });
  }
});

router.patch("/:id/activity", auth, ownerOnly, (req, res) => {
  const branchId = Number(req.params.id);
  if (!Number.isSafeInteger(branchId) || branchId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid branch id" });
  }
  const branch = db.get("SELECT id, is_active FROM branches WHERE id=?", [branchId]);
  if (!branch) return res.status(404).json({ success: false, message: "Branch not found" });

  const rawActivityId = req.body.activity_id;
  const activityId = rawActivityId === null ? null : Number(rawActivityId);
  if (activityId !== null && (!Number.isSafeInteger(activityId) || activityId <= 0)) {
    return res.status(400).json({ success: false, message: "Choose a valid business activity or clear the assignment" });
  }
  if (activityId !== null && Number(branch.is_active) !== 1) {
    return res.status(409).json({ success: false, message: "Activate and verify the branch before assigning an activity" });
  }
  if (activityId !== null && !db.get(
    "SELECT id FROM business_activities WHERE id=? AND is_active=1",
    [activityId]
  )) {
    return res.status(409).json({ success: false, message: "The selected business activity is not active" });
  }

  try {
    db.run("UPDATE branches SET activity_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?", [activityId, branchId]);
    const updated = db.get(
      "SELECT b.id, b.code, b.name, b.is_active, b.is_default, b.activity_id, " +
      "a.code AS activity_code, a.name AS activity_name, b.created_at, b.updated_at " +
      "FROM branches b LEFT JOIN business_activities a ON a.id=b.activity_id WHERE b.id=?",
      [branchId]
    );
    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Assign branch activity error:", error);
    return res.status(500).json({ success: false, message: "Failed to assign the business activity" });
  }
});

router.post("/", auth, ownerOnly, requirePlanQuota("branches"), (req, res) => {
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


const LEGACY_RELATIONSHIPS = Object.freeze({
  sales: [
    { column: "product_id", table: "products" },
    { column: "customer_id", table: "customers" }
  ],
  purchases: [
    { column: "product_id", table: "products" },
    { column: "supplier_id", table: "suppliers" }
  ],
  installments: [
    { column: "customer_id", table: "customers" }
  ]
});

/**
 * Read-only validation shared by preflight and the final assignment transaction.
 * A parent record is valid only when it already belongs to the target branch
 * or is explicitly included in this same mapping batch.
 */
function inspectLegacyAssignment(branchId, selections) {
  const targetBranch = db.get(
    "SELECT id, name FROM branches WHERE id=? AND is_active=1",
    [branchId]
  );
  if (!targetBranch) {
    return {
      ready: false,
      targetBranch: null,
      totalRecords: selections.reduce((sum, item) => sum + item.ids.length, 0),
      counts: selections.map((item) => ({ table: item.table, count: item.ids.length })),
      blockerCount: 1,
      blockers: [{ code: "target_branch_inactive", targetBranchId: branchId }]
    };
  }

  const selectedIds = new Map(
    Object.keys(LEGACY_TABLES).map((table) => [
      table,
      new Set(selections.find((item) => item.table === table)?.ids || [])
    ])
  );
  const records = new Map();
  const blockers = [];

  for (const selection of selections) {
    const relationColumns = (LEGACY_RELATIONSHIPS[selection.table] || [])
      .map((item) => item.column);
    const columns = ["id", "branch_id", ...relationColumns].join(", ");

    for (const id of selection.ids) {
      const row = db.get(
        "SELECT " + columns + " FROM " + selection.table + " WHERE id=?",
        [id]
      );
      records.set(selection.table + ":" + id, row || null);

      if (!row) {
        blockers.push({
          code: "record_missing",
          table: selection.table,
          recordId: id
        });
        continue;
      }

      if (row.branch_id !== null && row.branch_id !== undefined) {
        blockers.push({
          code: "record_already_assigned",
          table: selection.table,
          recordId: id,
          currentBranchId: Number(row.branch_id)
        });
      }
    }
  }

  for (const selection of selections) {
    const relationships = LEGACY_RELATIONSHIPS[selection.table] || [];
    if (!relationships.length) continue;

    for (const id of selection.ids) {
      const row = records.get(selection.table + ":" + id);
      if (!row || (row.branch_id !== null && row.branch_id !== undefined)) continue;

      for (const relationship of relationships) {
        const relatedId = row[relationship.column];
        if (relatedId === null || relatedId === undefined || relatedId === "") continue;

        const related = db.get(
          "SELECT id, branch_id FROM " + relationship.table + " WHERE id=?",
          [relatedId]
        );
        if (!related) {
          blockers.push({
            code: "related_record_missing",
            table: selection.table,
            recordId: id,
            relation: relationship.column,
            relatedTable: relationship.table,
            relatedId: Number(relatedId)
          });
          continue;
        }

        if (Number(related.branch_id) === branchId) continue;

        if (
          (related.branch_id === null || related.branch_id === undefined) &&
          selectedIds.get(relationship.table)?.has(Number(relatedId))
        ) {
          continue;
        }

        blockers.push({
          code: related.branch_id === null || related.branch_id === undefined
            ? "dependency_not_selected"
            : "cross_branch_dependency",
          table: selection.table,
          recordId: id,
          relation: relationship.column,
          relatedTable: relationship.table,
          relatedId: Number(relatedId),
          currentBranchId: related.branch_id === null || related.branch_id === undefined
            ? null
            : Number(related.branch_id),
          targetBranchId: branchId
        });
      }
    }
  }

  return {
    ready: blockers.length === 0,
    targetBranch: {
      id: targetBranch.id,
      name: targetBranch.name
    },
    totalRecords: selections.reduce((sum, item) => sum + item.ids.length, 0),
    counts: selections.map((item) => ({
      table: item.table,
      count: item.ids.length
    })),
    blockerCount: blockers.length,
    blockers: blockers.slice(0, 200)
  };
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
 * Read-only preview of the exact legacy assignment batch. It deliberately
 * creates no backup, audit event, or branch ownership update.
 */
router.post("/legacy/preflight", auth, ownerOnly, (req, res) => {
  const branchId = Number(req.body.branch_id);
  const selections = validRecordSelections(req.body.records);

  if (!Number.isSafeInteger(branchId) || branchId <= 0 || !selections) {
    return res.status(400).json({
      success: false,
      message: "Select one active branch and explicit record IDs"
    });
  }

  try {
    const result = inspectLegacyAssignment(branchId, selections);
    return res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error("Preflight legacy assignment error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to validate the selected legacy records"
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
      const currentTarget = db.get(
        "SELECT id, name FROM branches WHERE id=? AND is_active=1",
        [branchId]
      );
      if (!currentTarget) {
        const error = new Error("The target branch is no longer active");
        error.status = 409;
        throw error;
      }

      const validation = inspectLegacyAssignment(branchId, selections);
      if (!validation.ready) {
        const error = new Error("The selected records changed or have unresolved branch dependencies. Validate the selection again.");
        error.status = 409;
        error.code = "LEGACY_PREFLIGHT_STALE";
        throw error;
      }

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
        code: error.code || "LEGACY_ASSIGNMENT_CONFLICT",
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
