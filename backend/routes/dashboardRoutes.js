const router =
  require("express").Router();

const db =
  require("../db");

const auth =
  require("../middleware/auth");
const { canViewFinancialDetails } = require("../utils/rolePolicy");
const { requireResource } = require("../middleware/authorizeResource");
const branchContext = require("../middleware/branchContext");
const { buildInventoryHealth } = require("../utils/inventoryHealth");

/* ==========================================
   HELPERS
========================================== */

function val(
  row,
  key = "total"
) {
  return Number(
    row?.[key] || 0
  );
}

function dashboardStatsForRole(data, role) {
  if (canViewFinancialDetails(role)) return data;

  const safe = { ...data };
  [
    "purchases",
    "inventoryValue",
    "profit",
    "todayProfit",
    "monthProfit",
    "netProfit"
  ].forEach((field) => delete safe[field]);

  return safe;
}

function one(
  sql,
  params = []
) {
  return db.get(
    sql,
    params
  );
}

const statsCache = new Map();

const CACHE_MS = 5000;

/* ==========================================
   MAIN STATS
========================================== */

router.get(
  "/stats",
  auth,

  branchContext,
  requireResource("dashboard"),
  (req, res) => {
    try {
      const now =
        Date.now();

      const cached = statsCache.get(req.branchId);
      if (cached && now - cached.time < CACHE_MS) {
        return res.json(
          dashboardStatsForRole(cached.data, req.user.role)
        );
      }

      const data = db.transaction(() => {
        const products = one(`
          SELECT COUNT(*) total
          FROM products
          WHERE branch_id=?
        `, [req.branchId]);

        const sales = one(`
          SELECT IFNULL(SUM(total),0) total
          FROM sales
          WHERE branch_id=?
        `, [req.branchId]);

        const profit = one(`
          SELECT IFNULL(SUM(profit),0) total
          FROM sales
          WHERE branch_id=?
        `, [req.branchId]);

        const purchases = one(`
          SELECT IFNULL(SUM(total),0) total
          FROM purchases
          WHERE branch_id=?
        `, [req.branchId]);

        const stock = one(`
          SELECT IFNULL(SUM(quantity),0) total
          FROM products
          WHERE branch_id=?
        `, [req.branchId]);

        const inventoryValue = one(`
          SELECT IFNULL(SUM(quantity * cost_price),0) total
          FROM products
          WHERE branch_id=?
        `, [req.branchId]);

        const low = one(`
          SELECT COUNT(*) total
          FROM products
          WHERE branch_id=? AND quantity <= min_quantity
        `, [req.branchId]);

        const customers = one(`
          SELECT COUNT(*) total
          FROM customers
          WHERE branch_id=?
        `, [req.branchId]);

        const suppliers = one(`
          SELECT COUNT(*) total
          FROM suppliers
          WHERE branch_id=?
        `, [req.branchId]);

        const users = one(`
          SELECT COUNT(*) total
          FROM users
          WHERE branch_id=?
        `, [req.branchId]);

        const installments = one(`
          SELECT COUNT(*) total
          FROM installments
          WHERE branch_id=? AND remaining > 0
        `, [req.branchId]);

        const todaySales = one(`
          SELECT IFNULL(SUM(total),0) total
          FROM sales
          WHERE branch_id=? AND date(created_at,'localtime')=date('now','localtime')
        `, [req.branchId]);

        const todayProfit = one(`
          SELECT IFNULL(SUM(profit),0) total
          FROM sales
          WHERE branch_id=? AND date(created_at,'localtime')=date('now','localtime')
        `, [req.branchId]);

        const monthSales = one(`
          SELECT IFNULL(SUM(total),0) total
          FROM sales
          WHERE branch_id=? AND strftime('%Y-%m',created_at,'localtime')=strftime('%Y-%m','now','localtime')
        `, [req.branchId]);

        const monthProfit = one(`
          SELECT IFNULL(SUM(profit),0) total
          FROM sales
          WHERE branch_id=? AND strftime('%Y-%m',created_at,'localtime')=strftime('%Y-%m','now','localtime')
        `, [req.branchId]);

        return {
          success: true,
          products: val(products),
          revenue: val(sales),
          profit: val(profit),
          purchases: val(purchases),
          stock: val(stock),
          inventoryValue: val(inventoryValue),
          lowStock: val(low),
          customers: val(customers),
          suppliers: val(suppliers),
          users: val(users),
          activeInstallments: val(installments),
          todayRevenue: val(todaySales),
          todayProfit: val(todayProfit),
          monthRevenue: val(monthSales),
          monthProfit: val(monthProfit),
          netProfit: val(profit)
        };
      }).deferred();

      statsCache.set(req.branchId, { time: now, data });

      return res.json(
        dashboardStatsForRole(data, req.user.role)
      );
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to load stats"
        });
    }
  }
);

/* ==========================================
   SALES CHART (LAST 7 DAYS)
========================================== */

router.get(
  "/chart",
  auth,

  branchContext,
  requireResource("dashboard"),
  (req, res) => {
    try {
      const rows =
        db.query(`
          SELECT
            date(created_at,'localtime') day,
            IFNULL(SUM(total),0) revenue,
            IFNULL(SUM(profit),0) profit
          FROM sales
          WHERE branch_id=?
            AND date(created_at,'localtime')
            BETWEEN date('now','localtime','-6 day') AND date('now','localtime')
          GROUP BY date(created_at,'localtime')
          ORDER BY day ASC
        `, [req.branchId]);

      const safeRows = canViewFinancialDetails(req.user.role)
        ? rows
        : rows.map(({ profit, ...row }) => row);

      return res.json({
        success: true,
        data: safeRows
      });
    } catch {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Failed to load chart"
        });
    }
  }
);

/* ==========================================
   TOP PRODUCTS
========================================== */

router.get(
  "/top-products",
  auth,

  branchContext,
  requireResource("dashboard"),
  (req, res) => {
    try {
      const rows = canViewFinancialDetails(req.user.role)
        ? db.query(`
            SELECT
              product_name,
              SUM(quantity) qty,
              SUM(total) revenue
            FROM sales
            WHERE branch_id=?
            GROUP BY product_name
            ORDER BY qty DESC
            LIMIT 10
          `, [req.branchId])
        : db.query(`
            SELECT
              product_name,
              SUM(quantity) qty
            FROM sales
            WHERE branch_id=?
            GROUP BY product_name
            ORDER BY qty DESC
            LIMIT 10
          `, [req.branchId]);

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
            "Failed to load top products"
        });
    }
  }
);

/* ==========================================
   INVENTORY HEALTH — READ-ONLY OPERATIONAL SIGNALS
========================================== */

router.get(
  "/inventory-health",
  auth,
  branchContext,
  requireResource("dashboard"),
  requireResource("products"),
  (req, res) => {
    try {
      // Legacy sale rows without product_id are matched by exact case-insensitive
      // product name within the same branch. Rows with a product_id never fall
      // back to names, avoiding accidental cross-product attribution.
      const rows = db.query(`
        SELECT
          p.id,
          p.name,
          p.barcode,
          p.quantity,
          p.min_quantity,
          COALESCE(SUM(
            CASE
              WHEN date(s.created_at,'localtime')
                BETWEEN date('now','localtime','-29 day') AND date('now','localtime')
              THEN s.quantity ELSE 0
            END
          ), 0) AS sales_qty_30,
          COALESCE(SUM(
            CASE
              WHEN date(s.created_at,'localtime')
                BETWEEN date('now','localtime','-89 day') AND date('now','localtime')
              THEN s.quantity ELSE 0
            END
          ), 0) AS sales_qty_90,
          MAX(
            CASE
              WHEN date(s.created_at,'localtime') <= date('now','localtime')
              THEN date(s.created_at,'localtime')
              ELSE NULL
            END
          ) AS last_sold_date
        FROM products p
        LEFT JOIN sales s
          ON s.branch_id = p.branch_id
          AND (
            s.product_id = p.id
            OR (
              s.product_id IS NULL
              AND trim(s.product_name) COLLATE NOCASE = trim(p.name) COLLATE NOCASE
            )
          )
        WHERE p.branch_id = ?
        GROUP BY p.id
        ORDER BY p.name COLLATE NOCASE
      `, [req.branchId]);

      const asOfDate = db.get(
        "SELECT date('now','localtime') AS today"
      )?.today;

      return res.json({
        success: true,
        data: buildInventoryHealth(rows, asOfDate)
      });
    } catch (error) {
      console.error("Inventory health query failed:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to load inventory health"
      });
    }
  }
);

/* ==========================================
   LOW STOCK
========================================== */

router.get(
  "/low-stock",
  auth,

  branchContext,
  requireResource("dashboard"),
  (req, res) => {
    try {
      const rows =
        db.query(`
          SELECT
            id,
            name,
            quantity,
            min_quantity
          FROM products
          WHERE branch_id=? AND quantity <= min_quantity
          ORDER BY quantity ASC
          LIMIT 20
        `, [req.branchId]);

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
            "Failed to load low stock"
        });
    }
  }
);

module.exports =
  router;