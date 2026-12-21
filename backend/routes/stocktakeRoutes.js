"use strict";

const router = require("express").Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);
const db = require("../db");
const auth = require("../middleware/auth");
const branchContext = require("../middleware/branchContext");
const { requireResource } = require("../middleware/authorizeResource");
const { getPagination } = require("../utils/pagination");
const { isFullAdminRole } = require("../utils/rolePolicy");
const { recordStockMovement } = require("../utils/stockMovement");
const logActivity = require("../utils/logger");
const { emitToBranch } = require("../utils/branchSocket");

const MAX_LIMIT = 100;
const MAX_NOTE_LENGTH = 500;
const MAX_BARCODE_LENGTH = 128;
const VARIANCE_EPSILON = 0.000001;

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function cleanNote(value) {
  return String(value || "").trim();
}

function cleanBarcode(value) {
  return String(value || "").trim();
}

function actorName(user) {
  return String(user?.username || user?.name || "").trim() || null;
}

function isApproved(stocktakeId, branchId) {
  return Boolean(db.get(
    "SELECT 1 FROM stocktake_approvals WHERE stocktake_id=? AND branch_id=?",
    [stocktakeId, branchId]
  ));
}

function loadSessionLines(stocktakeId, branchId) {
  return db.query(
    `SELECT c.id, c.product_id, c.product_name, c.counted_quantity,
            c.book_quantity_at_count, c.movement_id_at_count, c.note,
            c.counted_by_name, c.counted_at,
            (SELECT COUNT(*) FROM stocktake_counts older
             WHERE older.stocktake_id=c.stocktake_id AND older.product_id=c.product_id) AS count_attempts,
            c.book_quantity_at_count + COALESCE((
              SELECT SUM(m.quantity_delta)
              FROM inventory_movements m
              WHERE m.product_id=c.product_id AND m.branch_id=c.branch_id
                AND m.id>c.movement_id_at_count
            ), 0) AS book_quantity_now
     FROM stocktake_counts c
     WHERE c.stocktake_id=? AND c.branch_id=?
       AND c.id=(SELECT MAX(latest.id) FROM stocktake_counts latest
                 WHERE latest.stocktake_id=c.stocktake_id AND latest.product_id=c.product_id)
     ORDER BY c.product_name COLLATE NOCASE, c.product_id`,
    [stocktakeId, branchId]
  ).map((line) => ({
    ...line,
    variance: Math.round((Number(line.counted_quantity) - Number(line.book_quantity_now)) * 1000000) / 1000000
  }));
}

router.get("/", auth, branchContext, requireResource("products"), (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req.query, { maxLimit: MAX_LIMIT, defaultLimit: 25 });
    const rows = db.query(
      `SELECT s.id,
              CASE WHEN a.id IS NOT NULL THEN 'approved' ELSE s.status END AS status,
              s.note, s.created_by, s.created_by_name, s.created_at,
              a.approved_at, a.approved_by_name, a.adjusted_line_count,
              (SELECT COUNT(DISTINCT c.product_id)
               FROM stocktake_counts c WHERE c.stocktake_id=s.id) AS line_count
       FROM stocktakes s
       LEFT JOIN stocktake_approvals a
         ON a.stocktake_id=s.id AND a.branch_id=s.branch_id
       WHERE s.branch_id=?
       ORDER BY s.id DESC LIMIT ? OFFSET ?`,
      [req.branchId, limit, offset]
    );
    const total = Number(db.get(
      "SELECT COUNT(*) AS total FROM stocktakes WHERE branch_id=?",
      [req.branchId]
    )?.total || 0);
    return res.json({ success: true, data: rows, pagination: { page, limit, total } });
  } catch (error) {
    console.error("Load stocktakes error:", error);
    return res.status(500).json({ success: false, message: "Failed to load stocktakes" });
  }
});

router.post("/", auth, branchContext, requireResource("products"), (req, res) => {
  const note = cleanNote(req.body?.note);
  if (note.length > MAX_NOTE_LENGTH) {
    return res.status(400).json({ success: false, message: "Note must be 500 characters or fewer" });
  }
  try {
    const info = db.run(
      `INSERT INTO stocktakes (branch_id, note, created_by, created_by_name)
       VALUES (?, ?, ?, ?)`,
      [req.branchId, note, req.user.id || null, actorName(req.user)]
    );
    return res.status(201).json({
      success: true,
      data: db.get("SELECT * FROM stocktakes WHERE id=? AND branch_id=?", [info.lastInsertRowid, req.branchId])
    });
  } catch (error) {
    console.error("Create stocktake error:", error);
    return res.status(500).json({ success: false, message: "Failed to create stocktake" });
  }
});

router.get("/:id", auth, branchContext, requireResource("products"), (req, res) => {
  const id = validId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid stocktake id" });
  try {
    const rawStocktake = db.get("SELECT * FROM stocktakes WHERE id=? AND branch_id=?", [id, req.branchId]);
    if (!rawStocktake) return res.status(404).json({ success: false, message: "Stocktake not found" });

    const approval = db.get(
      "SELECT * FROM stocktake_approvals WHERE stocktake_id=? AND branch_id=?",
      [id, req.branchId]
    ) || null;
    const stocktake = {
      ...rawStocktake,
      status: approval ? "approved" : rawStocktake.status
    };
    const adjustments = approval
      ? db.query(
        "SELECT * FROM stocktake_adjustments WHERE stocktake_id=? AND branch_id=? ORDER BY product_name COLLATE NOCASE, product_id",
        [id, req.branchId]
      )
      : [];
    const lines = loadSessionLines(id, req.branchId);
    return res.json({ success: true, data: { stocktake, lines, approval, adjustments } });
  } catch (error) {
    console.error("Load stocktake detail error:", error);
    return res.status(500).json({ success: false, message: "Failed to load stocktake" });
  }
});

router.post("/:id/counts", auth, branchContext, requireResource("products"), (req, res) => {
  const stocktakeId = validId(req.params.id);
  const productId = validId(req.body?.productId);
  const countedQuantity = Number(req.body?.countedQuantity);
  const note = cleanNote(req.body?.note);
  if (!stocktakeId || !productId) {
    return res.status(400).json({ success: false, message: "A valid stocktake and product are required" });
  }
  if (!Number.isFinite(countedQuantity) || countedQuantity < 0 || countedQuantity > 999999) {
    return res.status(400).json({ success: false, message: "Counted quantity must be from 0 to 999999" });
  }
  if (note.length > MAX_NOTE_LENGTH) {
    return res.status(400).json({ success: false, message: "Note must be 500 characters or fewer" });
  }

  try {
    const result = db.transaction(() => {
      const stocktake = db.get(
        "SELECT id FROM stocktakes WHERE id=? AND branch_id=? AND status='counting'",
        [stocktakeId, req.branchId]
      );
      if (!stocktake) return { error: { status: 404, message: "Stocktake not found" } };
      if (isApproved(stocktakeId, req.branchId)) {
        return { error: { status: 409, message: "Stocktake session is already approved and closed" } };
      }

      const product = db.get(
        "SELECT id, name, quantity FROM products WHERE id=? AND branch_id=?",
        [productId, req.branchId]
      );
      if (!product) return { error: { status: 404, message: "Product not found in this branch" } };
      const bookQuantity = Number(product.quantity);
      if (!Number.isFinite(bookQuantity) || bookQuantity < 0 || bookQuantity > 999999) {
        return { error: { status: 409, message: "Product book quantity is invalid" } };
      }
      const movementId = Number(db.get(
        "SELECT COALESCE(MAX(id), 0) AS id FROM inventory_movements WHERE product_id=? AND branch_id=?",
        [productId, req.branchId]
      )?.id || 0);
      const info = db.run(
        `INSERT INTO stocktake_counts
          (stocktake_id, branch_id, product_id, product_name, counted_quantity,
           book_quantity_at_count, movement_id_at_count, note, counted_by, counted_by_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [stocktakeId, req.branchId, productId, product.name, countedQuantity,
          bookQuantity, movementId, note, req.user.id || null, actorName(req.user)]
      );
      return { id: info.lastInsertRowid, productName: product.name };
    }).immediate();
    if (result.error) {
      return res.status(result.error.status).json({ success: false, message: result.error.message });
    }
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    console.error("Record stocktake count error:", error);
    return res.status(500).json({ success: false, message: "Failed to record count" });
  }
});

router.post("/:id/scan", auth, branchContext, requireResource("products"), (req, res) => {
  const stocktakeId = validId(req.params.id);
  const barcode = cleanBarcode(req.body?.barcode);
  const mode = req.body?.mode === undefined ? "increment" : String(req.body.mode).trim();
  const rawQty = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);
  const note = cleanNote(req.body?.note);
  const hasExpectedLastCountId = req.body?.expectedLastCountId !== undefined && req.body?.expectedLastCountId !== null;
  const expectedLastCountId = hasExpectedLastCountId ? Number(req.body.expectedLastCountId) : null;

  if (!stocktakeId) {
    return res.status(400).json({ success: false, message: "Invalid stocktake id" });
  }
  if (!barcode || barcode.length > MAX_BARCODE_LENGTH) {
    return res.status(400).json({ success: false, message: "A valid barcode (1 to 128 characters) is required" });
  }
  if (mode !== "increment" && mode !== "set") {
    return res.status(400).json({ success: false, message: "Scan mode must be increment or set" });
  }
  if (
    !Number.isFinite(rawQty)
    || rawQty > 999999
    || (mode === "increment" ? rawQty <= 0 : rawQty < 0)
  ) {
    return res.status(400).json({
      success: false,
      message: mode === "increment"
        ? "Scan quantity must be greater than 0 and up to 999999"
        : "Counted quantity must be from 0 to 999999"
    });
  }
  if (note.length > MAX_NOTE_LENGTH) {
    return res.status(400).json({ success: false, message: "Note must be 500 characters or fewer" });
  }
  if (hasExpectedLastCountId && (!Number.isSafeInteger(expectedLastCountId) || expectedLastCountId < 0)) {
    return res.status(400).json({ success: false, message: "Invalid expectedLastCountId" });
  }

  try {
    const result = db.transaction(() => {
      const stocktake = db.get(
        "SELECT id FROM stocktakes WHERE id=? AND branch_id=? AND status='counting'",
        [stocktakeId, req.branchId]
      );
      if (!stocktake) return { error: { status: 404, message: "Stocktake not found" } };
      if (isApproved(stocktakeId, req.branchId)) {
        return { error: { status: 409, message: "Stocktake session is already approved and closed" } };
      }

      const matches = db.query(
        "SELECT id, name, barcode, quantity FROM products WHERE barcode=? AND branch_id=? LIMIT 2",
        [barcode, req.branchId]
      );
      if (matches.length === 0) {
        return { error: { status: 404, message: "Barcode not found in this branch" } };
      }
      if (matches.length > 1) {
        return { error: { status: 409, message: "Multiple products share this barcode; select the product manually" } };
      }

      const product = matches[0];
      const bookQuantity = Number(product.quantity);
      if (!Number.isFinite(bookQuantity) || bookQuantity < 0 || bookQuantity > 999999) {
        return { error: { status: 409, message: "Product book quantity is invalid" } };
      }

      const latestCount = db.get(
        `SELECT id, counted_quantity
         FROM stocktake_counts
         WHERE stocktake_id=? AND branch_id=? AND product_id=?
         ORDER BY id DESC LIMIT 1`,
        [stocktakeId, req.branchId, product.id]
      );
      const latestCountId = Number(latestCount?.id || 0);
      if (hasExpectedLastCountId && latestCountId !== expectedLastCountId) {
        return { error: { status: 409, message: "Count changed before scan was saved; refresh and scan again" } };
      }

      const previousCounted = latestCount ? Number(latestCount.counted_quantity) : 0;
      const nextCounted = mode === "increment" ? previousCounted + rawQty : rawQty;
      if (!Number.isFinite(nextCounted) || nextCounted < 0 || nextCounted > 999999) {
        return { error: { status: 400, message: "Counted quantity must be from 0 to 999999" } };
      }

      const movementId = Number(db.get(
        "SELECT COALESCE(MAX(id), 0) AS id FROM inventory_movements WHERE product_id=? AND branch_id=?",
        [product.id, req.branchId]
      )?.id || 0);
      const info = db.run(
        `INSERT INTO stocktake_counts
          (stocktake_id, branch_id, product_id, product_name, counted_quantity,
           book_quantity_at_count, movement_id_at_count, note, counted_by, counted_by_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [stocktakeId, req.branchId, product.id, product.name, nextCounted,
          bookQuantity, movementId, note, req.user.id || null, actorName(req.user)]
      );
      const countAttempts = Number(db.get(
        "SELECT COUNT(*) AS total FROM stocktake_counts WHERE stocktake_id=? AND branch_id=? AND product_id=?",
        [stocktakeId, req.branchId, product.id]
      )?.total || 1);

      return {
        id: info.lastInsertRowid,
        stocktakeId,
        productId: product.id,
        productName: product.name,
        barcode: product.barcode,
        mode,
        previousCountedQuantity: latestCount ? previousCounted : null,
        deltaQuantity: mode === "increment" ? rawQty : nextCounted - previousCounted,
        countedQuantity: nextCounted,
        bookQuantityAtCount: bookQuantity,
        countAttempts
      };
    }).immediate();

    if (result.error) {
      return res.status(result.error.status).json({ success: false, message: result.error.message });
    }
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    console.error("Scan stocktake barcode error:", error);
    return res.status(500).json({ success: false, message: "Failed to record scanned count" });
  }
});

router.post("/:id/approve", auth, branchContext, requireResource("products"), (req, res) => {
  if (!isFullAdminRole(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "Only owner, superadmin, or admin can approve stocktakes"
    });
  }

  const stocktakeId = validId(req.params.id);
  const sessionReason = cleanNote(req.body?.reason);
  const rawLineReasons = req.body?.lineReasons && typeof req.body.lineReasons === "object"
    ? req.body.lineReasons
    : {};

  if (!stocktakeId) {
    return res.status(400).json({ success: false, message: "Invalid stocktake id" });
  }
  if (sessionReason.length > MAX_NOTE_LENGTH) {
    return res.status(400).json({ success: false, message: "Reason must be 500 characters or fewer" });
  }

  try {
    const result = db.transaction(() => {
      const stocktake = db.get(
        "SELECT id FROM stocktakes WHERE id=? AND branch_id=?",
        [stocktakeId, req.branchId]
      );
      if (!stocktake) return { error: { status: 404, message: "Stocktake not found" } };
      if (isApproved(stocktakeId, req.branchId)) {
        return { error: { status: 409, message: "Stocktake session is already approved and closed" } };
      }

      const lines = loadSessionLines(stocktakeId, req.branchId);
      if (lines.length === 0) {
        return { error: { status: 400, message: "Cannot approve an empty stocktake session" } };
      }

      const prepared = [];
      let adjustedLineCount = 0;

      for (const line of lines) {
        const lineReasonRaw = rawLineReasons[line.product_id] ?? rawLineReasons[String(line.product_id)];
        const lineReason = cleanNote(lineReasonRaw) || sessionReason;
        if (lineReason.length > MAX_NOTE_LENGTH) {
          return { error: { status: 400, message: "Reason must be 500 characters or fewer" } };
        }

        const hasVariance = Math.abs(line.variance) >= VARIANCE_EPSILON;
        if (hasVariance) {
          if (!lineReason) {
            return {
              error: {
                status: 400,
                message: "A reason is required when approving stocktake variances"
              }
            };
          }
          const product = db.get(
            "SELECT id, name, quantity FROM products WHERE id=? AND branch_id=?",
            [line.product_id, req.branchId]
          );
          if (!product) {
            return {
              error: {
                status: 409,
                message: `Product "${line.product_name}" is no longer available in this branch`
              }
            };
          }
          const currentQty = Number(product.quantity);
          const expectedQty = Number(line.book_quantity_now);
          if (!Number.isFinite(currentQty) || Math.abs(currentQty - expectedQty) >= VARIANCE_EPSILON) {
            return {
              error: {
                status: 409,
                message: `Stock for "${line.product_name}" changed outside the ledger; review before approving`
              }
            };
          }
          const afterQty = Math.round((currentQty + line.variance) * 1000000) / 1000000;
          if (!Number.isFinite(afterQty) || afterQty < 0 || afterQty > 999999) {
            return {
              error: {
                status: 409,
                message: `Adjusted quantity for "${line.product_name}" is out of range`
              }
            };
          }
          adjustedLineCount += 1;
          prepared.push({
            line,
            hasVariance: true,
            lineReason,
            currentQty,
            afterQty,
            productName: product.name
          });
        } else {
          prepared.push({
            line,
            hasVariance: false,
            lineReason,
            currentQty: Number(line.book_quantity_now),
            afterQty: Number(line.book_quantity_now),
            productName: line.product_name
          });
        }
      }

      const approvalInfo = db.run(
        `INSERT INTO stocktake_approvals
          (stocktake_id, branch_id, status, reason, line_count, adjusted_line_count, approved_by, approved_by_name)
         VALUES (?, ?, 'approved', ?, ?, ?, ?, ?)`,
        [
          stocktakeId,
          req.branchId,
          sessionReason,
          lines.length,
          adjustedLineCount,
          req.user.id || null,
          actorName(req.user)
        ]
      );
      const approvalId = approvalInfo.lastInsertRowid;

      for (const entry of prepared) {
        let movementId = null;
        if (entry.hasVariance) {
          const update = db.run(
            "UPDATE products SET quantity=? WHERE id=? AND branch_id=? AND quantity=?",
            [entry.afterQty, entry.line.product_id, req.branchId, entry.currentQty]
          );
          if (update.changes !== 1) {
            throw new Error(`Stock changed concurrently for product ${entry.line.product_id}`);
          }
          const movement = recordStockMovement(db, {
            productId: entry.line.product_id,
            branchId: req.branchId,
            productName: entry.productName,
            movementType: "stocktake_adjustment",
            quantityDelta: entry.line.variance,
            quantityBefore: entry.currentQty,
            quantityAfter: entry.afterQty,
            sourceType: "stocktake",
            sourceId: stocktakeId,
            actor: req.user,
            note: entry.lineReason
          });
          movementId = movement.lastInsertRowid;
        }

        db.run(
          `INSERT INTO stocktake_adjustments
            (approval_id, stocktake_id, branch_id, product_id, product_name,
             counted_quantity, expected_book_quantity, variance, movement_id, reason)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            approvalId,
            stocktakeId,
            req.branchId,
            entry.line.product_id,
            entry.productName,
            entry.line.counted_quantity,
            entry.line.book_quantity_now,
            entry.line.variance,
            movementId,
            entry.lineReason
          ]
        );
      }

      return {
        approval: db.get("SELECT * FROM stocktake_approvals WHERE id=?", [approvalId]),
        adjustments: db.query(
          "SELECT * FROM stocktake_adjustments WHERE approval_id=? ORDER BY product_name COLLATE NOCASE, product_id",
          [approvalId]
        ),
        lineCount: lines.length,
        adjustedLineCount
      };
    }).immediate();

    if (result.error) {
      return res.status(result.error.status).json({ success: false, message: result.error.message });
    }

    logActivity(
      req.user,
      "APPROVE_STOCKTAKE",
      `Session #${stocktakeId} (${result.adjustedLineCount}/${result.lineCount} adjusted)`,
      req.ip,
      req.branchId
    );
    const io = req.app.get("io");
    emitToBranch(io, req.branchId, "productsUpdated");
    emitToBranch(io, req.branchId, "dashboardUpdated");

    return res.json({ success: true, data: result });
  } catch (error) {
    console.error("Approve stocktake error:", error);
    return res.status(500).json({ success: false, message: "Failed to approve stocktake" });
  }
});

module.exports = router;
