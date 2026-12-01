"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildInventoryHealth,
  classifyInventoryProduct
} = require("../utils/inventoryHealth");

test("inventory health uses mutually exclusive, source-backed status rules", () => {
  const result = buildInventoryHealth([
    { id: 1, name: "Zero", quantity: 0, min_quantity: 2, sales_qty_30: 3, sales_qty_90: 8, last_sold_date: "2026-11-25" },
    { id: 2, name: "Low", quantity: 2, min_quantity: 3, sales_qty_30: 4, sales_qty_90: 10, last_sold_date: "2026-11-29" },
    { id: 3, name: "Overstock", quantity: 100, min_quantity: 2, sales_qty_30: 30, sales_qty_90: 65, last_sold_date: "2026-11-30" },
    { id: 4, name: "Healthy", quantity: 20, min_quantity: 2, sales_qty_30: 30, sales_qty_90: 80, last_sold_date: "2026-11-30" },
    { id: 5, name: "Slow", quantity: 12, min_quantity: 2, sales_qty_30: 0, sales_qty_90: 5, last_sold_date: "2026-10-10" },
    { id: 6, name: "No history", quantity: 18, min_quantity: 2, sales_qty_30: 0, sales_qty_90: 0, last_sold_date: null }
  ], "2026-12-01");

  assert.deepEqual(result.summary, {
    totalProducts: 6,
    totalUnits: 152,
    zeroStockProducts: 1,
    lowStockProducts: 1,
    overstockProducts: 1,
    slowMovingProducts: 1
  });
  assert.deepEqual(
    result.items.map((item) => [item.name, item.status]),
    [
      ["Zero", "zero_stock"],
      ["Low", "low_stock"],
      ["Overstock", "overstock"],
      ["Slow", "slow_moving"]
    ]
  );
  assert.equal(result.items.find((item) => item.name === "Overstock").stockCoverageDays, 100);
  assert.equal(result.items.find((item) => item.name === "Slow").daysSinceLastSale, 52);
  assert.equal(result.items.some((item) => item.name === "No history"), false);
});

test("low-stock threshold is the configured minimum, and zero stock is separate", () => {
  assert.equal(
    classifyInventoryProduct(
      { id: 1, name: "At minimum", quantity: 3, min_quantity: 3 },
      "2026-12-01"
    ).status,
    "low_stock"
  );
  assert.equal(
    classifyInventoryProduct(
      { id: 2, name: "Below zero", quantity: -1, min_quantity: 3 },
      "2026-12-01"
    ).status,
    "zero_stock"
  );
  assert.equal(
    classifyInventoryProduct(
      { id: 3, name: "No configured minimum", quantity: 1, min_quantity: 0 },
      "2026-12-01"
    ).status,
    null
  );
});

test("overstock requires a positive 30-day sales rate and more than 60 days of cover", () => {
  const exactlySixty = classifyInventoryProduct(
    { id: 1, name: "Sixty days", quantity: 60, min_quantity: 1, sales_qty_30: 30 },
    "2026-12-01"
  );
  const aboveSixty = classifyInventoryProduct(
    { id: 2, name: "Above sixty", quantity: 61, min_quantity: 1, sales_qty_30: 30 },
    "2026-12-01"
  );
  const neverSold = classifyInventoryProduct(
    { id: 3, name: "Never sold", quantity: 500, min_quantity: 1, sales_qty_30: 0 },
    "2026-12-01"
  );

  assert.equal(exactlySixty.status, null);
  assert.equal(aboveSixty.status, "overstock");
  assert.equal(neverSold.status, null);
});

test("slow-moving requires a known last sale at least 30 days ago", () => {
  assert.equal(
    classifyInventoryProduct(
      { id: 1, name: "Thirty days", quantity: 5, min_quantity: 1, last_sold_date: "2026-11-01" },
      "2026-12-01"
    ).status,
    "slow_moving"
  );
  assert.equal(
    classifyInventoryProduct(
      { id: 2, name: "Recent sale", quantity: 5, min_quantity: 1, last_sold_date: "2026-11-20" },
      "2026-12-01"
    ).status,
    null
  );
  assert.equal(
    classifyInventoryProduct(
      { id: 3, name: "No history", quantity: 5, min_quantity: 1 },
      "2026-12-01"
    ).status,
    null
  );
});

test("invalid and future last-sale dates do not create slow-moving alerts", () => {
  assert.equal(
    classifyInventoryProduct(
      { id: 1, name: "Invalid", quantity: 5, min_quantity: 1, last_sold_date: "not-a-date" },
      "2026-12-01"
    ).status,
    null
  );
  assert.equal(
    classifyInventoryProduct(
      { id: 2, name: "Future", quantity: 5, min_quantity: 1, last_sold_date: "2026-12-05" },
      "2026-12-01"
    ).status,
    null
  );
});
