const router =
  require("express").Router();

const db =
  require("../db");

const { emitToBranch } = require("../utils/branchSocket");

const auth =
  require("../middleware/auth");

const admin =
  require("../middleware/admin");

const { getPagination } = require("../utils/pagination");
const { canViewFinancialDetails } = require("../utils/rolePolicy");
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
  const io = req.app.get("io");
  emitToBranch(io, req.branchId, "suppliersUpdated");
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

function getSupplier(id, branchId) {
  return db.get(
    `
    SELECT
      id,
      name,
      phone,
      company,
      address
    FROM suppliers
    WHERE id=? AND branch_id=?
    LIMIT 1
    `,
    [id, branchId]
  );
}

/* ==========================================
   GET SUPPLIERS
========================================== */

router.get(
  "/",
  auth,

  branchContext,
  requireResource("suppliers"),
  (req, res) => {
    try {
      const q = clean(
        req.query.q
      );

      const { limit, page, offset } = getPagination(req.query);

      let where = "WHERE branch_id=?";
      const params = [req.branchId];

      if (q) {
        where = `
          WHERE branch_id=? AND (
            name LIKE ?
            OR company LIKE ?
            OR phone LIKE ?
            OR address LIKE ?
          )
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

  branchContext,
  requireResource("suppliers"),
  (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      const supplier =
        getSupplier(id, req.branchId);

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
          WHERE (supplier_id=? OR supplier_name=?) AND branch_id=?
          ORDER BY id DESC
          LIMIT 100
          `,
          [
            id,
            supplier.name,
            req.branchId
          ]
        );

      const stats =
        db.get(
          `
          SELECT
            IFNULL(SUM(total),0) total,
            IFNULL(SUM(quantity),0) qty
          FROM purchases
          WHERE (supplier_id=? OR supplier_name=?) AND branch_id=?
          `,
          [
            id,
            supplier.name,
            req.branchId
          ]
        );

      const canViewCosts = canViewFinancialDetails(req.user.role);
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

  branchContext,
  admin,
  requirePage("suppliers"),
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
            WHERE phone=? AND branch_id=?
            LIMIT 1
            `,
            [phone, req.branchId]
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
          (name, phone, company, address, branch_id)
          VALUES (?,?,?,?,?)
          `,
          [
            name,
            phone,
            company,
            address,
            req.branchId
          ]
        );

      addLog(
        req.user.id,
        "ADD_SUPPLIER",
        name,
        req.branchId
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

  branchContext,
  admin,
  requirePage("suppliers"),
  (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      const row =
        getSupplier(id, req.branchId);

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
              AND branch_id=?
              LIMIT 1
              `,
              [
                phone,
                id,
                req.branchId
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
        WHERE id=? AND branch_id=?
        `,
        [
          name,
          phone,
          company,
          address,
          id,
          req.branchId
        ]
      );

      addLog(
        req.user.id,
        "UPDATE_SUPPLIER",
        `ID ${id}`,
        req.branchId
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
  branchContext,
  admin,
  requirePage("suppliers"),
  (req, res) => {
    try {
      const id = num(req.params.id);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Invalid supplier id"
        });
      }

      // Serialize the purchase-history guard with deletion to avoid a
      // concurrent purchase creating a dangling supplier reference.
      const result = db.transaction(() => {
        const row = getSupplier(id, req.branchId);
        if (!row) {
          return { error: { status: 404, message: "Supplier not found" } };
        }

        const used = db.get(
          `
          SELECT id
          FROM purchases
          WHERE (supplier_id=? OR supplier_name=?) AND branch_id=?
          LIMIT 1
          `,
          [id, row.name, req.branchId]
        );

        if (used) {
          return {
            error: {
              status: 400,
              message: "Cannot delete supplier with purchase history"
            }
          };
        }

        const deletion = db.run(
          "DELETE FROM suppliers WHERE id=? AND branch_id=?",
          [id, req.branchId]
        );
        if (deletion.changes !== 1) {
          return {
            error: {
              status: 409,
              message: "Supplier changed before deletion; refresh and try again"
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

      addLog(req.user.id, "DELETE_SUPPLIER", `ID ${id}`, req.branchId);
      emit(req);

      return res.json({
        success: true,
        message: "Supplier deleted successfully"
      });
    } catch (error) {
      console.error("Delete supplier error:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to delete supplier"
      });
    }
  }
);

module.exports =
  router;