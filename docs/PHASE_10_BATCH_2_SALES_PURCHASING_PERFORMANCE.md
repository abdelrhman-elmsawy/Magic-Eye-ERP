# Phase 10 — Batch 2: Sales and Purchasing Performance

**Status:** Merged to `main` through PR #27 on 2026-12-01. Backend tests, frontend interaction tests, production build, dependency audits, CodeQL, and Windows installer/portable CI passed before merge.

## Goal

Replace report-page calculations over the currently loaded/paginated transaction arrays with branch-scoped database aggregates for the selected period, and compare those results with the immediately preceding period of equal length.

## API

`GET /api/reports/sales-purchasing-performance?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`

- Requires authentication, server-resolved branch context, and Dashboard, Sales, and Purchases resource access.
- Both date parameters must be supplied together. If omitted, the API defaults to the trailing 30 calendar days including the local current date.
- Calendar dates are validated strictly; reversed, incomplete, malformed, and ranges longer than 366 days return HTTP 400.
- The previous period is the same number of calendar days immediately before the selected period.
- All sales and purchase queries filter by the server-resolved `branch_id` and compare local calendar dates using SQLite's existing `localtime` convention.
- Returns current and previous sales/purchase counts and units, sales revenue, comparison percentages, daily sales and purchasing trends, and the five highest-volume products.
- Financial-detail roles additionally receive profit, purchase spend, gross margin percentage, sales-less-purchases net flow, product revenue, and purchase-spend trend values. These fields are omitted—not merely hidden in the UI—for roles without financial-detail permission. Purchase trend units remain available to report-authorized roles.
- A zero previous-period value yields a null percentage when the current value is non-zero, rather than an infinite or misleading percentage.

## Report page

- Fetches complete aggregate totals for Today, This Month, Last 7 Days, Last 30 Days, and valid Custom Range selections.
- Displays period-over-period comparisons and the database-backed sales and purchasing trends.
- Retains the existing loaded transaction table and CSV export; these remain based on the transaction rows passed to the page, rather than claiming to be an unbounded export of every matching record.
- The existing All Time selection retains the local loaded-row calculation because the performance endpoint intentionally caps a single comparison window at 366 days.
- If the aggregate endpoint fails, the page shows an explicit status and falls back to the locally loaded rows; it does not present partial local totals as complete period totals without that status.

## Accounting interpretation

- `profit` is the sum of the sale-row profit values already recorded by the ERP.
- `purchaseSpend` is the sum of recorded purchase totals, not necessarily cash paid during the period.
- `netAfterPurchases` is defined as sales revenue minus recorded purchase totals for the selected period. It is a simple sales-less-purchases operating indicator, **not** accounting net profit, cash collected, or a cash-flow statement. The UI retains the existing "Net Flow" label, and the calculation must not be described as statutory profit.
- Gross margin percentage is recorded sales profit divided by recorded sales revenue, when revenue is positive.

## Tests

`backend/test/reportingPerformance.test.js` covers:
- Equal-length current/previous period boundaries.
- Sales, purchase, unit, revenue, profit and comparison totals.
- Branch isolation.
- Omission of financial fields and product revenue for staff.
- Empty-period zero totals and stable zero comparisons.
- Rejection of malformed, reversed, incomplete, and oversized date ranges.

## Acceptance gate

- [x] Backend test suite passes.
- [x] Electron frontend interaction tests pass.
- [x] Production frontend build passes.
- [x] Dependency audit and CodeQL gates pass.
- [x] Windows installer and portable build complete.
- [x] Review SQL branch scope, permission projections, date boundaries, and fallback behavior.
- [x] Review and merge PR only after CI evidence is green.
