# Phase 9 — Windows/Electron manual verification checklist

Run this checklist on a disposable test installation and a synthetic database. Never use the live production database for destructive or exploratory verification.

Record the application version, Windows version, test role, active branch, language, date/time zone, and pass/fail result for each section.

## A. Saved searches (PR #20)

- [ ] Save a search in Products, apply it, update it under the same name, and delete it.
- [ ] Repeat for Customers and Suppliers.
- [ ] Confirm the eight-search limit and that a failed localStorage write does not break normal search.
- [ ] Sign out and sign in as another user; confirm saved searches are isolated.
- [ ] Switch active branch where permitted; confirm saved searches are isolated by branch.
- [ ] Verify Arabic RTL and English LTR, including long names and narrow desktop widths.

## B. Selected CSV exports (PR #21)

- [ ] Select individual rows and select all rows on the current page.
- [ ] Select rows across multiple pages, export, and confirm only selected rows are present.
- [ ] Clear selection manually and after a successful export.
- [ ] Change search, authenticated user/role, and active branch; confirm stale selections are cleared.
- [ ] Confirm controls are absent for roles without resource access.
- [ ] Inspect Product CSV: name, barcode, selling price, quantity only; no cost price.
- [ ] Inspect Customer CSV: name, phone, address only; no sales totals or order statistics.
- [ ] Inspect Supplier CSV: name, phone, company only; no purchase totals or order statistics.
- [ ] Open CSV files in Excel and confirm formula-like text is displayed as text, not executed.
- [ ] Verify Arabic RTL and English LTR.

## C. Reports (reporting-quality PR)

- [ ] Verify Today, This Month, Last 7 Days, Last 30 Days, Custom Range, and All Time.
- [ ] Test a range spanning a month boundary and a range where start date is after end date.
- [ ] Reconcile the seven-day chart with the sum of source sales for each displayed local calendar day.
- [ ] Reconcile report totals with source sales and purchases for the selected period.
- [ ] Export CSV and verify UTF-8 Arabic text, all filtered rows, formula safety, and column headings.
- [ ] Test as staff and as an authorized financial role; confirm Profit is omitted for staff.
- [ ] Open Print Preview and confirm toolbar controls are hidden and the complete filtered table is printed.
- [ ] Verify Arabic RTL and English LTR and repeat at a narrow desktop window width.

## D. Cross-cutting regression checks

- [ ] Switch branches and confirm all report/list data remains scoped to the active server-resolved branch.
- [ ] Switch users and confirm no previous user's selection or saved-view state leaks.
- [ ] Confirm no workflow mutates stock, sales, purchases, customers, suppliers, or installment records during search/export/print.
- [ ] Check renderer console and backend logs for errors.
- [ ] Restart the packaged application and confirm existing database contents remain intact.

## Result log

| Section | Result | Build/version | Notes |
|---|---|---|---|
| Saved searches | Not run | | |
| Selected exports | Not run | | |
| Reports | Not run | | |
| Cross-cutting | Not run | | |

Do not mark Phase 9 complete until the applicable checks have been executed and the results recorded.
