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

      const total =
        num(
          req.body.total
        );

      const paid =
        num(
          req.body.paid
        );

      const months =
        Math.max(
          1,
          num(
            req.body.months
          )
        );

      if (
        !customerName ||
        !productName ||
        total <= 0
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
        db.run(
          `
          INSERT INTO installments
          (
            customer_name,
            phone,
            product_name,
            total,
            paid,
            remaining,
            months
          )
          VALUES (?,?,?,?,?,?,?)
          `,
          [
            customerName,
            phone,
            productName,
            total,
            paid,
            remaining,
            months
          ]
        );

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

      const defaultPay =
        num(
          item.remaining
        ) /
        Math.max(
          1,
          num(
            item.months
          )
        );

      const hasExplicitAmount =
        req.body.amount !== undefined &&
        req.body.amount !== null &&
        req.body.amount !== "";

      const amount = hasExplicitAmount
        ? Number(req.body.amount)
        : defaultPay;

      if (
        !Number.isFinite(amount) ||
        amount <= 0
      ) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Invalid payment amount"
          });
      }

      if (
        amount > Number(item.remaining)
      ) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Payment amount cannot exceed the remaining balance"
          });
      }

      const newPaid =
        num(item.paid) +
        amount;

      const newRemaining =
        num(item.total) -
        newPaid;

      db.run(
        `
        UPDATE installments
        SET
          paid=?,
          remaining=?
        WHERE id=?
        `,
        [
          newPaid,
          newRemaining,
          id
        ]
      );

      logActivity( // Use centralized logger
        req.user,
        "PAY_INSTALLMENT",
        `ID ${id} Amount ${amount}`,
        req.ip
      );

      emit(req);

      return res.json({
        success: true,
        paid: newPaid,
        remaining:
          newRemaining,
        message:
          "Payment added successfully"
      });
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to add payment"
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
