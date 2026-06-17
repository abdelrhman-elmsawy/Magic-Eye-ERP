const router =
  require("express").Router();

const db =
  require("../db");

const auth =
  require("../middleware/auth");

const admin =
  require("../middleware/admin");

const logActivity =
  require("../utils/logger");

/* =======================================
   HELPERS
======================================= */

function clean(v) {
  return String(v || "").trim();
}

function num(v) {
  const n = Number(v);
  return isNaN(n) ? 0 : n;
}

function money(v) {
  return Math.max(
    0,
    num(v)
  );
}

function emit(req) {
  const io =
    req.app.get("io");

  io?.emit(
    "purchasesUpdated"
  );
  io?.emit(
    "productsUpdated"
  );
  io?.emit(
    "dashboardUpdated"
  );
}

function getPurchase(id) {
  return db.get(
    `
    SELECT *
    FROM purchases
    WHERE id=?
    LIMIT 1
    `,
    [id]
  );
}

/* =======================================
   GET PURCHASES
======================================= */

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
            product_name LIKE ?
            OR supplier_name LIKE ?
        `;

        params.push(
          `%${q}%`,
          `%${q}%`
        );
      }

      const rows =
        db.query(
          `
          SELECT *
          FROM purchases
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
          "Failed to load purchases"
      });
    }
  }
);

/* =======================================
   ADD PURCHASE
======================================= */

router.post(
  "/",
  auth,
  admin,
  (req, res) => {
    try {
      const supplierId =
        num(
          req.body
            .supplier_id
        ) || null;

      const productName =
        clean(
          req.body
            .product_name
        );

      const quantity =
        num(
          req.body
            .quantity
        );

      const costPrice =
        money(
          req.body
            .cost_price
        );

      const sellPrice =
        money(
          req.body.price
        );

      if (
        !productName ||
        quantity <= 0 ||
        costPrice <= 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid purchase data"
        });
      }

      const total =
        quantity *
        costPrice;

      const supplier =
        supplierId
          ? db.get(
              `
              SELECT *
              FROM suppliers
              WHERE id=?
              LIMIT 1
              `,
              [
                supplierId
              ]
            )
          : null;

      const supplierName =
        supplier?.name ||
        "";

      const trx =
        db.transaction(() => {
          const purchase =
            db.run(
              `
              INSERT INTO purchases
              (
                supplier_id,
                product_name,
                supplier_name,
                quantity,
                unit_price,
                total
              )
              VALUES (?,?,?,?,?,?)
              `,
              [
                supplierId,
                productName,
                supplierName,
                quantity,
                costPrice,
                total
              ]
            );

          const product =
            db.get(
              `
              SELECT *
              FROM products
              WHERE LOWER(name)=LOWER(?)
              LIMIT 1
              `,
              [
                productName
              ]
            );

          if (product) {
            db.run(
              `
              UPDATE products
              SET
                quantity = quantity + ?,
                cost_price = ?,
                price = ?
              WHERE id=?
              `,
              [
                quantity,
                costPrice,
                sellPrice >
                0
                  ? sellPrice
                  : product.price,
                product.id
              ]
            );
          } else {
            db.run(
              `
              INSERT INTO products
              (
                name,
                price,
                cost_price,
                quantity,
                min_quantity
              )
              VALUES (?,?,?,?,0)
              `,
              [
                productName,
                sellPrice >
                0
                  ? sellPrice
                  : costPrice,
                costPrice,
                quantity
              ]
            );
          }

          return purchase;
        });

      const info = trx();

      logActivity(
        req.user,
        "ADD_PURCHASE",
        `${productName} x${quantity}`,
        req.ip
      );

      emit(req);

      return res.json({
        success: true,
        purchaseId:
          info.lastInsertRowid,
        total,
        message:
          "Purchase added successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to add purchase"
      });
    }
  }
);

/* =======================================
   DELETE PURCHASE
======================================= */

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
        getPurchase(id);

      if (!item) {
        return res.status(404).json({
          success: false,
          message:
            "Purchase not found"
        });
      }

      const trx =
        db.transaction(() => {
          const product =
            db.get(
              `
              SELECT *
              FROM products
              WHERE LOWER(name)=LOWER(?)
              LIMIT 1
              `,
              [
                item.product_name
              ]
            );

          if (product) {
            const newQty =
              Math.max(
                0,
                num(
                  product.quantity
                ) -
                  num(
                    item.quantity
                  )
              );

            db.run(
              `
              UPDATE products
              SET quantity=?
              WHERE id=?
              `,
              [
                newQty,
                product.id
              ]
            );
          }

          db.run(
            `
            DELETE FROM purchases
            WHERE id=?
            `,
            [id]
          );
        });

      trx();

      logActivity(
        req.user,
        "DELETE_PURCHASE",
        `Purchase ${id}`,
        req.ip
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "Purchase deleted successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to delete purchase"
      });
    }
  }
);

module.exports =
  router;