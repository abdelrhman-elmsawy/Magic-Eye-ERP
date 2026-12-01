"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveComparisonPeriods } = require("../utils/periodComparison");

test("default comparison uses the last 30 local calendar days and the preceding 30 days", () => {
  assert.deepEqual(resolveComparisonPeriods({}, "2026-12-01"), {
    days: 30,
    current: { startDate: "2026-11-02", endDate: "2026-12-01" },
    previous: { startDate: "2026-10-03", endDate: "2026-11-01" }
  });
});

test("custom comparison dates are inclusive and previous period has equal length", () => {
  assert.deepEqual(resolveComparisonPeriods({
    startDate: "2026-11-28",
    endDate: "2026-12-01"
  }, "2026-12-01"), {
    days: 4,
    current: { startDate: "2026-11-28", endDate: "2026-12-01" },
    previous: { startDate: "2026-11-24", endDate: "2026-11-27" }
  });
});

test("rejects partial, invalid, reversed, future, and oversized periods", () => {
  for (const input of [
    { startDate: "2026-11-01" },
    { startDate: "2026-02-30", endDate: "2026-03-01" },
    { startDate: "2026-12-01", endDate: "2026-11-30" },
    { startDate: "2026-12-01", endDate: "2026-12-02" },
    { startDate: "2025-11-30", endDate: "2026-12-01" }
  ]) {
    assert.throws(
      () => resolveComparisonPeriods(input, "2026-12-01"),
      (error) => error.status === 400
    );
  }
});
