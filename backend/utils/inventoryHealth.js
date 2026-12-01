"use strict";

const DAY_MS = 24 * 60 * 60 * 1000;
const OVERSTOCK_COVERAGE_DAYS = 60;
const SLOW_MOVING_NO_SALE_DAYS = 30;

function finiteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function dateKey(value) {
  if (!value) return "";
  const match = String(value).match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : "";
}

function daysBetween(fromDate, toDate) {
  const from = dateKey(fromDate);
  const to = dateKey(toDate);
  if (!from || !to) return null;

  const fromTime = Date.parse(from + "T00:00:00Z");
  const toTime = Date.parse(to + "T00:00:00Z");
  if (!Number.isFinite(fromTime) || !Number.isFinite(toTime)) return null;

  return Math.floor((toTime - fromTime) / DAY_MS);
}

function classifyInventoryProduct(row, asOfDate) {
  const quantity = finiteNumber(row.quantity);
  const minQuantity = Math.max(0, finiteNumber(row.min_quantity));
  const unitsSold30 = Math.max(0, finiteNumber(row.sales_qty_30));
  const unitsSold90 = Math.max(0, finiteNumber(row.sales_qty_90));
  const lastSoldDate = dateKey(row.last_sold_date);
  const daysSinceLastSale = lastSoldDate ? daysBetween(lastSoldDate, asOfDate) : null;
  const averageDailySales30 = unitsSold30 / 30;
  const stockCoverageDays = averageDailySales30 > 0
    ? quantity / averageDailySales30
    : null;

  let status = null;
  if (quantity <= 0) {
    status = "zero_stock";
  } else if (minQuantity > 0 && quantity <= minQuantity) {
    status = "low_stock";
  } else if (
    stockCoverageDays !== null &&
    stockCoverageDays > OVERSTOCK_COVERAGE_DAYS
  ) {
    status = "overstock";
  } else if (
    daysSinceLastSale !== null &&
    daysSinceLastSale >= SLOW_MOVING_NO_SALE_DAYS
  ) {
    status = "slow_moving";
  }

  return {
    id: Number(row.id),
    name: String(row.name || ""),
    barcode: row.barcode || "",
    quantity,
    minQuantity,
    unitsSold30,
    unitsSold90,
    lastSoldDate: lastSoldDate || null,
    daysSinceLastSale,
    stockCoverageDays: stockCoverageDays === null
      ? null
      : Math.round(stockCoverageDays * 10) / 10,
    status
  };
}

/**
 * Produces explainable inventory signals without inventing stock targets:
 * - zero_stock: on-hand quantity <= 0
 * - low_stock: positive on-hand quantity <= the product's configured minimum
 * - overstock: more than 60 days of cover at the trailing 30-day sales rate
 * - slow_moving: positive on-hand quantity and no recorded sale for at least 30 days
 *
 * Products with no sales history are not labelled slow-moving; there is not
 * enough evidence to distinguish a new item from a product that never moved.
 */
function buildInventoryHealth(rows, asOfDate = new Date().toISOString().slice(0, 10)) {
  const products = (Array.isArray(rows) ? rows : [])
    .map((row) => classifyInventoryProduct(row, asOfDate));

  const counts = {
    zeroStock: 0,
    lowStock: 0,
    overstock: 0,
    slowMoving: 0
  };
  const statusKeys = {
    zero_stock: "zeroStock",
    low_stock: "lowStock",
    overstock: "overstock",
    slow_moving: "slowMoving"
  };

  let totalUnits = 0;
  for (const product of products) {
    totalUnits += product.quantity;
    const key = statusKeys[product.status];
    if (key) counts[key] += 1;
  }

  const priority = {
    zero_stock: 0,
    low_stock: 1,
    overstock: 2,
    slow_moving: 3
  };
  const items = products
    .filter((product) => product.status)
    .sort((a, b) => {
      const priorityDifference = priority[a.status] - priority[b.status];
      if (priorityDifference) return priorityDifference;
      if (a.status === "overstock") {
        return (b.stockCoverageDays || 0) - (a.stockCoverageDays || 0);
      }
      if (a.status === "slow_moving") {
        return (b.daysSinceLastSale || 0) - (a.daysSinceLastSale || 0);
      }
      return a.quantity - b.quantity;
    })
    .slice(0, 50);

  return {
    asOfDate: dateKey(asOfDate),
    rules: {
      salesWindowDays: 30,
      overstockCoverageDays: OVERSTOCK_COVERAGE_DAYS,
      slowMovingNoSaleDays: SLOW_MOVING_NO_SALE_DAYS
    },
    summary: {
      totalProducts: products.length,
      totalUnits: Math.round(totalUnits * 1000) / 1000,
      zeroStockProducts: counts.zeroStock,
      lowStockProducts: counts.lowStock,
      overstockProducts: counts.overstock,
      slowMovingProducts: counts.slowMoving
    },
    items
  };
}

module.exports = {
  OVERSTOCK_COVERAGE_DAYS,
  SLOW_MOVING_NO_SALE_DAYS,
  classifyInventoryProduct,
  buildInventoryHealth
};
