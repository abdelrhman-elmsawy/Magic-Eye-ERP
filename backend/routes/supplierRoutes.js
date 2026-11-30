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
  const n = Number(v);
  return isNaN(n) ? 0 : n;
}

function canViewPurchaseCosts(role) {
  return ["admin", "owner", "superadmin", "manager"].includes(
    String(role || "").trim().toLowerCase()
  );
}

function hidePurchaseCosts(row) {
  const {
    unit_price,
    total,
    cost_price,
    price,
    purchase_price,
    subtotal,
    amount,
    profit,
    previous_price,
    previous_cost_price,
    applied_price,
    applied_cost_price,
    created_product,
    ...safePurchase
  } = row;

  return safePurchase;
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
    "suppliersUpdated"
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

function getSupplier(id) {
  return db.get(
    `
    SELECT
      id,
      name,
      phone,
      company,
      address
    FROM suppliers
    WHERE id=?
    LIMIT 1
    `,
    [id]
  );
}

/* ==========================================
   GET SUPPLIERS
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

      let where = "";
      const params = [];

      if (q) {
        where = `
          WHERE
            name LIKE ?
            OR company LIKE ?
            OR phone LIKE ?
            OR address LIKE ?
        `;

        params.push(
          `%${q}%`,
          `%${q}%`,
          `%${q}%`,
          `%${q}%`
        );
      }

      const rows =
        db.query(
          `
          SELECT
            id,
            name,
            phone,
            company,
            address
          FROM suppliers
          ${where}
          ORDER BY id DESC
          LIMIT ?
          OFFSET ?
          `,
          [
            ...params,
            limit,
            offset
          ]
        );

      return res.json({
        success: true,
        data: rows,
        page,
        limit
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to load suppliers"
      });
    }
  }
);

/* ==========================================
   PROFILE
========================================== */

router.get(
  "/:id",
  auth,
  (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      const supplier =
        getSupplier(id);

      if (!supplier) {
        return res.status(404).json({
          success: false,
          message:
            "Supplier not found"
        });
      }

      const purchases =
        db.query(
          `
          SELECT *
          FROM purchases
          WHERE supplier_id=?
             OR supplier_name=?
          ORDER BY id DESC
          LIMIT 100
          `,
          [
            id,
            supplier.name
          ]
        );

      const stats =
        db.get(
          `
          SELECT
            IFNULL(SUM(total),0) total,
            IFNULL(SUM(quantity),0) qty
          FROM purchases
          WHERE supplier_id=?
             OR supplier_name=?
          `,
          [
            id,
            supplier.name
          ]
        );

      const canViewCosts = canViewPurchaseCosts(req.user.role);
      const visiblePurchases = canViewCosts
        ? purchases
        : purchases.map(hidePurchaseCosts);
      const visibleStats = canViewCosts
        ? stats
        : { qty: Number(stats?.qty || 0) };

      return res.json({
        success: true,
        data: {
          supplier,
          purchases: visiblePurchases,
          stats: visibleStats
        }
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to load supplier"
      });
    }
  }
);

/* ==========================================
   ADD
========================================== */

router.post(
  "/",
  auth,
  admin,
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

      const company =
        clean(
          req.body.company
        );

      const address =
        clean(
          req.body.address
        );

      if (!name) {
        return res.status(400).json({
          success: false,
          message:
            "Supplier name required"
        });
      }

      if (
        !validPhone(
          phone
        )
      ) {
        return res.status(400).json({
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
            FROM suppliers
            WHERE phone=?
            LIMIT 1
            `,
            [phone]
          );

        if (exists) {
          return res.status(400).json({
            success: false,
            message:
              "Phone already exists"
          });
        }
      }

      const info =
        db.run(
          `
          INSERT INTO suppliers
          (name, phone, company, address)
          VALUES (?,?,?,?)
          `,
          [
            name,
            phone,
            company,
            address
          ]
        );

      addLog(
        req.user.id,
        "ADD_SUPPLIER",
        name
      );

      emit(req);

      return res.json({
        success: true,
        supplierId:
          info.lastInsertRowid,
        message:
          "Supplier added successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to add supplier"
        });
    }
  }
);

/* ==========================================
   UPDATE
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
        getSupplier(id);

      if (!row) {
        return res.status(404).json({
          success: false,
          message:
            "Supplier not found"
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

      const company =
        clean(
          req.body.company
        );

      const address =
        clean(
          req.body.address
        );

      if (!name) {
        return res.status(400).json({
          success: false,
          message:
            "Supplier name required"
        });
      }

      if (
        !validPhone(
          phone
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid phone"
        });
      }

      const exists =
        phone
          ? db.get(
              `
              SELECT id
              FROM suppliers
              WHERE phone=?
              AND id<>?
              LIMIT 1
              `,
              [
                phone,
                id
              ]
            )
          : null;

      if (exists) {
        return res.status(400).json({
          success: false,
          message:
            "Phone already exists"
        });
      }

      db.run(
        `
        UPDATE suppliers
        SET
          name=?,
          phone=?,
          company=?,
          address=?
        WHERE id=?
        `,
        [
          name,
          phone,
          company,
          address,
          id
        ]
      );

      addLog(
        req.user.id,
        "UPDATE_SUPPLIER",
        `ID ${id}`
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "Supplier updated successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to update supplier"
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

      const row =
        getSupplier(id);

      if (!row) {
        return res.status(404).json({
          success: false,
          message:
            "Supplier not found"
        });
      }

      const used =
        db.get(
          `
          SELECT id
          FROM purchases
          WHERE supplier_id=?
             OR supplier_name=?
          LIMIT 1
          `,
          [
            id,
            row.name
          ]
        );

      if (used) {
        return res.status(400).json({
          success: false,
          message:
            "Cannot delete supplier with purchase history"
        });
      }

      db.run(
        `
        DELETE FROM suppliers
        WHERE id=?
        `,
        [id]
      );

      addLog(
        req.user.id,
        "DELETE_SUPPLIER",
        `ID ${id}`
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "Supplier deleted successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to delete supplier"
      });
    }
  }
);

module.exports =
  router;