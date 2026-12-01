# Phase 9 — Report presets, trustworthy trends, and export quality

## User problem

The Reports screen offered only Today, This Month, and All Time. Its revenue chart used generated placeholder values rather than transaction data, and CSV export did not include a UTF-8 BOM or neutralize spreadsheet formula text. Printing also showed only the first ten rows of the sales table.

## Behavior

- Provide Today, This Month, Last 7 Days, Last 30 Days, Custom Range, and All Time date presets.
- Apply the same inclusive local-calendar date bounds to sales and purchase data used by report KPIs and top-product summaries.
- Derive the seven-day revenue trend from actual sales rows and fill missing dates with zero.
- Export every row in the selected report period, with quoted CSV cells, formula-prefix neutralization for text, CRLF rows, and a UTF-8 BOM.
- Keep the existing role-based financial projection: staff exports do not include Profit.
- Print the complete filtered sales table, hide the report toolbar, and use print-friendly page/table styling.

## Data and security boundaries

- No new API endpoint, database migration, or persisted user data is introduced.
- The report continues to use the branch- and role-scoped data already supplied by the existing application.
- Financial columns remain conditional on the existing financial-visibility policy.
- Numeric values are not rewritten as formula-safe text; formula neutralization applies only to string cells.

## Automated verification

The new Node regression suite covers local date presets, inclusive and reversed date filtering, real daily trend aggregation, CSV quoting/escaping, formula neutralization, and omission of financial columns for staff.

## Manual verification still required

- Verify each preset and custom date range in Windows/Electron.
- Compare trend totals and report totals with source sales for a known branch/date range.
- Verify staff/admin CSV column differences.
- Verify print preview, pagination, RTL Arabic, and LTR English.
