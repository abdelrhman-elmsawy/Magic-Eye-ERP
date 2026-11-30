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
const { roundMoney } = require("../utils/money");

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
    ...safePurchase
  } = row;

  return safePurchase;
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

      const visibleRows = canViewPurchaseCosts(req.user.role)
        ? rows
        : rows.map(hidePurchaseCosts);

      return res.json({
        success: true,
        data: visibleRows,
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
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > 999999 ||
        !Number.isFinite(costPrice) ||
        costPrice <= 0 ||
        !Number.isFinite(sellPrice)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid purchase data"
        });
      }

      const total = roundMoney(quantity * costPrice);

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

      if (supplierId && !supplier) {
        return res.status(404).json({
          success: false,
          message: "Supplier not found"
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
                productName
              ]
            );

          const previousPrice = product ? num(product.price) : 0;
          const previousCostPrice = product ? num(product.cost_price) : 0;
          const nextQuantity =
            num(product?.quantity) +
            quantity;

          if (nextQuantity > 999999) {
            return {
              error: "Stock quantity cannot exceed 999999"
            };
          }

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

          const savedProduct = product || db.get(
            `
            SELECT *
            FROM products
            WHERE LOWER(name)=LOWER(?)
            LIMIT 1
            `,
            [productName]
          );

          const purchase = db.run(
            `
            INSERT INTO purchases
            (
              supplier_id,
              product_id,
              product_name,
              supplier_name,
              quantity,
              unit_price,
              total,
              previous_price,
              previous_cost_price
            )
            VALUES (?,?,?,?,?,?,?,?,?)
            `,
            [
              supplierId,
              savedProduct.id,
              savedProduct.name,
              supplierName,
              quantity,
              costPrice,
              total,
              previousPrice,
              previousCostPrice
            ]
          );

          return {
            purchase,
            product: savedProduct
          };
        }).immediate;

      const result = trx();

      if (result.error) {
        return res.status(400).json({
          success: false,
          message: result.error
        });
      }

      logActivity(
        req.user,
        "ADD_PURCHASE",
        `${result.product.name} x${quantity}`,
        req.ip
      );

      emit(req);

      return res.json({
        success: true,
        purchaseId:
          result.purchase.lastInsertRowid,
        total,
        message:
          "Purchase added successfully"
      });
    } catch (err) {
      console.error("Add purchase error:", err);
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
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "Invalid purchase id" });
      }

      const result = db.transaction(() => {
        const item = getPurchase(id);
        if (!item) {
          return { error: { status: 404, message: "Purchase not found" } };
        }
        if (
          item.previous_price === null ||
          item.previous_price === undefined ||
          item.previous_cost_price === null ||
          item.previous_cost_price === undefined
        ) {
          return {
            error: {
              status: 409,
              message: "This older purchase has no previous-price snapshot and cannot be safely reversed"
            }
          };
        }

        const previousPrice = Number(item.previous_price);
        const previousCostPrice = Number(item.previous_cost_price);
        const quantity = Number(item.quantity);
        if (
          !Number.isFinite(previousPrice) ||
          !Number.isFinite(previousCostPrice) ||
          previousPrice < 0 ||
          previousCostPrice < 0 ||
          !Number.isFinite(quantity) ||
          quantity <= 0
        ) {
          return {
            error: {
              status: 409,
              message: "Purchase data is incomplete; the record was preserved"
            }
          };
        }

        const product = (item.product_id
          ? db.get("SELECT * FROM products WHERE id=? LIMIT 1", [item.product_id])
          : null) || db.get(
            "SELECT * FROM products WHERE LOWER(name)=LOWER(?) LIMIT 1",
            [item.product_name]
          );
        if (!product) {
          return {
            error: {
              status: 409,
              message: "The purchased product no longer exists; the purchase was preserved"
            }
          };
        }

        const relatedSale = db.get(
          `
          SELECT EXISTS(
            SELECT 1
            FROM sales
            WHERE (product_id=? OR LOWER(product_name)=LOWER(?))
              AND created_at >= ?
          ) AS exists_after_purchase
          `,
          [product.id, item.product_name, item.created_at || ""]
        );
        if (relatedSale.exists_after_purchase) {
          return {
            error: {
              status: 409,
              message: "Cannot reverse a purchase with sales recorded at or after it; reverse dependent sales first"
            }
          };
        }

        const laterPurchase = db.get(
          `
          SELECT EXISTS(
            SELECT 1
            FROM purchases
            WHERE id > ?
              AND (product_id=? OR LOWER(product_name)=LOWER(?))
          ) AS exists_after_purchase
          `,
          [id, product.id, item.product_name]
        );
        if (laterPurchase.exists_after_purchase) {
          return {
            error: {
              status: 409,
              message: "Reverse later purchases for this product first"
            }
          };
        }

        const currentQuantity = Number(product.quantity);
        if (
          !Number.isFinite(currentQuantity) ||
          currentQuantity < quantity ||
          currentQuantity > 999999
        ) {
          return {
            error: {
              status: 409,
              message: "Current stock is insufficient to reverse this purchase safely"
            }
          };
        }

        const stockUpdate = db.run(
          `
          UPDATE products
          SET quantity=quantity-?, price=?, cost_price=?
          WHERE id=? AND quantity>=? AND quantity<=999999
          `,
          [quantity, previousPrice, previousCostPrice, product.id, quantity]
        );
        if (stockUpdate.changes !== 1) {
          return {
            error: {
              status: 409,
              message: "Stock changed while reversing the purchase. Refresh and try again."
            }
          };
        }

        const deletion = db.run("DELETE FROM purchases WHERE id=?", [id]);
        if (deletion.changes !== 1) {
          const error = new Error("Purchase could not be removed after stock restoration");
          error.status = 409;
          throw error;
        }
        return { productName: item.product_name };
      }).immediate();

      if (result.error) {
        return res.status(result.error.status).json({
          success: false,
          message: result.error.message
        });
      }
      logActivity(req.user, "DELETE_PURCHASE", "Purchase " + id + " - " + (result.productName || ""), req.ip);
      emit(req);
      return res.json({ success: true, message: "Purchase reversed successfully" });
    } catch (error) {
      return res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Failed to reverse purchase"
      });
    }
  }
);
module.exports =
  router;
