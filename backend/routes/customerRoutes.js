const router =
  require("express").Router();

const db =
  require("../db");

const { emitToBranch } = require("../utils/branchSocket");

const auth =
  require("../middleware/auth");

const admin =
  require("../middleware/admin");

const fullAdmin = require("../middleware/fullAdmin");

const { getPagination } = require("../utils/pagination");
const { canViewFinancialDetails, canAccessResource } = require("../utils/rolePolicy");
const { requireResource, requirePage } = require("../middleware/authorizeResource");
const branchContext = require("../middleware/branchContext");

/* ==========================================
   HELPERS
========================================== */

function clean(v) {
  return String(v || "").trim();
}

function num(v) {
  return Number(v) || 0;
}

function validPhone(v) {
  return (
    !v ||
    /^[0-9+\-\s()]{6,20}$/.test(v)
  );
}

function emit(req) {
  const io = req.app.get("io");
  emitToBranch(io, req.branchId, "customersUpdated");
  emitToBranch(io, req.branchId, "dashboardUpdated");
}

function addLog(
  userId,
  action,
  details = "",
  branchId = null
) {
  try {
    db.run(
      `
      INSERT INTO logs
      (user_id, action, details, branch_id)
      VALUES (?,?,?,?)
      `,
      [
        userId,
        action,
        details,
        branchId
      ]
    );
  } catch {}
}

function getCustomer(id, branchId) {
  return db.get(
    `
    SELECT
      id,
      name,
      phone,
      address
    FROM customers
    WHERE id=? AND branch_id=?
    LIMIT 1
    `,
    [id, branchId]
  );
}

function normalizedName(value) {
  return clean(value).toLocaleLowerCase();
}

function findCustomerCandidates(name, phone = "", branchId) {
  if (!clean(name)) return [];
  const candidates = db.query(
    `
    SELECT id, name, phone
    FROM customers
    WHERE trim(name) COLLATE NOCASE = trim(?) COLLATE NOCASE
      AND branch_id=?
    ORDER BY id
    `,
    [name, branchId]
  );
  if (clean(phone)) {
    const exactPhone = candidates.filter(
      (customer) => clean(customer.phone) === clean(phone)
    );
    if (exactPhone.length) return exactPhone;
  }
  return candidates;
}

/* ==========================================
   LEGACY HISTORY RECONCILIATION
========================================== */

router.get("/history/unlinked", auth, branchContext, fullAdmin, (req, res) => {
  try {
    const sales = db.query(`
      SELECT id, customer_name, total, created_at
      FROM sales
      WHERE branch_id=?
        AND customer_id IS NULL
        AND trim(COALESCE(customer_name, '')) <> ''
        AND lower(trim(customer_name)) <> 'cash'
      ORDER BY id DESC
      LIMIT 500
    `, [req.branchId]).map((record) => {
      const candidates = findCustomerCandidates(record.customer_name, "", req.branchId);
      return {
        ...record,
        source: "sales",
        reason: candidates.length > 1 ? "ambiguous" : "unmatched",
        candidate_customers: candidates
      };
    });

    const installments = db.query(`
      SELECT id, customer_name, phone, total, remaining, created_at
      FROM installments
      WHERE branch_id=?
        AND customer_id IS NULL
        AND trim(COALESCE(customer_name, '')) <> ''
      ORDER BY id DESC
      LIMIT 500
    `, [req.branchId]).map((record) => {
      const candidates = findCustomerCandidates(record.customer_name, record.phone, req.branchId);
      return {
        ...record,
        source: "installments",
        reason: candidates.length > 1 ? "ambiguous" : "unmatched",
        candidate_customers: candidates
      };
    });

    return res.json({
      success: true,
      data: [...sales, ...installments],
      counts: {
        sales: sales.length,
        installments: installments.length,
        total: sales.length + installments.length
      }
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Failed to load unlinked customer history"
    });
  }
});

router.post("/history/link", auth, branchContext, fullAdmin, (req, res) => {
  try {
    const source = clean(req.body.source);
    const recordId = Number(req.body.record_id);
    const customerId = Number(req.body.customer_id);
    const table = source === "sales"
      ? "sales"
      : source === "installments"
        ? "installments"
        : null;

    if (!table || !Number.isSafeInteger(recordId) || recordId <= 0 ||
        !Number.isSafeInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid source, record_id and customer_id are required"
      });
    }

    const result = db.transaction(() => {
      const customer = getCustomer(customerId, req.branchId);
      if (!customer) {
        const error = new Error("Customer not found");
        error.status = 404;
        throw error;
      }

      const record = db.get(
        `SELECT id, customer_name, customer_id FROM ${table} WHERE id=? AND branch_id=?`,
        [recordId, req.branchId]
      );
      if (!record) {
        const error = new Error("History record not found");
        error.status = 404;
        throw error;
      }
      if (record.customer_id) {
        const error = new Error("History record is already linked");
        error.status = 409;
        throw error;
      }
      if (normalizedName(record.customer_name) !== normalizedName(customer.name)) {
        const error = new Error("Customer name does not match the history record");
        error.status = 400;
        throw error;
      }
      // This endpoint is full-admin-only: the admin's explicit customer selection
      // may override a historical phone mismatch (for example, a changed phone number).

      const updated = db.run(
        `UPDATE ${table} SET customer_id=? WHERE id=? AND branch_id=? AND customer_id IS NULL`,
        [customerId, recordId, req.branchId]
      );
      if (updated.changes !== 1) {
        const error = new Error("History record could not be linked");
        error.status = 409;
        throw error;
      }
      return { source, recordId, customerId };
    }).immediate();

    addLog(req.user.id, "LINK_CUSTOMER_HISTORY", `${source} #${recordId} -> customer #${customerId}`, req.branchId);
    emit(req);
    return res.json({ success: true, data: result });
  } catch (error) {
    if (!error.status) {
      console.error("Link customer history error:", error);
    }
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : "Failed to link customer history"
    });
  }
});

/* ==========================================
   GET CUSTOMERS
========================================== */

router.get(
  "/",
  auth,

  branchContext,
  requireResource("customers"),
  (req, res) => {
    try {
      const q = clean(
        req.query.q
      );

      const { limit, page, offset } = getPagination(req.query);

      let sql = `
        SELECT
          id,
          name,
          phone,
          address
        FROM customers
        WHERE branch_id=?
      `;

      const params = [req.branchId];

      if (q) {
        sql += `
          AND (
            name LIKE ?
            OR phone LIKE ?
            OR address LIKE ?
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
            "Failed to load customers"
        });
    }
  }
);

/* ==========================================
   CUSTOMER PROFILE
========================================== */

router.get(
  "/:id",
  auth,

  branchContext,
  requireResource("customers"),
  (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      if (!id) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Invalid customer id"
          });
      }

      const customer =
        getCustomer(id, req.branchId);

      if (!customer) {
        return res
          .status(404)
          .json({
            success: false,
            message:
              "Customer not found"
          });
      }

      const sales =
        db.query(
          `
          SELECT *
          FROM sales
          WHERE customer_id=? AND branch_id=?
          ORDER BY id DESC
          LIMIT 50
          `,
          [
            id,
            req.branchId
          ]
        );

      const installments = canAccessResource(req.user.role, "installments")
        ? db.query(
            `
            SELECT *
            FROM installments
            WHERE customer_id=? AND branch_id=?
            ORDER BY id DESC
            `,
            [id, req.branchId]
          )
        : [];

      const totals =
        db.get(
          `
          SELECT
            IFNULL(SUM(total),0) spent
          FROM sales
          WHERE customer_id=? AND branch_id=?
          `,
          [
            id,
            req.branchId
          ]
        );

      const visibleSales = canViewFinancialDetails(req.user.role)
        ? sales
        : sales.map(({ profit, ...sale }) => sale);

      return res.json({
        success: true,
        data: {
          customer,
          sales: visibleSales,
          installments,
          totals
        }
      });
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to load customer"
        });
    }
  }
);

/* ==========================================
   ADD CUSTOMER
========================================== */

router.post(
  "/",
  auth,

  branchContext,
  requireResource("customers"),
  requirePage("customers"),
  (req, res) => {
    try {
      const name =
        clean(
          req.body.name
        );

      const phone =
        clean(
          req.body.phone
        );

      const address =
        clean(
          req.body.address
        );

      if (!name) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Customer name required"
          });
      }

      if (
        !validPhone(
          phone
        )
      ) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Invalid phone"
          });
      }

      if (phone) {
        const exists =
          db.get(
            `
            SELECT id
            FROM customers
            WHERE phone=? AND branch_id=?
            LIMIT 1
            `,
            [phone, req.branchId]
          );

        if (exists) {
          return res
            .status(400)
            .json({
              success: false,
              message:
                "Phone already exists"
            });
        }
      }

      const info =
        db.run(
          `
          INSERT INTO customers
          (name, phone, address, branch_id)
          VALUES (?,?,?,?)
          `,
          [
            name,
            phone,
            address,
            req.branchId
          ]
        );

      addLog(
        req.user.id,
        "ADD_CUSTOMER",
        name,
        req.branchId
      );

      emit(req);

      return res.json({
        success: true,
        customerId:
          info.lastInsertRowid,
        message:
          "Customer added successfully"
      });
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to add customer"
        });
    }
  }
);

/* ==========================================
   UPDATE CUSTOMER
========================================== */

router.put(
  "/:id",
  auth,

  branchContext,
  requireResource("customers"),
  requirePage("customers"),
  admin,
  (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      const row =
        getCustomer(id, req.branchId);

      if (!row) {
        return res
          .status(404)
          .json({
            success: false,
            message:
              "Customer not found"
          });
      }

      const name =
        clean(
          req.body.name
        );

      const phone =
        clean(
          req.body.phone
        );

      const address =
        clean(
          req.body.address
        );

      if (!name) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Customer name required"
          });
      }

      if (
        !validPhone(
          phone
        )
      ) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Invalid phone"
          });
      }

      if (phone) {
        const exists =
          db.get(
            `
            SELECT id
            FROM customers
            WHERE phone=?
            AND id<>?
            AND branch_id=?
            LIMIT 1
            `,
            [
              phone,
              id,
              req.branchId
            ]
          );

        if (exists) {
          return res
            .status(400)
            .json({
              success: false,
              message:
                "Phone already exists"
            });
        }
      }

      db.run(
        `
        UPDATE customers
        SET
          name=?,
          phone=?,
          address=?
        WHERE id=? AND branch_id=?
        `,
        [
          name,
          phone,
          address,
          id,
          req.branchId
        ]
      );

      addLog(
        req.user.id,
        "UPDATE_CUSTOMER",
        `ID ${id}`,
        req.branchId
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "Customer updated successfully"
      });
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to update customer"
        });
    }
  }
);

/* ==========================================
   DELETE CUSTOMER
========================================== */

router.delete(
  "/:id",
  auth,
  branchContext,
  requireResource("customers"),
  requirePage("customers"),
  admin,
  (req, res) => {
    try {
      const id = num(req.params.id);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Invalid customer id"
        });
      }

      // Keep the history guard and delete in one write transaction so a
      // concurrent sale/installment cannot be inserted between the two.
      const result = db.transaction(() => {
        const row = getCustomer(id, req.branchId);
        if (!row) {
          return { error: { status: 404, message: "Customer not found" } };
        }

        const history = db.get(
          `
          SELECT
            EXISTS(
              SELECT 1 FROM sales
              WHERE (customer_id=?
                OR (customer_id IS NULL AND trim(customer_name) COLLATE NOCASE = trim(?) COLLATE NOCASE))
                AND branch_id=?
            ) AS has_sales,
            EXISTS(
              SELECT 1 FROM installments
              WHERE (customer_id=?
                OR (customer_id IS NULL AND trim(customer_name) COLLATE NOCASE = trim(?) COLLATE NOCASE))
                AND branch_id=?
            ) AS has_installments
          `,
          [id, row.name, req.branchId, id, row.name, req.branchId]
        );

        if (history?.has_sales || history?.has_installments) {
          return {
            error: {
              status: 400,
              message: "Cannot delete customer with sales or installment history"
            }
          };
        }

        const deletion = db.run(
          "DELETE FROM customers WHERE id=? AND branch_id=?",
          [id, req.branchId]
        );
        if (deletion.changes !== 1) {
          return {
            error: {
              status: 409,
              message: "Customer changed before deletion; refresh and try again"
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

      addLog(req.user.id, "DELETE_CUSTOMER", `ID ${id}`, req.branchId);
      emit(req);

      return res.json({
        success: true,
        message: "Customer deleted successfully"
      });
    } catch (error) {
      console.error("Delete customer error:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to delete customer"
      });
    }
  }
);

module.exports =
  router;
