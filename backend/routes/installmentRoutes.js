const router =
  require("express").Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);

const db =
  require("../db");

const { emitToBranch } = require("../utils/branchSocket");

const auth =
  require("../middleware/auth");

const admin =
  require("../middleware/admin");

const logActivity =
  require("../utils/logger");

const { applyInstallmentPayment } =
  require("../utils/installmentPayment");
const { toCents, fromCents } =
  require("../utils/money");
const { getPagination } = require("../utils/pagination");
const { requireResource, requirePage } = require("../middleware/authorizeResource");
const branchContext = require("../middleware/branchContext");

/* ==========================================
   HELPERS
========================================== */

function clean(v) {
  return String(v || "").trim();
}

function num(v) {
  const n = Number(v);
  return isNaN(n) ? 0 : n;
}

function emit(req) {
  const io = req.app.get("io");
  emitToBranch(io, req.branchId, "installmentsUpdated");
  emitToBranch(io, req.branchId, "dashboardUpdated");
}


function getItem(id, branchId) {
  return db.get(
    `
    SELECT *
    FROM installments
    WHERE id=? AND branch_id=?
    LIMIT 1
    `,
    [id, branchId]
  );
}

function resolveCustomerId(rawId, customerName, phone, branchId) {
  const suppliedId = rawId !== undefined && rawId !== null && rawId !== "";
  if (suppliedId) {
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      const error = new Error("Invalid customer id"); error.status = 400; throw error;
    }
    const customer = db.get("SELECT id, name, phone FROM customers WHERE id=? AND branch_id=? LIMIT 1", [id, branchId]);
    if (!customer) { const error = new Error("Customer not found"); error.status = 404; throw error; }
    if (clean(customer.name).toLowerCase() !== clean(customerName).toLowerCase()) {
      const error = new Error("Customer id does not match customer name"); error.status = 400; throw error;
    }
    if (clean(phone) && clean(customer.phone) && clean(phone) !== clean(customer.phone)) {
      const error = new Error("Customer phone does not match the selected customer"); error.status = 400; throw error;
    }
    return customer.id;
  }

  if (clean(customerName).toLowerCase() === "cash") return null;

  const candidates = db.query(
    "SELECT id, name, phone FROM customers WHERE trim(name) COLLATE NOCASE = trim(?) COLLATE NOCASE AND branch_id=?",
    [customerName, branchId]
  );
  if (clean(phone)) {
    const phoneMatches = candidates.filter((customer) => clean(customer.phone) === clean(phone));
    if (phoneMatches.length === 1) return phoneMatches[0].id;
    if (phoneMatches.length > 1 || candidates.length > 1) {
      const error = new Error("Multiple customers have this name. Select the correct customer from the customer list.");
      error.status = 409; throw error;
    }
    if (candidates.length === 1) {
      const error = new Error("The phone number does not match the existing customer. Select the correct customer or update the customer record.");
      error.status = 409; throw error;
    }
  }
  if (candidates.length > 1) {
    const error = new Error("Multiple customers have this name. Select the correct customer from the customer list.");
    error.status = 409; throw error;
  }
  return candidates.length === 1 ? candidates[0].id : null;
}

/* ==========================================
   GET ALL
========================================== */

router.get(
  "/",
  auth,

  branchContext,
  requireResource("installments"),
  (req, res) => {
    try {
      const q = clean(
        req.query.q
      );

      const { limit, page, offset } = getPagination(req.query);

      let sql = `
        SELECT *
        FROM installments
        WHERE branch_id=?
      `;

      const params = [req.branchId];

      if (q) {
        sql += `
          AND (
            customer_name LIKE ?
            OR phone LIKE ?
            OR product_name LIKE ?
          )
        `;

        params.push(
          `%${q}%`,
          `%${q}%`,
          `%${q}%`
        );
      }

      sql += `
        ORDER BY id DESC
        LIMIT ?
        OFFSET ?
      `;

      params.push(
        limit,
        offset
      );

      const rows =
        db.query(
          sql,
          params
        );

      return res.json({
        success: true,
        data: rows,
        page,
        limit
      });
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to load installments"
        });
    }
  }
);

/* ==========================================
   ACTIVE
========================================== */

router.get(
  "/active",
  auth,

  branchContext,
  requireResource("installments"),
  (req, res) => {
    try {
      const rows =
        db.query(`
          SELECT *
          FROM installments
          WHERE branch_id=? AND remaining > 0
          ORDER BY id DESC
        `, [req.branchId]);

      return res.json({
        success: true,
        data: rows
      });
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to load active installments"
        });
    }
  }
);

/* ==========================================
   ADD CONTRACT
========================================== */

router.post(
  "/",
  auth,

  branchContext,
  admin,
  requirePage("installments"),
  (req, res) => {
    try {
      const customerName =
        clean(
          req.body
            .customer_name
        );

      const phone =
        clean(
          req.body.phone
        );

      const productName =
        clean(
          req.body
            .product_name
        );

      const total = Number(req.body.total);
      const paid = req.body.paid === undefined || req.body.paid === "" ? 0 : Number(req.body.paid);
      const months = Number(req.body.months);
      if (
        !customerName ||
        !productName ||
        !Number.isFinite(total) ||
        total <= 0 ||
        total > 1000000000 ||
        !Number.isFinite(paid) ||
        paid < 0 ||
        !Number.isInteger(months) ||
        months < 1 ||
        months > 600
      ) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Invalid installment data"
          });
      }

      if (paid > total) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Paid cannot exceed total"
          });
      }

      const totalCents = toCents(total);
      const paidCents = toCents(paid);
      if (totalCents <= 0 || paidCents < 0) {
        return res.status(400).json({ success: false, message: "Invalid installment amounts" });
      }
      if (paidCents > totalCents) {
        return res.status(400).json({ success: false, message: "Paid cannot exceed total" });
      }
      const remainingCents = totalCents - paidCents;

      const info = db.transaction(() => {
        // Resolve the customer under the same IMMEDIATE write lock as the
        // contract insert. This prevents a concurrent customer deletion from
        // leaving a dangling customer_id on a newly created installment.
        const customerId = resolveCustomerId(
          req.body.customer_id,
          customerName,
          phone,
          req.branchId
        );

        const created = db.run(
          `
          INSERT INTO installments
          (
            customer_id,
            customer_name,
            phone,
            product_name,
            total,
            paid,
            remaining,
            months,
            branch_id
          )
          VALUES (?,?,?,?,?,?,?,?,?)
          `,
          [
            customerId,
            customerName,
            phone,
            productName,
            fromCents(totalCents),
            fromCents(paidCents),
            fromCents(remainingCents),
            months,
            req.branchId
          ]
        );

        if (paidCents > 0) {
          db.run(
            `
            INSERT INTO installment_payments
            (
              installment_id, branch_id, amount, paid_before, paid_after,
              remaining_after, entry_type, created_by, created_by_username
            )
            VALUES (?, ?, ?, 0, ?, ?, 'opening', ?, ?)
            `,
            [
              created.lastInsertRowid,
              req.branchId,
              fromCents(paidCents),
              fromCents(paidCents),
              fromCents(remainingCents),
              req.user.id,
              String(req.user.username || "").trim().slice(0, 100) || null
            ]
          );
        }

        return created;
      }).immediate();

      logActivity( // Use centralized logger
        req.user,
        "ADD_INSTALLMENT",
        `${customerName} - ${productName}`,
        req.ip,
        req.branchId
      );

      emit(req);

      return res.json({
        success: true,
        installmentId:
          info.lastInsertRowid,
        message:
          "Installment created successfully"
      });
    } catch (error) {
      if (!error.status) console.error("Create installment error:", error);
      return res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Failed to create installment"
      });
    }
  }
);


/* ==========================================
   PAYMENT HISTORY
========================================== */

router.get(
  "/:id/payments",
  auth,
  branchContext,
  requireResource("installments"),
  (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid installment id"
        });
      }

      const item = getItem(id, req.branchId);
      if (!item) {
        return res.status(404).json({
          success: false,
          message: "Installment not found"
        });
      }

      const { limit, page, offset } = getPagination(req.query, {
        defaultLimit: 25,
        maxLimit: 100
      });
      const data = db.query(
        `
        SELECT
          id, installment_id, amount, paid_before, paid_after,
          remaining_after, entry_type, created_by_username, created_at
        FROM installment_payments
        WHERE installment_id=? AND branch_id=?
        ORDER BY id DESC
        LIMIT ? OFFSET ?
        `,
        [id, req.branchId, limit, offset]
      );

      const total = db.get(
        `
        SELECT COUNT(*) AS total
        FROM installment_payments
        WHERE installment_id=? AND branch_id=?
        `,
        [id, req.branchId]
      )?.total || 0;
      const recorded = db.get(
        `
        SELECT COALESCE(SUM(amount), 0) AS amount
        FROM installment_payments
        WHERE installment_id=? AND branch_id=?
        `,
        [id, req.branchId]
      )?.amount || 0;

      const currentPaidCents = toCents(item.paid || 0);
      const recordedPaidCents = toCents(recorded);
      const unrecordedPaidCents = Math.max(0, currentPaidCents - recordedPaidCents);

      return res.json({
        success: true,
        data,
        pagination: { page, limit, total },
        summary: {
          currentPaid: fromCents(currentPaidCents),
          recordedPaid: fromCents(recordedPaidCents),
          unrecordedPaid: fromCents(unrecordedPaidCents),
          historyMismatch: recordedPaidCents > currentPaidCents
        }
      });
    } catch (error) {
      return res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Failed to load payment history"
      });
    }
  }
);

/* ==========================================
   PAY
========================================== */

router.put(
  "/:id/pay",
  auth,

  branchContext,
  requireResource("installments"),
  requirePage("installments"),
  (req, res) => {
    try {
      const result = applyInstallmentPayment(
        db.raw,
        req.params.id,
        req.body.amount,
        req.branchId,
        req.user
      );

      logActivity(
        req.user,
        "PAY_INSTALLMENT",
        `ID ${req.params.id} Amount ${result.amount}`,
        req.ip,
        req.branchId
      );
      emit(req);
      return res.json({
        success: true,
        paid: result.paid,
        remaining: result.remaining,
        message: "Payment added successfully"
      });
    } catch (error) {
      return res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Failed to add payment"
      });
    }
  }
);

/* ==========================================
   DELETE
========================================== */

router.delete(
  "/:id",
  auth,

  branchContext,
  admin,
  requirePage("installments"),
  (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "Invalid installment id" });
      }

      const result = db.transaction(() => {
        const item = getItem(id, req.branchId);
        if (!item) {
          return { error: { status: 404, message: "Installment not found" } };
        }

        let totalCents;
        let paidCents;
        let remainingCents;
        try {
          totalCents = toCents(item.total);
          paidCents = toCents(item.paid ?? 0);
          remainingCents = toCents(item.remaining);
        } catch {
          return {
            error: {
              status: 409,
              message: "Cannot delete an installment with an invalid financial balance"
            }
          };
        }

        if (totalCents <= 0 || paidCents !== 0 || remainingCents !== totalCents) {
          return {
            error: {
              status: 409,
              message: "Cannot delete an installment with payments or an inconsistent balance. Preserve the financial record and use an adjustment workflow."
            }
          };
        }

        const deletion = db.run(
          `
          DELETE FROM installments
          WHERE id=? AND branch_id=?
            AND CAST(ROUND(paid * 100) AS INTEGER)=0
            AND CAST(ROUND(remaining * 100) AS INTEGER)=CAST(ROUND(total * 100) AS INTEGER)
          `,
          [id, req.branchId]
        );
        if (deletion.changes !== 1) {
          return {
            error: {
              status: 409,
              message: "Installment balance changed. Refresh and try again."
            }
          };
        }
        return { deleted: true };
      }).immediate();

      if (result.error) {
        return res.status(result.error.status).json({
          success: false,
          message: result.error.message
        });
      }

      logActivity(req.user, "DELETE_INSTALLMENT", "ID " + id, req.ip, req.branchId);
      emit(req);
      return res.json({ success: true, message: "Installment deleted successfully" });
    } catch (error) {
      return res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Failed to delete installment"
      });
    }
  }
);
module.exports =
  router;
