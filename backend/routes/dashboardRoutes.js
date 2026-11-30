const router =
  require("express").Router();

const db =
  require("../db");

const auth =
  require("../middleware/auth");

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

function canViewFinancialDetails(role) {
  return ["admin", "owner", "superadmin", "manager"].includes(
    String(role || "").trim().toLowerCase()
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

let statsCache = {
  time: 0,
  data: null
};

const CACHE_MS = 5000;

/* ==========================================
   MAIN STATS
========================================== */

router.get(
  "/stats",
  auth,
  (req, res) => {
    try {
      const now =
        Date.now();

      if (
        statsCache.data &&
        now -
          statsCache.time <
          CACHE_MS
      ) {
        return res.json(
          dashboardStatsForRole(statsCache.data, req.user.role)
        );
      }

      const products =
        one(`
          SELECT COUNT(*) total
          FROM products
        `);

      const sales =
        one(`
          SELECT IFNULL(SUM(total),0) total
          FROM sales
        `);

      const profit =
        one(`
          SELECT IFNULL(SUM(profit),0) total
          FROM sales
        `);

      const purchases =
        one(`
          SELECT IFNULL(SUM(total),0) total
          FROM purchases
        `);

      const stock =
        one(`
          SELECT IFNULL(SUM(quantity),0) total
          FROM products
        `);

      const inventoryValue =
        one(`
          SELECT IFNULL(SUM(quantity * cost_price),0) total
          FROM products
        `);

      const low =
        one(`
          SELECT COUNT(*) total
          FROM products
          WHERE quantity <= min_quantity
        `);

      const customers =
        one(`
          SELECT COUNT(*) total
          FROM customers
        `);

      const suppliers =
        one(`
          SELECT COUNT(*) total
          FROM suppliers
        `);

      const users =
        one(`
          SELECT COUNT(*) total
          FROM users
        `);

      const installments =
        one(`
          SELECT COUNT(*) total
          FROM installments
          WHERE remaining > 0
        `);

      const todaySales =
        one(`
          SELECT IFNULL(SUM(total),0) total
          FROM sales
          WHERE date(created_at)=date('now','localtime')
        `);

      const todayProfit =
        one(`
          SELECT IFNULL(SUM(profit),0) total
          FROM sales
          WHERE date(created_at)=date('now','localtime')
        `);

      const monthSales =
        one(`
          SELECT IFNULL(SUM(total),0) total
          FROM sales
          WHERE strftime('%Y-%m',created_at)=strftime('%Y-%m','now','localtime')
        `);

      const monthProfit =
        one(`
          SELECT IFNULL(SUM(profit),0) total
          FROM sales
          WHERE strftime('%Y-%m',created_at)=strftime('%Y-%m','now','localtime')
        `);

      const data = {
        success: true,
        products:
          val(products),
        revenue:
          val(sales),
        profit:
          val(profit),
        purchases:
          val(purchases),
        stock:
          val(stock),
        inventoryValue:
          val(
            inventoryValue
          ),
        lowStock:
          val(low),
        customers:
          val(customers),
        suppliers:
          val(
            suppliers
          ),
        users:
          val(users),
        activeInstallments:
          val(
            installments
          ),
        todayRevenue:
          val(
            todaySales
          ),
        todayProfit:
          val(
            todayProfit
          ),
        monthRevenue:
          val(
            monthSales
          ),
        monthProfit:
          val(
            monthProfit
          ),
        netProfit:
          val(profit)
      };

      statsCache = {
        time: now,
        data
      };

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
  (req, res) => {
    try {
      const rows =
        db.query(`
          SELECT
            date(created_at) day,
            IFNULL(SUM(total),0) revenue,
            IFNULL(SUM(profit),0) profit
          FROM sales
          WHERE date(created_at) >= date('now','-6 day')
          GROUP BY date(created_at)
          ORDER BY day ASC
        `);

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
  (req, res) => {
    try {
      const rows =
        db.query(`
          SELECT
            product_name,
            SUM(quantity) qty,
            SUM(total) revenue
          FROM sales
          GROUP BY product_name
          ORDER BY qty DESC
          LIMIT 10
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
            "Failed to load top products"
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
          WHERE quantity <= min_quantity
          ORDER BY quantity ASC
          LIMIT 20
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
            "Failed to load low stock"
        });
    }
  }
);

module.exports =
  router;