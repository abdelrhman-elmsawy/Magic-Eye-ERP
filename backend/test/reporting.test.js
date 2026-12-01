const test = require("node:test");
const assert = require("node:assert/strict");

const helpersPromise = import("../../shared/reporting.mjs");

test("report date presets use local calendar days and inclusive bounds", async () => {
  const { getPresetDateRange } = await helpersPromise;
  const now = new Date(2026, 11, 1, 23, 45, 0);

  assert.deepEqual(getPresetDateRange("today", now), {
    startDate: "2026-12-01",
    endDate: "2026-12-01"
  });
  assert.deepEqual(getPresetDateRange("last7", now), {
    startDate: "2026-11-25",
    endDate: "2026-12-01"
  });
  assert.deepEqual(getPresetDateRange("last30", now), {
    startDate: "2026-11-02",
    endDate: "2026-12-01"
  });
  assert.deepEqual(getPresetDateRange("month", now), {
    startDate: "2026-12-01",
    endDate: "2026-12-01"
  });
});

test("date filtering handles inclusive ranges and invalid/reversed dates", async () => {
  const { filterRowsByDateRange } = await helpersPromise;
  const rows = [
    { created_at: "2026-11-30 23:59:59", id: 1 },
    { created_at: "2026-12-01 08:00:00", id: 2 },
    { created_at: "invalid", id: 3 }
  ];

  assert.deepEqual(
    filterRowsByDateRange(rows, "2026-11-30", "2026-12-01").map((row) => row.id),
    [1, 2]
  );
  assert.deepEqual(filterRowsByDateRange(rows, "2026-12-02", "2026-12-01"), []);
  assert.deepEqual(filterRowsByDateRange(rows, "", ""), rows);
});

test("daily sales trend is derived from source rows and fills missing days with zero", async () => {
  const { buildDailySalesTrend } = await helpersPromise;
  const trend = buildDailySalesTrend(
    [
      { created_at: "2026-11-30 10:00:00", total: 25 },
      { created_at: "2026-11-30 12:00:00", total: 15 },
      { created_at: "2026-12-01 09:00:00", total: 40 }
    ],
    3,
    new Date(2026, 11, 1, 15, 0, 0)
  );

  assert.deepEqual(trend, [
    { date: "2026-11-29", total: 0 },
    { date: "2026-11-30", total: 40 },
    { date: "2026-12-01", total: 40 }
  ]);
});

test("report CSV quotes and escapes cells and neutralizes formula text", async () => {
  const { buildReportCsv } = await helpersPromise;
  const csv = buildReportCsv(
    [
      { product_name: '=HYPERLINK("https://example.invalid")', quantity: 2, total: -5, profit: 3 },
      { product_name: 'Acme "North"', quantity: 1, total: 10, profit: 4 }
    ],
    true
  );

  assert.equal(
    csv,
    '"Product","Qty","Total","Profit"\r\n"\'=HYPERLINK(""https://example.invalid"")","2","-5","3"\r\n"Acme ""North""","1","10","4"'
  );

  const staffCsv = buildReportCsv(
    [{ product_name: "Item", quantity: 1, total: 10, profit: 9 }],
    false
  );
  assert.equal(staffCsv.includes("Profit"), false);
  assert.equal(staffCsv.includes('"9"'), false);
});
