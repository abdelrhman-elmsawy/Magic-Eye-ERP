"use strict";

const router = require("express").Router();
const db = require("../db");
const auth = require("../middleware/auth");
const branchContext = require("../middleware/branchContext");
const { requireResource } = require("../middleware/authorizeResource");
const { getPagination } = require("../utils/pagination");

const MAX_LIMIT = 100;
const MAX_NOTE_LENGTH = 500;

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function cleanNote(value) {
  return String(value || "").trim();
}

function actorName(user) {
  return String(user?.username || user?.name || "").trim() || null;
}

router.get("/", auth, branchContext, requireResource("products"), (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req.query, { maxLimit: MAX_LIMIT, defaultLimit: 25 });
    const rows = db.query(
      `SELECT s.id, s.status, s.note, s.created_by, s.created_by_name, s.created_at,
              (SELECT COUNT(DISTINCT c.product_id)
               FROM stocktake_counts c WHERE c.stocktake_id=s.id) AS line_count
       FROM stocktakes s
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
    const stocktake = db.get("SELECT * FROM stocktakes WHERE id=? AND branch_id=?", [id, req.branchId]);
    if (!stocktake) return res.status(404).json({ success: false, message: "Stocktake not found" });
    const lines = db.query(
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
      [id, req.branchId]
    ).map((line) => ({
      ...line,
      variance: Number(line.counted_quantity) - Number(line.book_quantity_now)
    }));
    return res.json({ success: true, data: { stocktake, lines } });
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

const MAX_BARCODE_LENGTH = 128;

function cleanBarcode(value) {
  return String(value || "").trim();
}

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

module.exports = router;
