const router =
  require("express").Router();

const db =
  require("../db");

const auth =
  require("../middleware/auth");
const { canAccessResource } = require("../utils/rolePolicy");
const { requireResource } = require("../middleware/authorizeResource");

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
          WHERE
            name LIKE ?
            OR barcode LIKE ?
            OR category LIKE ?
          ORDER BY id DESC
          LIMIT ?
          `,
          [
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
          WHERE
            name LIKE ?
            OR phone LIKE ?
            OR address LIKE ?
          ORDER BY id DESC
          LIMIT ?
          `,
          [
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
          WHERE
            name LIKE ?
            OR company LIKE ?
            OR phone LIKE ?
            OR address LIKE ?
          ORDER BY id DESC
          LIMIT ?
          `,
          [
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
          `SELECT id,name,price,quantity FROM products WHERE name LIKE ? OR barcode LIKE ? LIMIT ?`,
          [q, q, limit]
        ) : [],
        customers: allowed("customers") ? db.query(
          `SELECT id,name,phone FROM customers WHERE name LIKE ? OR phone LIKE ? LIMIT ?`,
          [q, q, limit]
        ) : [],
        suppliers: allowed("suppliers") ? db.query(
          `SELECT id,name,company FROM suppliers WHERE name LIKE ? OR company LIKE ? LIMIT ?`,
          [q, q, limit]
        ) : [],
        sales: allowed("sales") ? db.query(
          `SELECT id,product_name,customer_name,total,created_at FROM sales
           WHERE product_name LIKE ? OR customer_name LIKE ? ORDER BY id DESC LIMIT ?`,
          [q, q, limit]
        ) : [],
        installments: allowed("installments") ? db.query(
          `SELECT id,customer_name,product_name,remaining,created_at FROM installments
           WHERE customer_name LIKE ? OR product_name LIKE ? ORDER BY id DESC LIMIT ?`,
          [q, q, limit]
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
        selects.push("SELECT id,name,'product' type FROM products WHERE name LIKE ?");
        params.push(q);
      }
      if (canAccessResource(req.user.role, "customers")) {
        selects.push("SELECT id,name,'customer' type FROM customers WHERE name LIKE ?");
        params.push(q);
      }
      if (canAccessResource(req.user.role, "suppliers")) {
        selects.push("SELECT id,name,'supplier' type FROM suppliers WHERE name LIKE ?");
        params.push(q);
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