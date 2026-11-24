const router =
  require("express").Router();

const db =
  require("../db");

const auth =
  require("../middleware/auth");

const admin =
  require("../middleware/admin");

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
  const io =
    req.app.get("io");

  io?.emit(
    "customersUpdated"
  );

  io?.emit(
    "dashboardUpdated"
  );
}

function addLog(
  userId,
  action,
  details = ""
) {
  try {
    db.run(
      `
      INSERT INTO logs
      (user_id, action, details)
      VALUES (?,?,?)
      `,
      [
        userId,
        action,
        details
      ]
    );
  } catch {}
}

function getCustomer(id) {
  return db.get(
    `
    SELECT
      id,
      name,
      phone,
      address
    FROM customers
    WHERE id=?
    LIMIT 1
    `,
    [id]
  );
}

/* ==========================================
   GET CUSTOMERS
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
        SELECT
          id,
          name,
          phone,
          address
        FROM customers
      `;

      const params = [];

      if (q) {
        sql += `
          WHERE
            name LIKE ?
            OR phone LIKE ?
            OR address LIKE ?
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
        getCustomer(id);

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
          WHERE customer_name=?
          ORDER BY id DESC
          LIMIT 50
          `,
          [
            customer.name
          ]
        );

      const installments =
        db.query(
          `
          SELECT *
          FROM installments
          WHERE customer_name=?
          ORDER BY id DESC
          `,
          [
            customer.name
          ]
        );

      const totals =
        db.get(
          `
          SELECT
            IFNULL(SUM(total),0) spent
          FROM sales
          WHERE customer_name=?
          `,
          [
            customer.name
          ]
        );

      return res.json({
        success: true,
        data: {
          customer,
          sales,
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
            WHERE phone=?
            LIMIT 1
            `,
            [phone]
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
          (name, phone, address)
          VALUES (?,?,?)
          `,
          [
            name,
            phone,
            address
          ]
        );

      addLog(
        req.user.id,
        "ADD_CUSTOMER",
        name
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
  admin,
  (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      const row =
        getCustomer(id);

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
            LIMIT 1
            `,
            [
              phone,
              id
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
        WHERE id=?
        `,
        [
          name,
          phone,
          address,
          id
        ]
      );

      addLog(
        req.user.id,
        "UPDATE_CUSTOMER",
        `ID ${id}`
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
  admin,
  (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      const row =
        getCustomer(id);

      if (!row) {
        return res
          .status(404)
          .json({
            success: false,
            message:
              "Customer not found"
          });
      }

      const history =
        db.get(
          `
          SELECT
            EXISTS(
              SELECT 1
              FROM sales
              WHERE customer_name=?
            ) AS has_sales,
            EXISTS(
              SELECT 1
              FROM installments
              WHERE customer_name=?
            ) AS has_installments
          `,
          [row.name, row.name]
        );

      if (history?.has_sales || history?.has_installments) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Cannot delete customer with sales or installment history"
          });
      }

      db.run(
        `
        DELETE FROM customers
        WHERE id=?
        `,
        [id]
      );

      addLog(
        req.user.id,
        "DELETE_CUSTOMER",
        `ID ${id}`
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "Customer deleted successfully"
      });
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to delete customer"
        });
    }
  }
);

module.exports =
  router;
