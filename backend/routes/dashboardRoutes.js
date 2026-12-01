const router =
  require("express").Router();

const db =
  require("../db");

const auth =
  require("../middleware/auth");
const { canViewFinancialDetails, canAccessResource } = require("../utils/rolePolicy");
const { resolveComparisonPeriods } = require("../utils/periodComparison");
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
  const salesAvailable = canAccessResource(role, "sales");
  if (canViewFinancialDetails(role) && salesAvailable) return data;

  const safe = { ...data };
  if (!canViewFinancialDetails(role)) {
    [
      "purchases",
      "inventoryValue",
      "profit",
      "todayProfit",
      "monthProfit",
      "netProfit"
    ].forEach((field) => delete safe[field]);
  }
  if (!salesAvailable) {
    ["revenue", "todayRevenue", "monthRevenue"].forEach((field) => delete safe[field]);
  }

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
      if (!canAccessResource(req.user.role, "sales")) {
        return res.json({ success: true, data: [] });
      }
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
      if (!canAccessResource(req.user.role, "sales")) {
        return res.json({ success: true, data: [] });
      }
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
   PERIOD COMPARISON — SALES AND PURCHASING
========================================== */

function readTransactionTotals(table, branchId, period, includeAmount) {
  const amountProjection = includeAmount ? ", COALESCE(SUM(total), 0) AS amount" : "";
  // table is selected only from fixed internal route values, never from request input.
  return db.get(`
    SELECT
      COUNT(*) AS transactions,
      COALESCE(SUM(quantity), 0) AS units
      ${amountProjection}
    FROM ${table}
    WHERE branch_id=?
      AND date(created_at,'localtime') BETWEEN date(?) AND date(?)
  `, [branchId, period.startDate, period.endDate]);
}

function readProductMovement(branchId, period, { salesAvailable, purchasesAvailable }) {
  const sales = salesAvailable ? db.query(`
    SELECT product_id, trim(product_name) AS product_name, COALESCE(SUM(quantity),0) AS units
    FROM sales
    WHERE branch_id=?
      AND date(created_at,'localtime') BETWEEN date(?) AND date(?)
    GROUP BY product_id, trim(product_name)
  `, [branchId, period.startDate, period.endDate]) : [];
  const purchases = purchasesAvailable ? db.query(`
    SELECT product_id, trim(product_name) AS product_name, COALESCE(SUM(quantity),0) AS units
    FROM purchases
    WHERE branch_id=?
      AND date(created_at,'localtime') BETWEEN date(?) AND date(?)
    GROUP BY product_id, trim(product_name)
  `, [branchId, period.startDate, period.endDate]) : [];

  const products = db.query(
    "SELECT id, name FROM products WHERE branch_id=? ORDER BY name COLLATE NOCASE",
    [branchId]
  );
  const byId = new Map(products.map((item) => [Number(item.id), {
    id: Number(item.id), name: item.name, salesUnits: 0, purchaseUnits: 0
  }]));
  // Legacy rows can only be mapped safely when a name identifies one product in this branch.
  const byName = new Map();
  for (const item of products) {
    const key = String(item.name || "").trim().toLocaleLowerCase();
    if (!key) continue;
    if (byName.has(key)) byName.set(key, null);
    else byName.set(key, Number(item.id));
  }

  for (const row of sales) {
    const id = row.product_id !== null && row.product_id !== undefined
      ? Number(row.product_id)
      : byName.get(String(row.product_name || "").trim().toLocaleLowerCase());
    const target = byId.get(id);
    if (target) target.salesUnits += Number(row.units) || 0;
  }
  for (const row of purchases) {
    const id = row.product_id !== null && row.product_id !== undefined
      ? Number(row.product_id)
      : byName.get(String(row.product_name || "").trim().toLocaleLowerCase());
    const target = byId.get(id);
    if (target) target.purchaseUnits += Number(row.units) || 0;
  }

  return [...byId.values()]
    .filter((item) => item.salesUnits > 0 || item.purchaseUnits > 0)
    .map((item) => ({
      id: item.id,
      name: item.name,
      salesUnits: salesAvailable ? Math.round(item.salesUnits * 1000) / 1000 : null,
      purchaseUnits: purchasesAvailable ? Math.round(item.purchaseUnits * 1000) / 1000 : null,
      netUnits: salesAvailable && purchasesAvailable
        ? Math.round((item.purchaseUnits - item.salesUnits) * 1000) / 1000
        : null
    }))
    .sort((a, b) => (
      (Number(b.salesUnits) || 0) + (Number(b.purchaseUnits) || 0)
    ) - (
      (Number(a.salesUnits) || 0) + (Number(a.purchaseUnits) || 0)
    ))
    .slice(0, 20);
}

router.get(
  "/performance",
  auth,
  branchContext,
  requireResource("dashboard"),
  (req, res) => {
    try {
      const today = db.get("SELECT date('now','localtime') AS today")?.today;
      const periods = resolveComparisonPeriods({
        startDate: req.query.startDate,
        endDate: req.query.endDate
      }, today);

      const role = req.user.role;
      const salesAvailable = canAccessResource(role, "sales");
      const purchasesAvailable = canAccessResource(role, "purchases");
      const productsAvailable = canAccessResource(role, "products");
      const financialDetails = canViewFinancialDetails(role);

      function buildPeriod(period) {
        const sales = salesAvailable
          ? readTransactionTotals("sales", req.branchId, period, true)
          : null;
        const purchases = purchasesAvailable
          ? readTransactionTotals("purchases", req.branchId, period, financialDetails)
          : null;

        return {
          sales: sales ? {
            transactions: Number(sales.transactions) || 0,
            units: Number(sales.units) || 0,
            revenue: Math.round((Number(sales.amount) || 0) * 100) / 100
          } : null,
          purchases: purchases ? {
            transactions: Number(purchases.transactions) || 0,
            units: Number(purchases.units) || 0,
            total: financialDetails
              ? Math.round((Number(purchases.amount) || 0) * 100) / 100
              : null
          } : null
        };
      }

      const current = buildPeriod(periods.current);
      const previous = buildPeriod(periods.previous);
      const movement = productsAvailable
        ? readProductMovement(req.branchId, periods.current, { salesAvailable, purchasesAvailable })
        : null;

      return res.json({
        success: true,
        data: {
          asOfDate: today,
          days: periods.days,
          current: { ...current, ...periods.current },
          previous: { ...previous, ...periods.previous },
          productMovement: movement
        }
      });
    } catch (error) {
      return res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Failed to load operational performance"
      });
    }
  }
);

/* ==========================================
   COLLECTIONS — VERIFIED CONTRACT BALANCES
========================================== */

router.get(
  "/collections",
  auth,
  branchContext,
  requireResource("dashboard"),
  (req, res) => {
    try {
      const role = req.user.role;
      if (!canAccessResource(role, "installments")) {
        return res.json({
          success: true,
          data: { available: false, reason: "This role does not have installment access." }
        });
      }

      const totals = db.get(`
        SELECT
          COUNT(*) AS totalContracts,
          SUM(CASE
            WHEN remaining > 0
              AND CAST(ROUND(total * 100) AS INTEGER) =
                  CAST(ROUND(paid * 100) AS INTEGER) + CAST(ROUND(remaining * 100) AS INTEGER)
            THEN 1 ELSE 0 END) AS activeContracts,
          SUM(CASE
            WHEN remaining=0
              AND CAST(ROUND(total * 100) AS INTEGER)=CAST(ROUND(paid * 100) AS INTEGER)
            THEN 1 ELSE 0 END) AS settledContracts,
          SUM(CASE
            WHEN remaining < 0
              OR CAST(ROUND(total * 100) AS INTEGER) <>
                 CAST(ROUND(paid * 100) AS INTEGER) + CAST(ROUND(remaining * 100) AS INTEGER)
            THEN 1 ELSE 0 END) AS inconsistentContracts,
          COALESCE(SUM(CASE WHEN paid > 0 THEN paid ELSE 0 END), 0) AS paidToDate,
          COALESCE(SUM(CASE WHEN remaining > 0 THEN remaining ELSE 0 END), 0) AS remainingBalance
        FROM installments
        WHERE branch_id=?
      `, [req.branchId]);
      const financialDetails = canViewFinancialDetails(role);

      return res.json({
        success: true,
        data: {
          available: true,
          asOfDate: db.get("SELECT date('now','localtime') AS today")?.today,
          contracts: {
            total: Number(totals.totalContracts) || 0,
            active: Number(totals.activeContracts) || 0,
            settled: Number(totals.settledContracts) || 0,
            inconsistent: Number(totals.inconsistentContracts) || 0
          },
          balances: financialDetails ? {
            paidToDate: Math.round((Number(totals.paidToDate) || 0) * 100) / 100,
            remainingBalance: Math.round((Number(totals.remainingBalance) || 0) * 100) / 100
          } : null,
          schedule: {
            available: false,
            dueAmount: null,
            overdueAmount: null,
            reason: "Installment records do not store contractual due dates or period schedules."
          },
          paymentHistoryAvailable: false,
          paymentHistoryReason: "The current data model stores aggregate paid and remaining balances on each contract, not individual payment events."
        }
      });
    } catch {
      return res.status(500).json({
        success: false,
        message: "Failed to load collections summary"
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