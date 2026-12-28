"use strict";

const express = require("express");
const router = express.Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);

const db = require("../db");
const auth = require("../middleware/auth");
const branchContext = require("../middleware/branchContext");
const { requireResource } = require("../middleware/authorizeResource");
const { isFullAdminRole } = require("../utils/rolePolicy");
const { toCents, fromCents } = require("../utils/money");
const logActivity = require("../utils/logger");

function generateTransferNumber(branchId) {
  const row = db
    .prepare("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM warehouse_transfers")
    .get();
  return `WHT-B${branchId}-${String(Number(row?.next_id || 1)).padStart(6, "0")}`;
}

function requireWarehouseAdmin(req, res, next) {
  if (!isFullAdminRole(req.user?.role)) {
    return res.status(403).json({
      success: false,
      message: "Only owner, superadmin, or admin can manage warehouses and transfers"
    });
  }
  return next();
}

router.use(auth, branchContext, requireResource("products"));

/* =========================
   WAREHOUSES
========================= */

router.get("/", (req, res) => {
  try {
    const rows = db
      .prepare(`
        SELECT w.*,
               COALESCE(COUNT(ws.id), 0) AS sku_count,
               COALESCE(SUM(ws.quantity), 0) AS total_units
        FROM warehouses w
        LEFT JOIN warehouse_stock ws ON ws.warehouse_id = w.id
        WHERE w.branch_id = ?
        GROUP BY w.id
        ORDER BY w.is_default DESC, w.code ASC
      `)
      .all(req.branchId);
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST WAREHOUSES ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load warehouses" });
  }
});

router.post("/", requireWarehouseAdmin, (req, res) => {
  try {
    const code = String(req.body?.code || "").trim();
    const nameAr = String(req.body?.name_ar || "").trim();
    const nameEn = String(req.body?.name_en || "").trim();
    const isDefault = req.body?.is_default ? 1 : 0;

    if (!code || !/^[A-Za-z0-9._-]{2,24}$/.test(code)) {
      return res.status(400).json({ success: false, message: "Valid warehouse code is required" });
    }
    if (!nameAr || !nameEn) {
      return res.status(400).json({ success: false, message: "Both Arabic and English names are required" });
    }

    const exists = db.prepare("SELECT id FROM warehouses WHERE code = ?").get(code);
    if (exists) {
      return res.status(409).json({ success: false, message: "Warehouse code already exists" });
    }

    const createTx = db.transaction(() => {
      if (isDefault) {
        db.prepare("UPDATE warehouses SET is_default = 0 WHERE branch_id = ?").run(req.branchId);
      }
      const result = db
        .prepare(`
          INSERT INTO warehouses (branch_id, code, name_ar, name_en, is_default, is_active)
          VALUES (?, ?, ?, ?, ?, 1)
        `)
        .run(req.branchId, code, nameAr, nameEn, isDefault);
      return db.prepare("SELECT * FROM warehouses WHERE id = ?").get(result.lastInsertRowid);
    });

    const created = createTx.immediate();
    logActivity(req.user, "CREATE_WAREHOUSE", `Created warehouse ${created.code}`, req.ip, req.branchId);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error("CREATE WAREHOUSE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create warehouse" });
  }
});

/* =========================
   WAREHOUSE STOCK & TRANSFERS
========================= */

router.get("/:id/stock", (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid warehouse id" });
    }
    const warehouse = db
      .prepare("SELECT id FROM warehouses WHERE id = ? AND branch_id = ?")
      .get(id, req.branchId);
    if (!warehouse) {
      return res.status(404).json({ success: false, message: "Warehouse not found in active branch" });
    }

    const rows = db
      .prepare(`
        SELECT ws.id, ws.warehouse_id, ws.product_id, ws.quantity, ws.updated_at,
               p.name AS product_name, p.barcode
        FROM warehouse_stock ws
        JOIN products p ON p.id = ws.product_id
        WHERE ws.warehouse_id = ? AND ws.branch_id = ?
        ORDER BY p.name ASC
      `)
      .all(id, req.branchId);

    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST WAREHOUSE STOCK ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load warehouse stock" });
  }
});

router.post("/stock/assign", requireWarehouseAdmin, (req, res) => {
  try {
    const warehouseId = Number(req.body?.warehouse_id);
    const productId = Number(req.body?.product_id);
    const quantity = Number(req.body?.quantity);

    if (!Number.isInteger(warehouseId) || warehouseId <= 0 || !Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ success: false, message: "Valid warehouse_id and product_id are required" });
    }
    if (!Number.isFinite(quantity) || quantity < 0) {
      return res.status(400).json({ success: false, message: "quantity must be a non-negative number" });
    }

    const wh = db.prepare("SELECT id FROM warehouses WHERE id = ? AND branch_id = ?").get(warehouseId, req.branchId);
    const prod = db.prepare("SELECT id FROM products WHERE id = ? AND branch_id = ?").get(productId, req.branchId);
    if (!wh || !prod) {
      return res.status(404).json({ success: false, message: "Warehouse or product not found in active branch" });
    }

    db.prepare(`
      INSERT INTO warehouse_stock (warehouse_id, product_id, branch_id, quantity, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(warehouse_id, product_id)
      DO UPDATE SET quantity = excluded.quantity, updated_at = CURRENT_TIMESTAMP
    `).run(warehouseId, productId, req.branchId, quantity);

    const row = db
      .prepare("SELECT * FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ?")
      .get(warehouseId, productId);
    return res.json({ success: true, data: row });
  } catch (err) {
    console.error("ASSIGN WAREHOUSE STOCK ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to assign warehouse stock" });
  }
});

router.post("/transfers", requireWarehouseAdmin, (req, res) => {
  try {
    const fromWarehouseId = Number(req.body?.from_warehouse_id);
    const toWarehouseId = Number(req.body?.to_warehouse_id);
    const productId = Number(req.body?.product_id);
    const quantity = Number(req.body?.quantity);
    const note = String(req.body?.note || "").trim();

    if (!Number.isInteger(fromWarehouseId) || fromWarehouseId <= 0 || !Number.isInteger(toWarehouseId) || toWarehouseId <= 0) {
      return res.status(400).json({ success: false, message: "Valid source and destination warehouse ids are required" });
    }
    if (fromWarehouseId === toWarehouseId) {
      return res.status(400).json({ success: false, message: "Source and destination warehouses must differ" });
    }
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ success: false, message: "Valid product_id is required" });
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return res.status(400).json({ success: false, message: "quantity must be a positive number" });
    }

    const transferTx = db.transaction(() => {
      const fromWh = db.prepare("SELECT * FROM warehouses WHERE id = ? AND branch_id = ?").get(fromWarehouseId, req.branchId);
      const toWh = db.prepare("SELECT * FROM warehouses WHERE id = ? AND branch_id = ?").get(toWarehouseId, req.branchId);
      if (!fromWh || !toWh) {
        const err = new Error("Warehouse not found in active branch");
        err.status = 404;
        throw err;
      }

      const prod = db.prepare("SELECT id FROM products WHERE id = ? AND branch_id = ?").get(productId, req.branchId);
      if (!prod) {
        const err = new Error("Product not found in active branch");
        err.status = 404;
        throw err;
      }

      const sourceStock = db
        .prepare("SELECT quantity FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ? AND branch_id = ?")
        .get(fromWarehouseId, productId, req.branchId);

      const available = Number(sourceStock?.quantity || 0);
      if (available < quantity) {
        const err = new Error("Insufficient stock in source warehouse");
        err.status = 409;
        throw err;
      }

      db.prepare(`
        UPDATE warehouse_stock
        SET quantity = quantity - ?, updated_at = CURRENT_TIMESTAMP
        WHERE warehouse_id = ? AND product_id = ? AND branch_id = ?
      `).run(quantity, fromWarehouseId, productId, req.branchId);

      db.prepare(`
        INSERT INTO warehouse_stock (warehouse_id, product_id, branch_id, quantity, updated_at)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(warehouse_id, product_id)
        DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = CURRENT_TIMESTAMP
      `).run(toWarehouseId, productId, req.branchId, quantity);

      const transferNumber = generateTransferNumber(req.branchId);
      const insert = db
        .prepare(`
          INSERT INTO warehouse_transfers (
            transfer_number, branch_id, from_warehouse_id, to_warehouse_id,
            product_id, quantity, note, actor_id, actor_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          transferNumber,
          req.branchId,
          fromWarehouseId,
          toWarehouseId,
          productId,
          quantity,
          note,
          req.user?.id || null,
          req.user?.username || req.user?.name || null
        );

      return db.prepare("SELECT * FROM warehouse_transfers WHERE id = ?").get(insert.lastInsertRowid);
    });

    const created = transferTx.immediate();
    logActivity(
      req.user,
      "WAREHOUSE_TRANSFER",
      `${created.transfer_number}: ${quantity} units of #${productId}`,
      req.ip,
      req.branchId
    );
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    if (err?.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("WAREHOUSE TRANSFER ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to transfer warehouse stock" });
  }
});

/* =========================
   PRODUCT UNITS & BARCODES
========================= */

router.get("/units/:productId", (req, res) => {
  try {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ success: false, message: "Invalid productId" });
    }
    const product = db
      .prepare("SELECT id FROM products WHERE id = ? AND branch_id = ?")
      .get(productId, req.branchId);
    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found in active branch" });
    }
    const rows = db
      .prepare(`
        SELECT *
        FROM product_units
        WHERE product_id = ? AND branch_id = ?
        ORDER BY conversion_factor ASC, id ASC
      `)
      .all(productId, req.branchId)
      .map((row) => ({
        ...row,
        sale_price: row.sale_price_cents != null ? fromCents(row.sale_price_cents) : null
      }));
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST PRODUCT UNITS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load product units" });
  }
});

router.post("/units", requireWarehouseAdmin, (req, res) => {
  try {
    const productId = Number(req.body?.product_id);
    const unitName = String(req.body?.unit_name || "").trim();
    const barcode = String(req.body?.barcode || "").trim();
    const conversionFactor = Number(req.body?.conversion_factor ?? 1);
    const salePriceCents =
      req.body?.sale_price !== undefined && req.body?.sale_price !== null && req.body?.sale_price !== ""
        ? toCents(Number(req.body.sale_price))
        : null;

    if (!Number.isInteger(productId) || productId <= 0 || !unitName || !barcode) {
      return res.status(400).json({ success: false, message: "product_id, unit_name, and barcode are required" });
    }
    if (!Number.isFinite(conversionFactor) || conversionFactor <= 0) {
      return res.status(400).json({ success: false, message: "conversion_factor must be a positive number" });
    }

    const prod = db.prepare("SELECT id FROM products WHERE id = ? AND branch_id = ?").get(productId, req.branchId);
    if (!prod) {
      return res.status(404).json({ success: false, message: "Product not found in active branch" });
    }
    const dup = db.prepare("SELECT id FROM product_units WHERE barcode = ?").get(barcode);
    if (dup) {
      return res.status(409).json({ success: false, message: "Unit barcode already exists" });
    }

    const result = db
      .prepare(`
        INSERT INTO product_units (product_id, branch_id, unit_name, barcode, conversion_factor, sale_price_cents, is_active)
        VALUES (?, ?, ?, ?, ?, ?, 1)
      `)
      .run(productId, req.branchId, unitName, barcode, conversionFactor, salePriceCents);

    const created = db.prepare("SELECT * FROM product_units WHERE id = ?").get(result.lastInsertRowid);
    return res.status(201).json({
      success: true,
      data: {
        ...created,
        sale_price: created.sale_price_cents != null ? fromCents(created.sale_price_cents) : null
      }
    });
  } catch (err) {
    console.error("CREATE PRODUCT UNIT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create product unit" });
  }
});

module.exports = router;
