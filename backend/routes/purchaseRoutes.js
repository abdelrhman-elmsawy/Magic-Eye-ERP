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
const { roundMoney, toCents } = require("../utils/money");
const { getPagination } = require("../utils/pagination");
const { canViewFinancialDetails } = require("../utils/rolePolicy");
const { requireResource, requirePage } = require("../middleware/authorizeResource");
const branchContext = require("../middleware/branchContext");
const { recordStockMovement } = require("../utils/stockMovement");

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

function emit(req) {
  const io = req.app.get("io");
  emitToBranch(io, req.branchId, "purchasesUpdated");
  emitToBranch(io, req.branchId, "productsUpdated");
  emitToBranch(io, req.branchId, "dashboardUpdated");
}

function getPurchase(id, branchId) {
  return db.get(
    `
    SELECT *
    FROM purchases
    WHERE id=? AND branch_id=?
    LIMIT 1
    `,
    [id, branchId]
  );
}

/* =======================================
   GET PURCHASES
======================================= */

router.get(
  "/",
  auth,

  branchContext,
  requireResource("purchases"),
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
          WHERE branch_id=?
            AND (
              product_name LIKE ?
              OR supplier_name LIKE ?
            )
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

      const visibleRows = canViewFinancialDetails(req.user.role)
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

  branchContext,
  admin,
  requirePage("purchases"),
  (req, res) => {
    try {
      const rawSupplierId = req.body?.supplier_id;
      const supplierId = rawSupplierId === undefined || rawSupplierId === null ||
        rawSupplierId === "" || rawSupplierId === 0 || rawSupplierId === "0"
          ? null
          : Number(rawSupplierId);

      if (supplierId !== null && (!Number.isSafeInteger(supplierId) || supplierId <= 0)) {
        return res.status(400).json({
          success: false,
          message: "Invalid supplier id"
        });
      }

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

      const trx =
        db.transaction(() => {
          const supplier = supplierId
            ? db.get(
                `
                SELECT id, name
                FROM suppliers
                WHERE id=? AND branch_id=?
                LIMIT 1
                `,
                [supplierId, req.branchId]
              )
            : null;

          if (supplierId && !supplier) {
            return { error: "Supplier not found", status: 404 };
          }

          const supplierName = supplier?.name || "";
          const product =
            db.get(
              `
              SELECT *
              FROM products
              WHERE LOWER(name)=LOWER(?) AND branch_id=?
              LIMIT 1
              `,
              [
                productName,
                req.branchId
              ]
            );

          const previousPrice = product ? num(product.price) : 0;
          const previousCostPrice = product ? num(product.cost_price) : 0;
          const appliedPrice = sellPrice > 0
            ? sellPrice
            : (product ? num(product.price) : costPrice);
          const appliedCostPrice = costPrice;
          const createdProduct = product ? 0 : 1;
          const previousQuantity = num(product?.quantity);
          const nextQuantity = previousQuantity + quantity;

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
              WHERE id=? AND branch_id=?
              `,
              [
                quantity,
                costPrice,
                appliedPrice,
                product.id,
                req.branchId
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
                min_quantity,
                branch_id
              )
              VALUES (?,?,?,?,0,?)
              `,
              [
                productName,
                appliedPrice,
                costPrice,
                quantity,
                req.branchId
              ]
            );
          }

          const savedProduct = product || db.get(
            `
            SELECT *
            FROM products
            WHERE LOWER(name)=LOWER(?) AND branch_id=?
            LIMIT 1
            `,
            [productName, req.branchId]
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
              previous_cost_price,
              applied_price,
              applied_cost_price,
              created_product,
              branch_id
            )
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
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
              previousCostPrice,
              appliedPrice,
              appliedCostPrice,
              createdProduct,
              req.branchId
            ]
          );

          recordStockMovement(db, {
            productId: savedProduct.id,
            branchId: req.branchId,
            productName: savedProduct.name,
            movementType: "purchase_receipt",
            quantityDelta: quantity,
            quantityBefore: previousQuantity,
            quantityAfter: nextQuantity,
            sourceType: "purchase",
            sourceId: purchase.lastInsertRowid,
            actor: req.user
          });

          return {
            purchase,
            product: savedProduct
          };
        }).immediate;

      const result = trx();

      if (result.error) {
        return res.status(result.status || 400).json({
          success: false,
          message: result.error
        });
      }

      logActivity(
        req.user,
        "ADD_PURCHASE",
        `${result.product.name} x${quantity}`,
        req.ip,
        req.branchId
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

  branchContext,
  admin,
  requirePage("purchases"),
  (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "Invalid purchase id" });
      }

      const result = db.transaction(() => {
        const item = getPurchase(id, req.branchId);
        if (!item) {
          return { error: { status: 404, message: "Purchase not found" } };
        }
        if (
          item.previous_price === null ||
          item.previous_price === undefined ||
          item.previous_cost_price === null ||
          item.previous_cost_price === undefined ||
          item.applied_price === null ||
          item.applied_price === undefined ||
          item.applied_cost_price === null ||
          item.applied_cost_price === undefined ||
          item.created_product === null ||
          item.created_product === undefined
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
        const appliedPrice = Number(item.applied_price);
        const appliedCostPrice = Number(item.applied_cost_price);
        const createdProduct = Number(item.created_product);
        const quantity = Number(item.quantity);
        if (
          !Number.isFinite(previousPrice) ||
          !Number.isFinite(previousCostPrice) ||
          previousPrice < 0 ||
          previousCostPrice < 0 ||
          !Number.isFinite(appliedPrice) ||
          !Number.isFinite(appliedCostPrice) ||
          appliedPrice < 0 ||
          appliedCostPrice < 0 ||
          ![0, 1].includes(createdProduct) ||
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
          ? db.get("SELECT * FROM products WHERE id=? AND branch_id=? LIMIT 1", [item.product_id, req.branchId])
          : null) || db.get(
            "SELECT * FROM products WHERE LOWER(name)=LOWER(?) AND branch_id=? LIMIT 1",
            [item.product_name, req.branchId]
          );
        if (!product) {
          return {
            error: {
              status: 409,
              message: "The purchased product no longer exists; the purchase was preserved"
            }
          };
        }

        try {
          if (
            toCents(product.price) !== toCents(appliedPrice) ||
            toCents(product.cost_price) !== toCents(appliedCostPrice)
          ) {
            return {
              error: {
                status: 409,
                message: "Product pricing changed after this purchase. Reconcile the price change before reversing the purchase."
              }
            };
          }
        } catch {
          return {
            error: {
              status: 409,
              message: "Current product pricing is invalid; the purchase was preserved"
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
              AND branch_id=?
          ) AS exists_after_purchase
          `,
          [product.id, item.product_name, item.created_at || "", req.branchId]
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
              AND branch_id=?
          ) AS exists_after_purchase
          `,
          [id, product.id, item.product_name, req.branchId]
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

        if (createdProduct === 1) {
          const otherHistory = db.get(
            `
            SELECT
              EXISTS(
                SELECT 1 FROM sales
                WHERE (product_id=? OR LOWER(product_name)=LOWER(?)) AND branch_id=?
              ) AS has_sales,
              EXISTS(
                SELECT 1 FROM purchases
                WHERE id<>?
                  AND (product_id=? OR LOWER(product_name)=LOWER(?))
                  AND branch_id=?
              ) AS has_other_purchases
            `,
            [product.id, item.product_name, req.branchId, id, product.id, item.product_name, req.branchId]
          );

          if (otherHistory.has_sales || otherHistory.has_other_purchases) {
            return {
              error: {
                status: 409,
                message: "This purchase created the product, but other sales or purchases now depend on it. The product and purchase were preserved."
              }
            };
          }

          if (
            !Number.isFinite(currentQuantity) ||
            currentQuantity < 0 ||
            Math.abs(currentQuantity - quantity) > 1e-9
          ) {
            return {
              error: {
                status: 409,
                message: "Stock changed after this purchase created the product. Reconcile the stock before reversing it."
              }
            };
          }

          recordStockMovement(db, {
            productId: product.id,
            branchId: req.branchId,
            productName: product.name || item.product_name,
            movementType: "purchase_reversal",
            quantityDelta: -quantity,
            quantityBefore: currentQuantity,
            quantityAfter: 0,
            sourceType: "purchase",
            sourceId: id,
            actor: req.user,
            note: "Reversed receipt removed its newly created product"
          });

          const deletion = db.run("DELETE FROM purchases WHERE id=? AND branch_id=?", [id, req.branchId]);
          if (deletion.changes !== 1) {
            const error = new Error("Purchase could not be removed before its new product");
            error.status = 409;
            throw error;
          }

          const productDeletion = db.run(
            `
            DELETE FROM products
            WHERE id=? AND branch_id=? AND quantity=? AND price=? AND cost_price=?
            `,
            [product.id, req.branchId, product.quantity, product.price, product.cost_price]
          );
          if (productDeletion.changes !== 1) {
            const error = new Error("Product state changed while reversing the purchase");
            error.status = 409;
            throw error;
          }
          return { productName: item.product_name, removedProduct: true };
        }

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
          WHERE id=? AND branch_id=? AND quantity>=? AND quantity<=999999
          `,
          [quantity, previousPrice, previousCostPrice, product.id, req.branchId, quantity]
        );
        if (stockUpdate.changes !== 1) {
          return {
            error: {
              status: 409,
              message: "Stock changed while reversing the purchase. Refresh and try again."
            }
          };
        }

        recordStockMovement(db, {
          productId: product.id,
          branchId: req.branchId,
          productName: product.name || item.product_name,
          movementType: "purchase_reversal",
          quantityDelta: -quantity,
          quantityBefore: currentQuantity,
          quantityAfter: currentQuantity - quantity,
          sourceType: "purchase",
          sourceId: id,
          actor: req.user
        });

        const deletion = db.run("DELETE FROM purchases WHERE id=? AND branch_id=?", [id, req.branchId]);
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
      logActivity(req.user, "DELETE_PURCHASE", "Purchase " + id + " - " + (result.productName || ""), req.ip, req.branchId);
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
