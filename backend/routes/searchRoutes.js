const router =
  require("express").Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);

const db =
  require("../db");

const auth =
  require("../middleware/auth");
const { canAccessResource } = require("../utils/rolePolicy");
const { requireResource } = require("../middleware/authorizeResource");
const branchContext = require("../middleware/branchContext");

/* ==========================================
   HELPERS
========================================== */

function clean(v) {
  return String(v || "").trim();
}

function like(v) {
  return `%${v}%`;
}

function rowLimit(
  v,
  max = 20
) {
  const n =
    Number(v) || 10;

  return Math.min(
    Math.max(n, 1),
    max
  );
}

function validKeyword(v) {
  return clean(v)
    .replace(/\s+/g, "")
    .length >= 2;
}

/* ==========================================
   PRODUCTS
========================================== */

router.get(
  "/products/:q",
  auth,

  branchContext,
  requireResource("products"),
  (req, res) => {
    try {
      const keyword =
        clean(
          req.params.q
        );

      if (
        !validKeyword(
          keyword
        )
      ) {
        return res.json({
          success: true,
          data: []
        });
      }

      const rows =
        db.query(
          `
          SELECT
            id,
            name,
            barcode,
            price,
            quantity
          FROM products
          WHERE branch_id=? AND (
            name LIKE ?
            OR barcode LIKE ?
            OR category LIKE ?
          )
          ORDER BY id DESC
          LIMIT ?
          `,
          [
            req.branchId,
            like(keyword),
            like(keyword),
            like(keyword),
            rowLimit(
              req.query.limit,
              50
            )
          ]
        );

      return res.json({
        success: true,
        data: rows
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Product search failed"
      });
    }
  }
);

/* ==========================================
   CUSTOMERS
========================================== */

router.get(
  "/customers/:q",
  auth,

  branchContext,
  requireResource("customers"),
  (req, res) => {
    try {
      const keyword =
        clean(
          req.params.q
        );

      if (
        !validKeyword(
          keyword
        )
      ) {
        return res.json({
          success: true,
          data: []
        });
      }

      const rows =
        db.query(
          `
          SELECT
            id,
            name,
            phone,
            address
          FROM customers
          WHERE branch_id=? AND (
            name LIKE ?
            OR phone LIKE ?
            OR address LIKE ?
          )
          ORDER BY id DESC
          LIMIT ?
          `,
          [
            req.branchId,
            like(keyword),
            like(keyword),
            like(keyword),
            rowLimit(
              req.query.limit,
              50
            )
          ]
        );

      return res.json({
        success: true,
        data: rows
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Customer search failed"
      });
    }
  }
);

/* ==========================================
   SUPPLIERS
========================================== */

router.get(
  "/suppliers/:q",
  auth,

  branchContext,
  requireResource("suppliers"),
  (req, res) => {
    try {
      const keyword =
        clean(
          req.params.q
        );

      if (
        !validKeyword(
          keyword
        )
      ) {
        return res.json({
          success: true,
          data: []
        });
      }

      const rows =
        db.query(
          `
          SELECT
            id,
            name,
            company,
            phone,
            address
          FROM suppliers
          WHERE branch_id=? AND (
            name LIKE ?
            OR company LIKE ?
            OR phone LIKE ?
            OR address LIKE ?
          )
          ORDER BY id DESC
          LIMIT ?
          `,
          [
            req.branchId,
            like(keyword),
            like(keyword),
            like(keyword),
            like(keyword),
            rowLimit(
              req.query.limit,
              50
            )
          ]
        );

      return res.json({
        success: true,
        data: rows
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Supplier search failed"
      });
    }
  }
);

/* ==========================================
   GLOBAL SEARCH
========================================== */

router.get(
  "/all/:q",
  auth,

  branchContext,
  (req, res) => {
    try {
      const keyword =
        clean(
          req.params.q
        );

      if (
        !validKeyword(
          keyword
        )
      ) {
        return res.json({
          success: true,
          data: {
            products: [],
            customers: [],
            suppliers: [],
            sales: [],
            purchases: [],
            installments: []
          }
        });
      }

      const q =
        like(keyword);

      const limit =
        rowLimit(
          req.query.limit,
          20
        );

      const allowed = (resource) => canAccessResource(req.user.role, resource);
      const data = {
        products: allowed("products") ? db.query(
          `SELECT id,name,barcode,price,quantity FROM products WHERE branch_id=? AND (name LIKE ? OR barcode LIKE ?) LIMIT ?`,
          [req.branchId, q, q, limit]
        ) : [],
        customers: allowed("customers") ? db.query(
          `SELECT id,name,phone FROM customers WHERE branch_id=? AND (name LIKE ? OR phone LIKE ?) LIMIT ?`,
          [req.branchId, q, q, limit]
        ) : [],
        suppliers: allowed("suppliers") ? db.query(
          `SELECT id,name,company FROM suppliers WHERE branch_id=? AND (name LIKE ? OR company LIKE ?) LIMIT ?`,
          [req.branchId, q, q, limit]
        ) : [],
        sales: allowed("sales") ? db.query(
          `SELECT id,product_name,customer_name,total,created_at FROM sales
           WHERE branch_id=? AND (product_name LIKE ? OR customer_name LIKE ?) ORDER BY id DESC LIMIT ?`,
          [req.branchId, q, q, limit]
        ) : [],
        purchases: allowed("purchases") ? db.query(
          `SELECT id,product_name,supplier_name,created_at FROM purchases
           WHERE branch_id=? AND (product_name LIKE ? OR supplier_name LIKE ?) ORDER BY id DESC LIMIT ?`,
          [req.branchId, q, q, limit]
        ) : [],
        installments: allowed("installments") ? db.query(
          `SELECT id,customer_name,product_name,remaining,created_at FROM installments
           WHERE branch_id=? AND (customer_name LIKE ? OR product_name LIKE ?) ORDER BY id DESC LIMIT ?`,
          [req.branchId, q, q, limit]
        ) : []
      };

      return res.json({
        success: true,
        data
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Global search failed"
      });
    }
  }
);

/* ==========================================
   QUICK SEARCH
========================================== */

router.get(
  "/quick/:q",
  auth,

  branchContext,
  (req, res) => {
    try {
      const keyword =
        clean(
          req.params.q
        );

      if (
        !validKeyword(
          keyword
        )
      ) {
        return res.json({
          success: true,
          data: []
        });
      }

      const q =
        like(keyword);

      const selects = [];
      const params = [];
      if (canAccessResource(req.user.role, "products")) {
        selects.push("SELECT id,name,'product' type FROM products WHERE branch_id=? AND name LIKE ?");
        params.push(req.branchId, q);
      }
      if (canAccessResource(req.user.role, "customers")) {
        selects.push("SELECT id,name,'customer' type FROM customers WHERE branch_id=? AND name LIKE ?");
        params.push(req.branchId, q);
      }
      if (canAccessResource(req.user.role, "suppliers")) {
        selects.push("SELECT id,name,'supplier' type FROM suppliers WHERE branch_id=? AND name LIKE ?");
        params.push(req.branchId, q);
      }
      const rows = selects.length
        ? db.query(`SELECT * FROM (${selects.join(" UNION ALL ")}) LIMIT 15`, params)
        : [];

      return res.json({
        success: true,
        data: rows
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Quick search failed"
      });
    }
  }
);

module.exports =
  router;