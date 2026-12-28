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

const ALLOWED_DOC_TYPES = new Set([
  "sale_quote",
  "sale_order",
  "sale_invoice",
  "sale_return",
  "purchase_order",
  "purchase_invoice",
  "purchase_return"
]);

const CONVERSION_MAP = {
  sale_quote: "sale_order",
  sale_order: "sale_invoice",
  purchase_order: "purchase_invoice"
};

function generateDocNumber(branchId, docType) {
  const prefixMap = {
    sale_quote: "SQ",
    sale_order: "SO",
    sale_invoice: "SI",
    sale_return: "SR",
    purchase_order: "PO",
    purchase_invoice: "PI",
    purchase_return: "PR"
  };
  const prefix = prefixMap[docType] || "DOC";
  const row = db
    .prepare("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM commercial_documents")
    .get();
  return `${prefix}-B${branchId}-${String(Number(row?.next_id || 1)).padStart(6, "0")}`;
}

function canManageDocuments(role) {
  const normalized = String(role || "").toLowerCase();
  return isFullAdminRole(normalized) || normalized === "accountant";
}

function requireDocumentRole(req, res, next) {
  if (!canManageDocuments(req.user?.role)) {
    return res.status(403).json({
      success: false,
      message: "Insufficient permissions for commercial documents"
    });
  }
  return next();
}

function computeLines(rawLines) {
  if (!Array.isArray(rawLines) || rawLines.length === 0) {
    throw Object.assign(new Error("At least one document line is required"), { status: 400 });
  }
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  const lines = rawLines.map((line, index) => {
    const qty = Number(line?.quantity);
    const unitPriceCents = Number(line?.unit_price_cents);
    const lineDiscount = Number(line?.discount_cents || 0);
    const lineTax = Number(line?.tax_cents || 0);

    if (!Number.isFinite(qty) || qty <= 0) {
      throw Object.assign(new Error(`Line ${index + 1}: quantity must be positive`), { status: 400 });
    }
    if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) {
      throw Object.assign(new Error(`Line ${index + 1}: unit_price_cents must be a non-negative integer`), { status: 400 });
    }
    if (!Number.isInteger(lineDiscount) || lineDiscount < 0) {
      throw Object.assign(new Error(`Line ${index + 1}: discount_cents must be a non-negative integer`), { status: 400 });
    }
    if (!Number.isInteger(lineTax) || lineTax < 0) {
      throw Object.assign(new Error(`Line ${index + 1}: tax_cents must be a non-negative integer`), { status: 400 });
    }

    const gross = Math.round(qty * unitPriceCents);
    if (lineDiscount > gross) {
      throw Object.assign(new Error(`Line ${index + 1}: discount exceeds line gross amount`), { status: 400 });
    }
    const lineTotal = gross - lineDiscount + lineTax;
    subtotalCents += gross;
    discountCents += lineDiscount;
    taxCents += lineTax;

    return {
      product_id: line?.product_id ? Number(line.product_id) : null,
      description: String(line?.description || "").trim(),
      unit_name: String(line?.unit_name || "").trim(),
      quantity: qty,
      unit_price_cents: unitPriceCents,
      discount_cents: lineDiscount,
      tax_cents: lineTax,
      line_total_cents: lineTotal,
      sort_order: index
    };
  });

  return {
    lines,
    subtotal_cents: subtotalCents,
    discount_cents: discountCents,
    tax_cents: taxCents,
    total_cents: subtotalCents - discountCents + taxCents
  };
}

function getDocumentWithLines(id, branchId) {
  const doc = db
    .prepare("SELECT * FROM commercial_documents WHERE id = ? AND branch_id = ?")
    .get(id, branchId);
  if (!doc) return null;
  const lines = db
    .prepare("SELECT * FROM commercial_document_lines WHERE document_id = ? ORDER BY sort_order ASC, id ASC")
    .all(id);
  return { ...doc, lines };
}

router.use(auth, branchContext, requireDocumentRole);

router.get("/", (req, res) => {
  try {
    const clauses = ["branch_id = ?"];
    const params = [req.branchId];

    if (req.query.doc_type && ALLOWED_DOC_TYPES.has(String(req.query.doc_type))) {
      clauses.push("doc_type = ?");
      params.push(String(req.query.doc_type));
    }
    if (req.query.status) {
      clauses.push("status = ?");
      params.push(String(req.query.status));
    }
    if (req.query.party_id) {
      const partyId = Number(req.query.party_id);
      if (Number.isInteger(partyId) && partyId > 0) {
        clauses.push("party_id = ?");
        params.push(partyId);
      }
    }

    const rows = db
      .prepare(`
        SELECT * FROM commercial_documents
        WHERE ${clauses.join(" AND ")}
        ORDER BY id DESC
      `)
      .all(...params);
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("LIST COMMERCIAL DOCS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load commercial documents" });
  }
});

router.get("/:id", (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid document id" });
    }
    const doc = getDocumentWithLines(id, req.branchId);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Document not found in active branch" });
    }
    return res.json({ success: true, data: doc });
  } catch (err) {
    console.error("GET COMMERCIAL DOC ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load commercial document" });
  }
});

router.post("/", (req, res) => {
  try {
    const docType = String(req.body?.doc_type || "").trim();
    if (!ALLOWED_DOC_TYPES.has(docType)) {
      return res.status(400).json({ success: false, message: "Valid doc_type is required" });
    }
    const docDate = String(req.body?.doc_date || new Date().toISOString().slice(0, 10)).trim();
    const dueDate = req.body?.due_date ? String(req.body.due_date).trim() : null;
    const partyType = ["customer", "supplier", "none"].includes(req.body?.party_type)
      ? req.body.party_type
      : docType.startsWith("sale_")
        ? "customer"
        : "supplier";
    const partyId = req.body?.party_id ? Number(req.body.party_id) : null;
    const partyName = String(req.body?.party_name || "").trim();
    const warehouseId = req.body?.warehouse_id ? Number(req.body.warehouse_id) : null;
    const notes = String(req.body?.notes || "").trim();
    const headerDiscountCents = Number(req.body?.discount_cents || 0);

    if (!Number.isInteger(headerDiscountCents) || headerDiscountCents < 0) {
      return res.status(400).json({ success: false, message: "discount_cents must be a non-negative integer" });
    }

    const computed = computeLines(req.body?.lines);
    const totalDiscount = computed.discount_cents + headerDiscountCents;
    const finalTotal = computed.subtotal_cents - totalDiscount + computed.tax_cents;
    if (finalTotal < 0) {
      return res.status(400).json({ success: false, message: "Header discount exceeds document subtotal" });
    }

    const createTx = db.transaction(() => {
      if (partyId) {
        if (!Number.isSafeInteger(partyId) || partyId <= 0) {
          throw Object.assign(new Error("Invalid party_id"), { status: 400 });
        }
        if (partyType === "customer") {
          const customer = db
            .prepare("SELECT id FROM customers WHERE id = ? AND branch_id = ?")
            .get(partyId, req.branchId);
          if (!customer) {
            throw Object.assign(new Error("Customer not found in active branch"), { status: 404 });
          }
        } else if (partyType === "supplier") {
          const supplier = db
            .prepare("SELECT id FROM suppliers WHERE id = ? AND branch_id = ?")
            .get(partyId, req.branchId);
          if (!supplier) {
            throw Object.assign(new Error("Supplier not found in active branch"), { status: 404 });
          }
        }
      }

      for (const line of computed.lines) {
        if (line.product_id !== null) {
          if (!Number.isSafeInteger(line.product_id) || line.product_id <= 0) {
            throw Object.assign(new Error("Invalid line product_id"), { status: 400 });
          }
          const product = db
            .prepare("SELECT id FROM products WHERE id = ? AND branch_id = ?")
            .get(line.product_id, req.branchId);
          if (!product) {
            throw Object.assign(
              new Error(`Product #${line.product_id} not found in active branch`),
              { status: 404 }
            );
          }
        }
      }

      if (warehouseId) {
        const wh = db
          .prepare("SELECT id FROM warehouses WHERE id = ? AND branch_id = ?")
          .get(warehouseId, req.branchId);
        if (!wh) {
          throw Object.assign(new Error("Warehouse not found in active branch"), { status: 404 });
        }
      }

      const docNumber = generateDocNumber(req.branchId, docType);
      const insert = db
        .prepare(`
          INSERT INTO commercial_documents (
            doc_number, branch_id, doc_type, status, party_type, party_id, party_name,
            doc_date, due_date, warehouse_id, subtotal_cents, discount_cents, tax_cents,
            total_cents, currency_code, notes, created_by, created_by_name
          ) VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'EGP', ?, ?, ?)
        `)
        .run(
          docNumber,
          req.branchId,
          docType,
          partyType,
          partyId,
          partyName,
          docDate,
          dueDate,
          warehouseId,
          computed.subtotal_cents,
          totalDiscount,
          computed.tax_cents,
          finalTotal,
          notes,
          req.user?.id || null,
          req.user?.username || req.user?.name || null
        );

      const lineStmt = db.prepare(`
        INSERT INTO commercial_document_lines (
          document_id, product_id, description, unit_name, quantity,
          unit_price_cents, discount_cents, tax_cents, line_total_cents, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const line of computed.lines) {
        lineStmt.run(
          insert.lastInsertRowid,
          line.product_id,
          line.description,
          line.unit_name,
          line.quantity,
          line.unit_price_cents,
          line.discount_cents,
          line.tax_cents,
          line.line_total_cents,
          line.sort_order
        );
      }

      return getDocumentWithLines(insert.lastInsertRowid, req.branchId);
    });

    const created = createTx.immediate();
    logActivity(req.user, "CREATE_COMMERCIAL_DOC", `Created ${created.doc_type} ${created.doc_number}`, req.ip, req.branchId);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("CREATE COMMERCIAL DOC ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to create commercial document" });
  }
});

router.post("/:id/post", (req, res) => {
  try {
    const id = Number(req.params.id);
    const postTx = db.transaction(() => {
      const doc = getDocumentWithLines(id, req.branchId);
      if (!doc) {
        throw Object.assign(new Error("Document not found in active branch"), { status: 404 });
      }
      if (doc.status !== "draft") {
        throw Object.assign(new Error(`Only draft documents can be posted (current: ${doc.status})`), { status: 409 });
      }

      if (doc.warehouse_id) {
        const directionMap = {
          sale_invoice: -1,
          sale_return: 1,
          purchase_invoice: 1,
          purchase_return: -1
        };
        const dir = directionMap[doc.doc_type] || 0;
        if (dir !== 0) {
          for (const line of doc.lines) {
            if (!line.product_id) continue;
            if (dir < 0) {
              const current = db
                .prepare("SELECT quantity FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ? AND branch_id = ?")
                .get(doc.warehouse_id, line.product_id, req.branchId);
              if (Number(current?.quantity || 0) < line.quantity) {
                throw Object.assign(new Error(`Insufficient warehouse stock for product ${line.product_id}`), { status: 409 });
              }
              db.prepare(`
                UPDATE warehouse_stock
                SET quantity = quantity - ?, updated_at = CURRENT_TIMESTAMP
                WHERE warehouse_id = ? AND product_id = ? AND branch_id = ?
              `).run(line.quantity, doc.warehouse_id, line.product_id, req.branchId);
            } else {
              db.prepare(`
                INSERT INTO warehouse_stock (warehouse_id, product_id, branch_id, quantity, updated_at)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(warehouse_id, product_id)
                DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = CURRENT_TIMESTAMP
              `).run(doc.warehouse_id, line.product_id, req.branchId, line.quantity);
            }
          }
        }
      }

      db.prepare(`
        UPDATE commercial_documents
        SET status = 'posted', posted_by = ?, posted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND branch_id = ?
      `).run(req.user?.id || null, id, req.branchId);

      return getDocumentWithLines(id, req.branchId);
    });

    const posted = postTx.immediate();
    logActivity(req.user, "POST_COMMERCIAL_DOC", `Posted ${posted.doc_type} ${posted.doc_number}`, req.ip, req.branchId);
    return res.json({ success: true, data: posted });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("POST COMMERCIAL DOC ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to post commercial document" });
  }
});

router.post("/:id/convert", (req, res) => {
  try {
    const id = Number(req.params.id);
    const convertTx = db.transaction(() => {
      const source = getDocumentWithLines(id, req.branchId);
      if (!source) {
        throw Object.assign(new Error("Document not found in active branch"), { status: 404 });
      }
      const targetType = CONVERSION_MAP[source.doc_type];
      if (!targetType) {
        throw Object.assign(new Error(`Document type ${source.doc_type} cannot be converted`), { status: 400 });
      }
      if (!["draft", "posted"].includes(source.status)) {
        throw Object.assign(new Error(`Document cannot be converted from status ${source.status}`), { status: 409 });
      }

      const newDocNumber = generateDocNumber(req.branchId, targetType);
      const insert = db
        .prepare(`
          INSERT INTO commercial_documents (
            doc_number, branch_id, doc_type, status, party_type, party_id, party_name,
            doc_date, due_date, warehouse_id, source_document_id, subtotal_cents,
            discount_cents, tax_cents, total_cents, currency_code, notes,
            created_by, created_by_name
          ) VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          newDocNumber,
          req.branchId,
          targetType,
          source.party_type,
          source.party_id,
          source.party_name,
          String(req.body?.doc_date || new Date().toISOString().slice(0, 10)).trim(),
          source.due_date,
          source.warehouse_id,
          source.id,
          source.subtotal_cents,
          source.discount_cents,
          source.tax_cents,
          source.total_cents,
          source.currency_code,
          source.notes,
          req.user?.id || null,
          req.user?.username || req.user?.name || null
        );

      const lineStmt = db.prepare(`
        INSERT INTO commercial_document_lines (
          document_id, product_id, description, unit_name, quantity,
          unit_price_cents, discount_cents, tax_cents, line_total_cents, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const line of source.lines) {
        lineStmt.run(
          insert.lastInsertRowid,
          line.product_id,
          line.description,
          line.unit_name,
          line.quantity,
          line.unit_price_cents,
          line.discount_cents,
          line.tax_cents,
          line.line_total_cents,
          line.sort_order
        );
      }

      db.prepare(`
        UPDATE commercial_documents
        SET status = 'converted', updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND branch_id = ?
      `).run(source.id, req.branchId);

      return getDocumentWithLines(insert.lastInsertRowid, req.branchId);
    });

    const converted = convertTx.immediate();
    logActivity(req.user, "CONVERT_COMMERCIAL_DOC", `Converted doc ${id} to ${converted.doc_number}`, req.ip, req.branchId);
    return res.status(201).json({ success: true, data: converted });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("CONVERT COMMERCIAL DOC ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to convert commercial document" });
  }
});

router.post("/:id/cancel", (req, res) => {
  try {
    const id = Number(req.params.id);
    const doc = db
      .prepare("SELECT * FROM commercial_documents WHERE id = ? AND branch_id = ?")
      .get(id, req.branchId);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Document not found in active branch" });
    }
    if (doc.status !== "draft") {
      return res.status(409).json({ success: false, message: "Only draft documents can be cancelled" });
    }
    db.prepare(`
      UPDATE commercial_documents
      SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND branch_id = ?
    `).run(id, req.branchId);
    logActivity(req.user, "CANCEL_COMMERCIAL_DOC", `Cancelled ${doc.doc_number}`, req.ip, req.branchId);
    return res.json({ success: true, data: getDocumentWithLines(id, req.branchId) });
  } catch (err) {
    console.error("CANCEL COMMERCIAL DOC ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to cancel commercial document" });
  }
});

module.exports = router;
