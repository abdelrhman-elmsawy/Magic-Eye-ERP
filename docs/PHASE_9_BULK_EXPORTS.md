# Phase 9 — Permission-aware selected-record export

## User problem

Users handling larger Products, Customers, and Suppliers lists need a way to export only a chosen subset without exporting the entire current list or manually copying rows.

## Behavior

- Select individual rows or all rows on the current page, with Arabic RTL-aware labels.
- Keep selections while moving between pages in the same list context.
- Export only selected records to a UTF-8 CSV file with a BOM for spreadsheet compatibility.
- Clear the selection manually or automatically when the search query, authenticated user, or active branch changes.
- Do not provide bulk delete, stock mutation, customer-history linking, or other business-data mutations in this batch.

## Permission and data boundaries

- The selection/export toolbar is rendered only when the current role has resource access to the relevant module.
- Product export includes name, barcode, selling price, and quantity; it never includes cost price.
- Customer export includes name, phone, and address; it omits order counts and sales totals.
- Supplier export includes name, phone, and company; it omits purchase counts and purchase totals.
- CSV text cells are quoted and text values beginning with spreadsheet formula prefixes are prefixed to prevent formula execution.
- Selection is in-memory only. There is no API endpoint, database migration, persistent browser storage, or server-side mutation.

## Verification

Automated Node tests cover stable ID matching, source-order preservation, CSV quoting/escaping, empty cells, formula-prefix neutralization, and preservation of numeric values. CI runs the existing backend test suite, frontend production build, dependency audits, Windows packaging, and CodeQL.

Manual desktop verification remains necessary for export behavior, page-spanning selection, role visibility, branch/user switching, and Arabic RTL/English LTR.
