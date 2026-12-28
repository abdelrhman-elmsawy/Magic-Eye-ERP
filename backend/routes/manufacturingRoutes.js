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

function generateOrderNumber(branchId) {
  const row = db
    .prepare("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM production_orders")
    .get();
  return `PRD-B${branchId}-${String(Number(row?.next_id || 1)).padStart(6, "0")}`;
}

function requireManufacturingAdmin(req, res, next) {
  if (!isFullAdminRole(req.user?.role)) {
    return res.status(403).json({
      success: false,
      message: "Only owner, superadmin, or admin can manage manufacturing and production orders"
    });
  }
  return next();
}

function getBomWithComponents(bomId, branchId) {
  const bom = db
    .prepare("SELECT * FROM bills_of_material WHERE id = ? AND branch_id = ?")
    .get(bomId, branchId);
  if (!bom) return null;
  const components = db
    .prepare(`
      SELECT bc.*, p.name AS component_name
      FROM bom_components bc
      LEFT JOIN products p ON p.id = bc.component_product_id
      WHERE bc.bom_id = ?
      ORDER BY bc.sort_order ASC, bc.id ASC
    `)
    .all(bomId);
  return { ...bom, components };
}

router.use(auth, branchContext, requireManufacturingAdmin);

/* =========================
   BILLS OF MATERIAL (BOM)
========================= */

router.get("/boms", (req, res) => {
  try {
    const rows = db
      .prepare(`
        SELECT b.*, p.name AS finished_product_name
        FROM bills_of_material b
        LEFT JOIN products p ON p.id = b.finished_product_id
        WHERE b.branch_id = ?
        ORDER BY b.id DESC
      `)
      .all(req.branchId);
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST BOMS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load BOMs" });
  }
});

router.get("/boms/:id", (req, res) => {
  try {
    const id = Number(req.params.id);
    const bom = getBomWithComponents(id, req.branchId);
    if (!bom) {
      return res.status(404).json({ success: false, message: "BOM not found in active branch" });
    }
    return res.json({ success: true, data: bom });
  } catch (err) {
    console.error("GET BOM ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load BOM" });
  }
});

router.post("/boms", (req, res) => {
  try {
    const bomCode = String(req.body?.bom_code || "").trim();
    const nameAr = String(req.body?.name_ar || "").trim();
    const nameEn = String(req.body?.name_en || "").trim();
    const finishedProductId = Number(req.body?.finished_product_id);
    const outputQuantity = Number(req.body?.output_quantity ?? 1);
    const notes = String(req.body?.notes || "").trim();
    const components = Array.isArray(req.body?.components) ? req.body.components : [];

    if (!bomCode || !nameAr || !nameEn) {
      return res.status(400).json({ success: false, message: "bom_code, name_ar, and name_en are required" });
    }
    if (!Number.isInteger(finishedProductId) || finishedProductId <= 0) {
      return res.status(400).json({ success: false, message: "Valid finished_product_id is required" });
    }
    if (!Number.isFinite(outputQuantity) || outputQuantity <= 0) {
      return res.status(400).json({ success: false, message: "output_quantity must be positive" });
    }
    if (components.length === 0) {
      return res.status(400).json({ success: false, message: "At least one BOM component is required" });
    }

    const exists = db.prepare("SELECT id FROM bills_of_material WHERE bom_code = ?").get(bomCode);
    if (exists) {
      return res.status(409).json({ success: false, message: "BOM code already exists" });
    }

    const createTx = db.transaction(() => {
      const finishedProduct = db
        .prepare("SELECT id FROM products WHERE id = ? AND branch_id = ?")
        .get(finishedProductId, req.branchId);
      if (!finishedProduct) {
        throw Object.assign(new Error("Finished product not found in active branch"), { status: 404 });
      }

      const insert = db
        .prepare(`
          INSERT INTO bills_of_material (
            branch_id, bom_code, name_ar, name_en, finished_product_id, output_quantity, is_active, notes
          ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)
        `)
        .run(req.branchId, bomCode, nameAr, nameEn, finishedProductId, outputQuantity, notes);

      const compStmt = db.prepare(`
        INSERT INTO bom_components (
          bom_id, component_product_id, quantity_required, unit_cost_cents, sort_order
        ) VALUES (?, ?, ?, ?, ?)
      `);

      components.forEach((comp, index) => {
        const compId = Number(comp?.component_product_id);
        const qty = Number(comp?.quantity_required);
        const unitCostCents = Number(comp?.unit_cost_cents ?? 0);
        if (!Number.isInteger(compId) || compId <= 0) {
          throw Object.assign(new Error(`Component ${index + 1}: invalid component_product_id`), { status: 400 });
        }
        const compProduct = db
          .prepare("SELECT id FROM products WHERE id = ? AND branch_id = ?")
          .get(compId, req.branchId);
        if (!compProduct) {
          throw Object.assign(
            new Error(`Component ${index + 1}: product #${compId} not found in active branch`),
            { status: 404 }
          );
        }
        if (!Number.isFinite(qty) || qty <= 0) {
          throw Object.assign(new Error(`Component ${index + 1}: quantity_required must be positive`), { status: 400 });
        }
        if (!Number.isInteger(unitCostCents) || unitCostCents < 0) {
          throw Object.assign(new Error(`Component ${index + 1}: unit_cost_cents must be a non-negative integer`), { status: 400 });
        }
        compStmt.run(insert.lastInsertRowid, compId, qty, unitCostCents, index);
      });

      return getBomWithComponents(insert.lastInsertRowid, req.branchId);
    });

    const created = createTx.immediate();
    logActivity(req.user, "CREATE_BOM", `Created BOM ${bomCode}`, req.ip, req.branchId);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("CREATE BOM ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create BOM" });
  }
});

/* =========================
   PRODUCTION ORDERS
========================= */

router.get("/orders", (req, res) => {
  try {
    const rows = db
      .prepare(`
        SELECT po.*, b.bom_code, b.name_ar AS bom_name_ar, b.name_en AS bom_name_en
        FROM production_orders po
        JOIN bills_of_material b ON b.id = po.bom_id
        WHERE po.branch_id = ?
        ORDER BY po.id DESC
      `)
      .all(req.branchId);
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST PRODUCTION ORDERS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load production orders" });
  }
});

router.post("/orders", (req, res) => {
  try {
    const bomId = Number(req.body?.bom_id);
    const warehouseId = req.body?.warehouse_id ? Number(req.body.warehouse_id) : null;
    const plannedQuantity = Number(req.body?.planned_quantity);
    const notes = String(req.body?.notes || "").trim();

    if (!Number.isInteger(bomId) || bomId <= 0) {
      return res.status(400).json({ success: false, message: "Valid bom_id is required" });
    }
    if (!Number.isFinite(plannedQuantity) || plannedQuantity <= 0) {
      return res.status(400).json({ success: false, message: "planned_quantity must be positive" });
    }

    const bom = getBomWithComponents(bomId, req.branchId);
    if (!bom) {
      return res.status(404).json({ success: false, message: "BOM not found in active branch" });
    }
    if (warehouseId) {
      const wh = db
        .prepare("SELECT id FROM warehouses WHERE id = ? AND branch_id = ?")
        .get(warehouseId, req.branchId);
      if (!wh) {
        return res.status(404).json({ success: false, message: "Warehouse not found in active branch" });
      }
    }

    const scale = plannedQuantity / bom.output_quantity;
    const estimatedCostCents = bom.components.reduce(
      (sum, comp) => sum + Math.round(comp.quantity_required * scale * comp.unit_cost_cents),
      0
    );

    const orderNumber = generateOrderNumber(req.branchId);
    const result = db
      .prepare(`
        INSERT INTO production_orders (
          branch_id, order_number, bom_id, warehouse_id, planned_quantity,
          actual_quantity, estimated_cost_cents, status, notes, actor_id, actor_name
        ) VALUES (?, ?, ?, ?, ?, 0, ?, 'draft', ?, ?, ?)
      `)
      .run(
        req.branchId,
        orderNumber,
        bomId,
        warehouseId,
        plannedQuantity,
        estimatedCostCents,
        notes,
        req.user?.id || null,
        req.user?.username || req.user?.name || null
      );

    const created = db.prepare("SELECT * FROM production_orders WHERE id = ?").get(result.lastInsertRowid);
    logActivity(req.user, "CREATE_PRODUCTION_ORDER", `Created production order ${orderNumber}`, req.ip, req.branchId);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error("CREATE PRODUCTION ORDER ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create production order" });
  }
});

router.post("/orders/:id/start", (req, res) => {
  try {
    const id = Number(req.params.id);
    const order = db
      .prepare("SELECT * FROM production_orders WHERE id = ? AND branch_id = ?")
      .get(id, req.branchId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Production order not found in active branch" });
    }
    if (order.status !== "draft") {
      return res.status(409).json({ success: false, message: "Only draft orders can be started" });
    }
    db.prepare(`
      UPDATE production_orders
      SET status = 'in_progress', started_at = CURRENT_TIMESTAMP
      WHERE id = ? AND branch_id = ?
    `).run(id, req.branchId);
    const updated = db.prepare("SELECT * FROM production_orders WHERE id = ?").get(id);
    logActivity(req.user, "START_PRODUCTION_ORDER", `Started order ${order.order_number}`, req.ip, req.branchId);
    return res.json({ success: true, data: updated });
  } catch (err) {
    console.error("START PRODUCTION ORDER ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to start production order" });
  }
});

router.post("/orders/:id/complete", (req, res) => {
  try {
    const id = Number(req.params.id);
    const completeTx = db.transaction(() => {
      const order = db
        .prepare("SELECT * FROM production_orders WHERE id = ? AND branch_id = ?")
        .get(id, req.branchId);
      if (!order) {
        throw Object.assign(new Error("Production order not found in active branch"), { status: 404 });
      }
      if (!["draft", "in_progress"].includes(order.status)) {
        throw Object.assign(new Error(`Order cannot be completed from status ${order.status}`), { status: 409 });
      }

      const actualQuantity =
        req.body?.actual_quantity !== undefined ? Number(req.body.actual_quantity) : order.planned_quantity;
      if (!Number.isFinite(actualQuantity) || actualQuantity <= 0) {
        throw Object.assign(new Error("actual_quantity must be positive"), { status: 400 });
      }

      const bom = getBomWithComponents(order.bom_id, req.branchId);
      const scale = actualQuantity / bom.output_quantity;

      if (order.warehouse_id) {
        for (const comp of bom.components) {
          const needed = comp.quantity_required * scale;
          const stock = db
            .prepare("SELECT quantity FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ? AND branch_id = ?")
            .get(order.warehouse_id, comp.component_product_id, req.branchId);
          if (Number(stock?.quantity || 0) < needed) {
            throw Object.assign(
              new Error(`Insufficient component stock for product ${comp.component_product_id}`),
              { status: 409 }
            );
          }
        }

        for (const comp of bom.components) {
          const needed = comp.quantity_required * scale;
          db.prepare(`
            UPDATE warehouse_stock
            SET quantity = quantity - ?, updated_at = CURRENT_TIMESTAMP
            WHERE warehouse_id = ? AND product_id = ? AND branch_id = ?
          `).run(needed, order.warehouse_id, comp.component_product_id, req.branchId);
        }

        db.prepare(`
          INSERT INTO warehouse_stock (warehouse_id, product_id, branch_id, quantity, updated_at)
          VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(warehouse_id, product_id)
          DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = CURRENT_TIMESTAMP
        `).run(order.warehouse_id, bom.finished_product_id, req.branchId, actualQuantity);
      }

      const consumeStmt = db.prepare(`
        INSERT INTO production_consumptions (
          order_id, branch_id, component_product_id, quantity_consumed, unit_cost_cents
        ) VALUES (?, ?, ?, ?, ?)
      `);
      for (const comp of bom.components) {
        consumeStmt.run(
          order.id,
          req.branchId,
          comp.component_product_id,
          comp.quantity_required * scale,
          comp.unit_cost_cents
        );
      }

      db.prepare(`
        UPDATE production_orders
        SET status = 'completed', actual_quantity = ?, completed_at = CURRENT_TIMESTAMP
        WHERE id = ? AND branch_id = ?
      `).run(actualQuantity, order.id, req.branchId);

      const consumptions = db
        .prepare("SELECT * FROM production_consumptions WHERE order_id = ? ORDER BY id ASC")
        .all(order.id);
      return {
        order: db.prepare("SELECT * FROM production_orders WHERE id = ?").get(order.id),
        consumptions
      };
    });

    const result = completeTx.immediate();
    logActivity(req.user, "COMPLETE_PRODUCTION_ORDER", `Completed order ${result.order.order_number}`, req.ip, req.branchId);
    return res.json({ success: true, data: result });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("COMPLETE PRODUCTION ORDER ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to complete production order" });
  }
});

router.post("/orders/:id/cancel", (req, res) => {
  try {
    const id = Number(req.params.id);
    const order = db
      .prepare("SELECT * FROM production_orders WHERE id = ? AND branch_id = ?")
      .get(id, req.branchId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Production order not found in active branch" });
    }
    if (!["draft", "in_progress"].includes(order.status)) {
      return res.status(409).json({ success: false, message: "Completed or cancelled orders cannot be cancelled" });
    }
    db.prepare("UPDATE production_orders SET status = 'cancelled' WHERE id = ? AND branch_id = ?")
      .run(id, req.branchId);
    const updated = db.prepare("SELECT * FROM production_orders WHERE id = ?").get(id);
    logActivity(req.user, "CANCEL_PRODUCTION_ORDER", `Cancelled order ${order.order_number}`, req.ip, req.branchId);
    return res.json({ success: true, data: updated });
  } catch (err) {
    console.error("CANCEL PRODUCTION ORDER ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to cancel production order" });
  }
});

module.exports = router;
