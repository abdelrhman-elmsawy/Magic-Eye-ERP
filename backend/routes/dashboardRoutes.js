const router =
  require("express").Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);

const db =
  require("../db");

const auth =
  require("../middleware/auth");
const { canViewFinancialDetails, canAccessResource } = require("../utils/rolePolicy");
const { requireResource } = require("../middleware/authorizeResource");
const branchContext = require("../middleware/branchContext");
const { buildInventoryHealth } = require("../utils/inventoryHealth");
const { resolvePerformanceRange, percentageChange } = require("../utils/reportingPerformance");
const { toCents, fromCents } = require("../utils/money");
const { getPagination } = require("../utils/pagination");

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
   SALES & PURCHASING PERFORMANCE
========================================== */

router.get(
  "/sales-purchasing-performance",
  auth,
  branchContext,
  requireResource("dashboard"),
  requireResource("sales"),
  requireResource("purchases"),
  (req, res) => {
    try {
      const range = resolvePerformanceRange(req.query);
      const financial = canViewFinancialDetails(req.user.role);

      const aggregate = (table, startDate, endDate) => db.get(
        `
        SELECT
          COUNT(*) AS transactionCount,
          COALESCE(SUM(quantity), 0) AS units,
          COALESCE(SUM(total), 0) AS amount,
          ${table === "sales" ? "COALESCE(SUM(profit), 0)" : "0"} AS profit
        FROM ${table}
        WHERE branch_id = ?
          AND date(created_at, 'localtime') BETWEEN date(?) AND date(?)
        `,
        [req.branchId, startDate, endDate]
      );

      const currentSales = aggregate("sales", range.startDate, range.endDate);
      const previousSales = aggregate("sales", range.previousStartDate, range.previousEndDate);
      const currentPurchases = aggregate("purchases", range.startDate, range.endDate);
      const previousPurchases = aggregate("purchases", range.previousStartDate, range.previousEndDate);

      const trend = db.query(
        `
        SELECT
          date(created_at, 'localtime') AS day,
          COALESCE(SUM(total), 0) AS revenue,
          COALESCE(SUM(quantity), 0) AS units
        FROM sales
        WHERE branch_id = ?
          AND date(created_at, 'localtime') BETWEEN date(?) AND date(?)
        GROUP BY date(created_at, 'localtime')
        ORDER BY day ASC
        `,
        [req.branchId, range.startDate, range.endDate]
      );

      const purchaseTrend = db.query(
        `
        SELECT
          date(created_at, 'localtime') AS day,
          ${financial ? "COALESCE(SUM(total), 0) AS spend," : ""}
          COALESCE(SUM(quantity), 0) AS units
        FROM purchases
        WHERE branch_id = ?
          AND date(created_at, 'localtime') BETWEEN date(?) AND date(?)
        GROUP BY date(created_at, 'localtime')
        ORDER BY day ASC
        `,
        [req.branchId, range.startDate, range.endDate]
      );

      const topProducts = db.query(
        `
        SELECT
          product_name AS name,
          COALESCE(SUM(quantity), 0) AS unitsSold
          ${financial ? ", COALESCE(SUM(total), 0) AS revenue" : ""}
        FROM sales
        WHERE branch_id = ?
          AND date(created_at, 'localtime') BETWEEN date(?) AND date(?)
        GROUP BY product_name
        ORDER BY unitsSold DESC, name COLLATE NOCASE ASC
        LIMIT 5
        `,
        [req.branchId, range.startDate, range.endDate]
      );

      const current = {
        salesCount: Number(currentSales.transactionCount) || 0,
        revenue: Number(currentSales.amount) || 0,
        unitsSold: Number(currentSales.units) || 0,
        purchasesCount: Number(currentPurchases.transactionCount) || 0,
        unitsPurchased: Number(currentPurchases.units) || 0,
        ...(financial ? {
          profit: Number(currentSales.profit) || 0,
          purchaseSpend: Number(currentPurchases.amount) || 0,
          marginPercent: Number(currentSales.amount) > 0
            ? Number(((Number(currentSales.profit) / Number(currentSales.amount)) * 100).toFixed(1))
            : 0,
          netAfterPurchases: (Number(currentSales.amount) || 0) - (Number(currentPurchases.amount) || 0)
        } : {})
      };

      const previous = {
        salesCount: Number(previousSales.transactionCount) || 0,
        revenue: Number(previousSales.amount) || 0,
        unitsSold: Number(previousSales.units) || 0,
        purchasesCount: Number(previousPurchases.transactionCount) || 0,
        unitsPurchased: Number(previousPurchases.units) || 0,
        ...(financial ? {
          profit: Number(previousSales.profit) || 0,
          purchaseSpend: Number(previousPurchases.amount) || 0,
          netAfterPurchases: (Number(previousSales.amount) || 0) - (Number(previousPurchases.amount) || 0)
        } : {})
      };

      const compareKeys = ["salesCount", "revenue", "unitsSold", "purchasesCount", "unitsPurchased"];
      if (financial) compareKeys.push("profit", "purchaseSpend", "netAfterPurchases");

      const changes = Object.fromEntries(
        compareKeys.map((key) => [key, percentageChange(current[key], previous[key])])
      );

      return res.json({
        success: true,
        range,
        current,
        previous,
        changes,
        trend,
        purchaseTrend,
        topProducts
      });
    } catch (error) {
      return res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Failed to load sales and purchasing performance"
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
          data: {
            available: false,
            reason: "This role does not have installment access."
          }
        });
      }

      const validBalance = `
        total IS NOT NULL
        AND paid IS NOT NULL
        AND remaining IS NOT NULL
        AND total >= 0
        AND paid >= 0
        AND remaining >= 0
        AND CAST(ROUND(total * 100) AS INTEGER) =
            CAST(ROUND(paid * 100) AS INTEGER) +
            CAST(ROUND(remaining * 100) AS INTEGER)
      `;
      const totals = db.get(`
        SELECT
          COUNT(*) AS totalContracts,
          SUM(CASE WHEN remaining > 0 AND ${validBalance} THEN 1 ELSE 0 END) AS activeContracts,
          SUM(CASE WHEN remaining = 0 AND ${validBalance} THEN 1 ELSE 0 END) AS settledContracts,
          SUM(CASE
            WHEN total IS NULL
              OR paid IS NULL
              OR remaining IS NULL
              OR total < 0
              OR paid < 0
              OR remaining < 0
              OR CAST(ROUND(total * 100) AS INTEGER) <>
                 CAST(ROUND(paid * 100) AS INTEGER) + CAST(ROUND(remaining * 100) AS INTEGER)
            THEN 1 ELSE 0
          END) AS inconsistentContracts,
          COALESCE(SUM(CASE WHEN ${validBalance} THEN paid ELSE 0 END), 0) AS paidToDate,
          COALESCE(SUM(CASE WHEN ${validBalance} THEN remaining ELSE 0 END), 0) AS remainingBalance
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

/* ==========================================
   REORDER REPORT — SUPPLIER & LATEST PURCHASE HISTORY
========================================== */

function safeMoneyValue(value) {
  if (value === null || value === undefined || value === "") return null;
  try {
    const cents = toCents(value);
    return cents >= 0 ? fromCents(cents) : null;
  } catch {
    return null;
  }
}

router.get(
  "/reorder-report",
  auth,
  branchContext,
  requireResource("dashboard"),
  requireResource("products"),
  (req, res) => {
    try {
      const q = String(req.query.q || "").trim();
      const { page, limit, offset } = getPagination(req.query, { maxLimit: 100, defaultLimit: 50 });
      const financialDetails = canViewFinancialDetails(req.user.role);

      let where = "WHERE p.branch_id = ? AND p.quantity <= p.min_quantity";
      const params = [req.branchId];
      if (q) {
        where += " AND (p.name LIKE ? OR p.barcode LIKE ? OR p.category LIKE ?)";
        params.push(`%${q}%`, `%${q}%`, `%${q}%`);
      }

      const latestPurchaseJoin = `
        LEFT JOIN purchases pu
          ON pu.id = (
            SELECT MAX(pu2.id)
            FROM purchases pu2
            WHERE pu2.branch_id = p.branch_id
              AND (
                pu2.product_id = p.id
                OR (
                  pu2.product_id IS NULL
                  AND trim(pu2.product_name) COLLATE NOCASE = trim(p.name) COLLATE NOCASE
                )
              )
          )
        LEFT JOIN suppliers s
          ON s.id = pu.supplier_id AND s.branch_id = p.branch_id
      `;

      const summaryRow = db.get(
        `SELECT
           COUNT(*) AS totalCandidates,
           SUM(CASE WHEN pu.id IS NOT NULL THEN 1 ELSE 0 END) AS withSupplierHistory
         FROM products p
         ${latestPurchaseJoin}
         ${where}`,
        params
      );
      const totalCandidates = Number(summaryRow?.totalCandidates || 0);
      const withSupplierHistory = Number(summaryRow?.withSupplierHistory || 0);

      const rows = db.query(
        `SELECT
           p.id,
           p.name,
           p.barcode,
           p.category,
           p.quantity,
           p.min_quantity,
           pu.id AS last_purchase_id,
           pu.supplier_id AS last_supplier_id,
           COALESCE(NULLIF(trim(s.name), ''), NULLIF(trim(pu.supplier_name), '')) AS last_supplier_name,
           pu.unit_price AS last_unit_price,
           pu.quantity AS last_purchase_quantity,
           date(pu.created_at, 'localtime') AS last_purchase_date
         FROM products p
         ${latestPurchaseJoin}
         ${where}
         ORDER BY
           CASE WHEN p.quantity <= 0 THEN 0 ELSE 1 END ASC,
           (p.min_quantity - p.quantity) DESC,
           p.name COLLATE NOCASE ASC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      const data = rows.map((row) => {
        const quantity = Number(row.quantity || 0);
        const minQuantity = Math.max(0, Number(row.min_quantity || 0));
        const shortfall = Math.max(0, Math.round((minQuantity - quantity) * 1000) / 1000);
        const hasPurchaseHistory = row.last_purchase_id !== null && row.last_purchase_id !== undefined;

        const item = {
          id: Number(row.id),
          name: String(row.name || ""),
          barcode: row.barcode || "",
          category: row.category || "",
          quantity,
          minQuantity,
          shortfall,
          lastSupplierId: hasPurchaseHistory && row.last_supplier_id ? Number(row.last_supplier_id) : null,
          lastSupplierName: hasPurchaseHistory ? (row.last_supplier_name || null) : null,
          lastPurchaseDate: hasPurchaseHistory ? (row.last_purchase_date || null) : null,
          lastPurchaseQuantity: hasPurchaseHistory && row.last_purchase_quantity !== null
            ? Number(row.last_purchase_quantity)
            : null
        };

        if (financialDetails) {
          const lastPurchasePrice = hasPurchaseHistory ? safeMoneyValue(row.last_unit_price) : null;
          const estimatedReorderCost = lastPurchasePrice !== null && shortfall > 0
            ? fromCents(Math.round(toCents(lastPurchasePrice) * shortfall))
            : null;
          item.lastPurchasePrice = lastPurchasePrice;
          item.estimatedReorderCost = estimatedReorderCost;
        }

        return item;
      });

      return res.json({
        success: true,
        data,
        summary: {
          totalCandidates,
          withSupplierHistory,
          withoutSupplierHistory: Math.max(0, totalCandidates - withSupplierHistory),
          financialDetailsVisible: financialDetails
        },
        pagination: { page, limit, total: totalCandidates }
      });
    } catch (error) {
      console.error("Reorder report query failed:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to load reorder report"
      });
    }
  }
);

module.exports =
  router;