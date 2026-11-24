const router =
  require("express").Router();

const db =
  require("../db");

const auth =
  require("../middleware/auth");

const admin =
  require("../middleware/admin");

const logActivity =
  require("../utils/logger"); // Import centralized logger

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
  const io =
    req.app.get("io");

  io?.emit(
    "installmentsUpdated"
  );

  io?.emit(
    "dashboardUpdated"
  );
}


function getItem(id) {
  return db.get(
    `
    SELECT *
    FROM installments
    WHERE id=?
    LIMIT 1
    `,
    [id]
  );
}

function resolveCustomerId(rawId, customerName, phone) {
  const suppliedId = rawId !== undefined && rawId !== null && rawId !== "";
  if (suppliedId) {
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      const error = new Error("Invalid customer id"); error.status = 400; throw error;
    }
    const customer = db.get("SELECT id, name, phone FROM customers WHERE id=? LIMIT 1", [id]);
    if (!customer) { const error = new Error("Customer not found"); error.status = 404; throw error; }
    if (clean(customer.name).toLowerCase() !== clean(customerName).toLowerCase()) {
      const error = new Error("Customer id does not match customer name"); error.status = 400; throw error;
    }
    if (clean(phone) && clean(customer.phone) && clean(phone) !== clean(customer.phone)) {
      const error = new Error("Customer phone does not match the selected customer"); error.status = 400; throw error;
    }
    return customer.id;
  }

  const candidates = db.query(
    "SELECT id, name, phone FROM customers WHERE trim(name) COLLATE NOCASE = trim(?) COLLATE NOCASE",
    [customerName]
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
  (req, res) => {
    try {
      const q = clean(
        req.query.q
      );

      let limit =
        num(
          req.query.limit
        ) || 100;

      let page =
        num(
          req.query.page
        ) || 1;

      if (limit > 500)
        limit = 500;

      if (page < 1)
        page = 1;

      const offset =
        (page - 1) *
        limit;

      let sql = `
        SELECT *
        FROM installments
      `;

      const params = [];

      if (q) {
        sql += `
          WHERE
            customer_name LIKE ?
            OR phone LIKE ?
            OR product_name LIKE ?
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
  (req, res) => {
    try {
      const rows =
        db.query(`
          SELECT *
          FROM installments
          WHERE remaining > 0
          ORDER BY id DESC
        `);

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
  admin,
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
      const customerId = resolveCustomerId(
        req.body.customer_id,
        customerName,
        phone
      );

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

      const remaining =
        total - paid;

      const info =
        db.transaction(() => db.run(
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
            months
          )
          VALUES (?,?,?,?,?,?,?,?)
          `,
          [
            customerId,
            customerName,
            phone,
            productName,
            total,
            paid,
            remaining,
            months
          ]
        )).immediate();

      logActivity( // Use centralized logger
        req.user,
        "ADD_INSTALLMENT",
        `${customerName} - ${productName}`,
        req.ip
      );

      emit(req);

      return res.json({
        success: true,
        installmentId:
          info.lastInsertRowid,
        message:
          "Installment created successfully"
      });
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to create installment"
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
  (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "Invalid installment id" });
      }

      const hasExplicitAmount =
        req.body.amount !== undefined &&
        req.body.amount !== null &&
        req.body.amount !== "";

      const result = db.transaction(() => {
        const item = getItem(id);
        if (!item) {
          const error = new Error("Installment not found");
          error.status = 404;
          throw error;
        }

        const defaultPay =
          num(item.remaining) /
          Math.max(1, num(item.months));

        const amount = hasExplicitAmount
          ? Number(req.body.amount)
          : defaultPay;

        if (!Number.isFinite(amount) || amount <= 0) {
          const error = new Error("Invalid payment amount");
          error.status = 400;
          throw error;
        }

        if (amount > Number(item.remaining)) {
          const error = new Error("Payment amount cannot exceed the remaining balance");
          error.status = 400;
          throw error;
        }

        const updated = db.run(
          `
          UPDATE installments
          SET paid=paid+?, remaining=remaining-?
          WHERE id=? AND remaining>=?
          `,
          [amount, amount, id, amount]
        );

        if (updated.changes !== 1) {
          const error = new Error("Installment balance changed. Refresh and try again.");
          error.status = 409;
          throw error;
        }

        const fresh = getItem(id);
        return {
          paid: num(fresh.paid),
          remaining: num(fresh.remaining)
        };
      }).immediate();

      logActivity(
        req.user,
        "PAY_INSTALLMENT",
        `ID ${id} Amount ${Number(req.body.amount || 0)}`,
        req.ip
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
  admin,
  (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      const item =
        getItem(id);

      if (!item) {
        return res
          .status(404)
          .json({
            success: false,
            message:
              "Installment not found"
          });
      }

      db.run(
        `
        DELETE FROM installments
        WHERE id=?
        `,
        [id]
      );

      logActivity( // Use centralized logger
        req.user,
        "DELETE_INSTALLMENT",
        `ID ${id}`,
        req.ip
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "Installment deleted successfully"
      });
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to delete installment"
        });
    }
  }
);

module.exports =
  router;
