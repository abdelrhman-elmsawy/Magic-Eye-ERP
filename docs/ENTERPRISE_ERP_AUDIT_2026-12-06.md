# Enterprise ERP Expansion — Repository Audit
**Audit date:** 2026-12-06  
**Audited ref:** `feature/enterprise-erp-expansion`  
**Audited commit:** `5876e1324f3e6c2f3470ae54bc97b3640f216b22`  
**Baseline:** `main` at the same commit when this branch was created  
**Scope:** source-level review of database schema/migrations, Express routes, service layer, branch isolation, transactional workflows, money handling, installment history, reporting, and existing tests.

> This is a source-level audit, not a claim that the full desktop acceptance runbook or every workflow has been executed on a real Windows installation. Items marked **Unverified** require runtime/desktop evidence.

## 1. Executive summary

Magic Eye ERP 6.0.1 is a functioning desktop-oriented operational ERP foundation built with React 18/Vite, Express 4, SQLite/better-sqlite3, Socket.IO, and Electron. The current code has meaningful foundations for authentication/authorization, branch-scoped operations, products, sales, purchases, customers, suppliers, installments, dashboards/reports, audit-style logs, backups, and Windows packaging.

It is **not yet a complete accounting ERP**. The inspected schema and routes do not implement a double-entry accounting subsystem (chart of accounts, journal entries/lines, posting engine, general ledger, trial balance, financial statements, fiscal periods, or accounting close). Operational sales/purchase totals and installment payment history must not be represented as a general ledger.

The most important architecture gaps to resolve before adding accounting are:
1. Product name and barcode uniqueness are global database constraints, despite product records being branch-scoped.
2. Sales and purchase reversal endpoints physically delete the original operational documents after compensating stock/price changes; this is not an immutable financial document/reversal model.
3. Inventory is currently a product-level quantity balance with purchase/sale adjustments, not a stock-movement ledger with warehouse/bin, costing, lot/serial, or count documents.
4. Monetary columns are persisted as SQLite REAL values. A cents conversion utility is used in selected workflows, but the schema is not consistently integer-minor-unit based.
5. Installment payment entries are append-only and protected from update/delete, but the contract has no explicit due-date schedule; `months` is used as a divisor for a default payment amount, not as evidence of dated installments.

## 2. Evidence-based feature matrix

| Domain | Status | Evidence / qualification |
|---|---|---|
| Authentication and session controls | Implemented foundation | Auth routes/middleware, JWT checks, token version, role registry and related tests exist. Full threat-model/desktop review remains separate. |
| Users, roles and permissions | Implemented foundation | User routes, shared role policy, authorization middleware and role/access tests exist. |
| Branch registry and operational isolation | Implemented foundation | Branch migration, branch context, branch-scoped queries, relationship guards, branch socket and isolation tests exist. |
| Products / basic stock | Implemented, limited | Product CRUD, barcode lookup, stock adjustment, min-stock fields and inventory-health tests exist. |
| Sales / POS transaction | Implemented, limited | Sale transaction decrements stock and inserts sale in one IMMEDIATE transaction; tests cover atomic rollback and branch scope. |
| Purchase receiving | Implemented, limited | Purchase transaction updates/creates product stock and price snapshots; tests cover rollback and guarded reversal. |
| Customers / suppliers | Implemented, limited | CRUD, branch-scoped profiles and history views exist. These are not full receivables/payables subledgers. |
| Installment contracts and collections | Partial | Contract balance and append-only payment history exist; no dated contractual schedule, due/overdue lifecycle, fees, or accounting posting was found in the inspected model. |
| Dashboards and operational reports | Implemented, limited | Sales, profit, purchasing, inventory and summary aggregations exist. These are operational reports, not double-entry financial statements. |
| Activity logging | Partial | `logs` and route-level activity logging exist, but logging helpers often intentionally swallow failures; this is not a tamper-evident audit journal. |
| Backup foundation | Implemented foundation | SQLite backup API and owner-only backup endpoints exist. Actual restore/recovery rehearsal remains unverified. |
| Desktop / Windows packaging | Implemented foundation; acceptance unverified | Electron Builder targets NSIS and portable; package verification and CI tests exist. Real Windows install/upgrade/printer/accessibility acceptance remains in the desktop runbook. |
| General ledger / chart of accounts | Missing in inspected schema/routes | No accounts, journal headers/lines, posting engine, ledger, or trial balance tables/routes found in the audited tree. |
| Cash and bank / treasury / checks | Missing in inspected schema/routes | No dedicated cash/bank accounts, receipts/payments, bank reconciliation, or cheque register found. |
| Fixed assets / depreciation | Missing in inspected schema/routes | No asset register or depreciation schedule found. |
| Tax configuration and tax reports | Missing in inspected schema/routes | No tax-code/rate/period model or tax posting/reporting routes found. |
| Manufacturing / BOM / production | Missing in inspected schema/routes | No BOM, routing, work-order, or production-consumption model found. |
| Advanced warehouses / stock valuation | Missing in inspected schema/routes | No warehouse/bin, stock movement document ledger, lot/serial, or valuation layer found. |

## 3. Detailed findings

### F-01 — Product uniqueness conflicts with branch-level product ownership
**Severity: High — data-model/functional issue**

The base `products` table declares `name TEXT UNIQUE NOT NULL` and `barcode TEXT UNIQUE`. At the same time, product queries and writes scope records by `branch_id`, and the branch foundation explicitly supports multiple branches. Consequently, two branches cannot independently create the same product name or barcode even though their stock and product records are otherwise branch-scoped.

**Required direction:** inspect existing duplicate values and legacy database layouts, then design a safe migration to branch-scoped unique indexes (case-insensitive name per branch and barcode per branch, with a deliberate policy for NULL/empty barcodes). SQLite table rebuild/constraint removal must be planned with backup, foreign-key, trigger, and rollback coverage. Do not apply this migration to any live database during audit.

### F-02 — Sales and purchase deletion are destructive reversals
**Severity: High — accounting/audit readiness**

- `DELETE /sales/:id` restores stock in a transaction and then deletes the sales row.
- `DELETE /purchases/:id` checks price snapshots, dependent sales and later purchases, adjusts stock/prices, then deletes the purchase row.
- Existing tests explicitly assert that the original sale/purchase row no longer exists after successful deletion.

These safeguards are useful for operational consistency, but a complete accounting system needs preserved source documents and linked reversal/cancellation records. A log message is not a substitute for an immutable document trail.

**Required direction:** introduce document status and reversal references (or append-only stock/accounting events) while preserving legacy rows. Define permissions, reason codes, idempotency, and transaction boundaries. Keep the current endpoint behavior compatible until a migration and UI workflow are approved.

### F-03 — Inventory is a balance, not a movement ledger
**Severity: High — capability gap**

The inspected product model stores `quantity` on `products`. Sales and purchases adjust this field directly. There are no inspected stock movement headers/lines, warehouse/bin balances, transfer/count/adjustment documents, lot/serial tracking, or costing layers.

**Required direction:** add an inventory movement domain (receipts, issues, transfers, adjustments, counts, reversals) with source-document links, branch/warehouse scope, immutable posting, and a reconciliation process. Decide costing policy (e.g. weighted average/FIFO) before adding inventory valuation reports.

### F-04 — Money utility is stronger than the persistence model
**Severity: High — financial integrity design risk**

`backend/utils/money.js` converts values to integer cents for calculations. Installment payments use `toCents/fromCents` and consistency checks. However, core schema monetary fields such as product price/cost, sales total/profit, purchase unit price/total, installment total/paid/remaining, and payment amounts are declared as SQLite REAL. Purchase and sales flows also store rounded numeric values back into REAL columns.

This does not prove that every current calculation is wrong; it means precision and rounding guarantees are not enforced uniformly by the database schema.

**Required direction:** inventory all monetary read/write paths, currency/precision assumptions, legacy values, exports, and SQL aggregates. Then choose a consistent representation (integer minor units or a rigorously specified decimal strategy), migration plan, compatibility adapter, and reconciliation tests. Do not perform a blind REAL-to-INTEGER conversion.

### F-05 — Installment history is append-only, but no dated schedule exists
**Severity: Medium/High — feature gap**

The `installment_payments` table has immutable update/delete triggers. Payment creation and balance update are transactional. Payment history exposes recorded totals and flags mismatches between the contract balance and recorded entries. New contracts can record an opening payment.

However, `installments` stores `months` and a balance, not due dates or individual scheduled periods. When no amount is supplied, the payment helper divides the current remaining balance by the number of months; this is not a contractual installment calendar and cannot reliably establish due/overdue status.

**Required direction:** create explicit schedule rows with due date, principal/fees, status, paid amount, and allocation links; support partial/early/late payments and rescheduling with an audit trail. Reconcile historical contracts without inventing due dates.

### F-06 — Operational reporting is not statutory/ledger accounting
**Severity: High — scope boundary**

Dashboard and reporting routes aggregate sales, purchase totals, product stock, and recorded sales profit. No general journal or ledger posting layer was found. In particular, sales profit aggregation is not sufficient to produce a balance sheet, income statement, cash-flow statement, trial balance, or tax filing.

**Required direction:** build a separate accounting core with chart of accounts, journal header/lines, balanced posting validation, source references, posting idempotency, reversals, fiscal periods, and ledger projections. Operational workflows should post through this core only after mapping and migration design are approved.

### F-07 — Branch relationship integrity has useful safeguards, but schema review is still needed
**Severity: Medium**

The branch migration creates a branch registry, adds `branch_id` to operational tables, creates branch indexes and guards, and enforces same-branch relationships for sales/product/customer, purchases/product/supplier, and installments/customer. Branch isolation tests cover direct-ID reads, header-based branch switching, list isolation, and sale reversal scope.

Follow-up schema work must verify every new accounting/inventory relationship includes branch and (where relevant) company scope, and that composite foreign keys or equivalent database constraints prevent cross-branch references even when routes are bypassed.

### F-08 — Activity logs are not yet a durable accounting audit trail
**Severity: Medium**

The `logs` table records user/action/details/IP/time and branch. Several route helpers wrap log inserts in `try/catch {}`, so business operations may succeed even if activity logging fails. This may be acceptable for best-effort diagnostics, but it is insufficient as the sole audit record for posted financial documents.

**Required direction:** accounting posting and reversal records must be committed atomically with the business transaction and must not be silently discarded. Separate operational diagnostics from legally meaningful financial audit events.

## 4. Existing test evidence inspected

The tree contains backend suites for authentication, authorization, branch isolation/management, transactional workflows, installments, inventory health, reporting, role policy, backups, packaging, pagination, validation, and other regressions.

Specific inspected assertions:
- Sales creation decrements stock and records financial values atomically; forced sale-insert failure rolls stock back.
- Sale reversal refuses stock overflow and, when allowed, restores stock and deletes the source sale row.
- Purchase creation snapshots prior/applied price values; reversal restores quantity/prices; reversal is blocked when dependent sales exist.
- Branch isolation tests cover branch-scoped product and sale reads, cross-branch record IDs, and branch selection.
- Master-data tests cover concurrent same-branch duplicate product names/barcodes and duplicate customer/supplier phone numbers.

**Important uncovered regression candidate:** there is no inspected test proving that identical product names/barcodes can coexist in two different branches. The global SQLite UNIQUE constraints indicate that such a test would currently fail at the database layer.

No test suite was executed as part of this source-only GitHub review. Existing test files are evidence of coverage intent, not a new test pass for this audit branch.

## 5. Priority implementation sequence

1. **P0 — Data model and compatibility decisions:** product uniqueness by branch; money precision policy; document/reversal semantics; branch/company ownership rules.
2. **P1 — Accounting foundation:** chart of accounts, fiscal periods, journal entries/lines, balanced posting engine, immutable posting/reversal, idempotency, audit events, ledger and trial balance.
3. **P1 — Inventory ledger:** warehouses, stock movement documents, balances, costing policy, stock reconciliation, and source-linked reversals.
4. **P1 — Receivables/payables and treasury:** customer/supplier subledgers, receipts/payments, cash/bank accounts, allocations, checks if required, and reconciliation.
5. **P2 — Installment schedules:** explicit due dates, allocations, overdue/aging, fees and rescheduling history.
6. **P2 — Tax, fixed assets, manufacturing, and advanced reporting:** only after accounting and inventory posting foundations are stable.
7. **P3 — UI/UX and desktop acceptance:** cohesive navigation and workflows, Arabic RTL/English LTR, accessibility, printer, fresh install, upgrade, backup restore, and real Windows scaling.

## 6. Safety and verification constraints

- All audit work is source-level against the private repository; no live shop database was opened or modified.
- All future tests must use temporary/disposable SQLite databases and synthetic fixtures.
- No `.db`, `.env`, backups, customer data, installer, or generated release asset may be committed.
- No schema migration should run against a production installation during development.
- Every implementation phase must add tests and run the exact-head backend/frontend/build/security/package checks before a PR is considered mergeable.
- Real Windows acceptance and backup restoration must be recorded separately from CI evidence.
- Keep `main` unchanged; work only on `feature/enterprise-erp-expansion`.

## 7. Audit status

**Completed in this document:** first detailed pass across the core operational data model and high-value transaction routes, branch isolation foundation, installment ledger, money utility, reporting boundary, and corresponding test intent.

**Still open:** exhaustive review of every route and UI flow; complete route-to-component/service mapping; customer/supplier deletion and history edge cases; auth/session and permissions review; backup restore implementation/acceptance; localization/accessibility review; full CI run on this branch; and real disposable Windows acceptance.


## 8. Exact-head CI evidence (2026-12-06)

Two push-triggered CI runs were observed on this development branch after enabling its push trigger. The later run for commit `0850fd7d66809fdbfaba25345becbfb9fc204634` completed with the same result:

- Node setup and dependency installation: passed.
- Electron runtime syntax checks: passed.
- Backend test suite: passed.
- Frontend production build: passed.
- Root dependency audit: **failed** with 11 reported vulnerabilities (1 low, 10 moderate; 0 high, 0 critical).
- Backend dependency audit: passed with 0 reported vulnerabilities.
- Windows package job: skipped because the required Linux job failed at the dependency-audit enforcement step. It was not a Windows build/test pass.

The root audit output identifies a dependency chain involving `@electron/asar@3.4.1`, `glob@7.2.3`, `electron-builder@26.18.1`, and nested `minimatch@11.0.9`. The report says the available fix for the asar/glob chain requires a major-version change; do not apply `npm audit fix --force` or change Electron packaging dependencies blindly. Review supported Electron Builder / asar compatibility, update the lockfile with npm on a controlled development environment, and run the complete Windows packaging and package-content verification before accepting any remediation.

The CI workflow now includes this feature branch in push triggers and includes it in the Windows job condition. Windows remains gated on the Linux job succeeding. Exact run evidence is available at:
- https://github.com/abdelrhman-elmsawy/Magic-Eye-ERP/actions/runs/47598226830
- https://github.com/abdelrhman-elmsawy/Magic-Eye-ERP/actions/runs/47598303531

**Current gate:** the dependency audit is a release blocker. No Windows packaging result is claimed until the Linux gate passes and the Windows job actually executes.


### Dependency remediation research (read-only)

A follow-up check of the advisory records confirms:
- The nested `minimatch` 11.0.9 finding is fixed in 11.0.10. The current override in the root package resolves the affected 11.x dependency copies to 11.0.9, so the override and lockfile need a controlled update.
- The moderate `glob` finding is fixed in glob 14.0.6, but the inspected lockfile shows `@electron/asar@3.4.1` depending on `glob@^7.1.6`, while `app-builder-lib@26.18.1` pins `@electron/asar` exactly at 3.4.1. A direct glob 14 override would cross a major dependency boundary and is not accepted without compatibility evidence.
- The audit's proposed forced remediation would make a major dependency change. It has not been applied.

References reviewed:
- https://osv.dev/vulnerability/GHSA-3924-r96c-gp9w (minimatch fix: 11.0.10)
- https://osv.dev/vulnerability/GHSA-c6wh-w8c3-cv3g (glob fix: 14.0.6)
- https://github.com/electron-userland/electron-builder/issues/9579 (asar dependency pin discussion)
- https://github.com/electron-userland/electron-builder/issues/10683 (discussion of newer minimatch/tar compatibility)

**Decision:** do not run `npm audit fix --force`, do not force glob 14 under asar 3, and do not claim the audit is clean. Remediate the isolated minimatch override with a regenerated lockfile first; separately resolve the asar/glob chain through a verified compatible upstream package combination. Re-run backend tests, frontend build, full npm audit, Windows Electron tests, installer/portable builds, and package verification on the exact resulting commit.
