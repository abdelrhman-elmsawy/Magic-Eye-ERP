# Magic Eye ERP — Feature Inventory

## Baseline

The original module inventory was derived from baseline commit `39a57511a6f30926249cea78edb2a7b4aee484b5`. The entries below combine the baseline with verified mainline features merged through `ecdabffe471add39dcd13f786b5bfba05755c368`. Phase 10 Batches 1 and 2 are merged; Batches 3 and 4 are implemented together in the open consolidated PR #28.

## Implemented product areas

| Area | Frontend evidence | Backend/API evidence |
|---|---|---|
| Authentication | `LoginPage`, auth boot in `App` | `authRoutes`, JWT auth middleware |
| Dashboard | `Dashboard`, inventory-health counts/candidates and product drill-down (merged Batch 1), plus a collections snapshot and authorized Installments drill-down (PR #28 pending) | `dashboardRoutes`: branch-scoped stats/charts/top-products/low-stock, merged inventory-health endpoint, merged sales/purchasing performance endpoint, and proposed read-only `/reports/collections` endpoint in PR #28 |
| Products & inventory | `Products`, barcode-related UI, stock actions | `productRoutes` |
| Sales / POS | `Sales`, `InvoiceModal`, `ThermalInvoice` | `salesRoutes` |
| Purchases | `Purchases` | `purchaseRoutes` |
| Customers / CRM | `Customers` | `customerRoutes` |
| Suppliers | `Suppliers` | `supplierRoutes` |
| Users & roles | `Users`, permission utilities | `userRoutes`, auth/authorization middleware |
| Installments | `Installments`; Dashboard collections counts, reconciled balance snapshot, and authorized drill-down (PR #28 pending) | `installmentRoutes`; proposed read-only `/reports/collections` summary counts branch-owned contract balances and flags inconsistent records; due-date schedule/payment-event ledger is not present in the current schema |
| Reports | `Reports` with local date presets/custom range, source-backed sales/purchasing performance comparisons and trends, filtered sales table, print-all, and role-aware exports | Existing reporting APIs plus merged branch-scoped `/reports/sales-purchasing-performance` API from PR #27; financial fields remain role-gated |
| Search | Keyboard-accessible global search in the topbar; searches products, customers, suppliers, sales, purchases, and installments, then opens and filters the matching module | Branch-scoped and role-filtered global search; dedicated product/customer/supplier endpoints; purchase search returns only non-financial identifying fields |
| Report presets and exports | Date presets (today, month, last 7/30 days, custom, all time), actual-sales trend, full filtered CSV/print output; financial export fields remain role-gated | Client-side calculations over existing branch-scoped inputs; CSV formula neutralization; no new endpoint or database writes |
| Saved searches | Named, reusable text searches in Products, Customers, and Suppliers; apply or remove from each list | Local-only persistence scoped by authenticated user, module, and active branch; stores names and query strings only; no API or database writes |
| Selected exports | Select rows across pages in Products, Customers, and Suppliers; export only the selected basic columns to CSV | Permission-aware export control; no financial totals/cost fields, server writes, or database changes; selection resets on search/user/branch changes |
| Alerts & notifications | Low/zero-stock and pending-installment alerts plus proposed overstock/slow-moving alerts; stale inventory signals withheld; dismissal scoped by user/branch; authorized drill-down (PR #28 pending) | Existing local product/installment inputs plus branch-scoped inventory-health API; proposed alerts mask installment amounts and amount-derived severity for non-financial roles |
| Settings | `SettingsPage`, theme/language controls | `systemRoutes` |
| Branch ownership | MainLayout branch selector uses the server branch registry; owner/superadmin can switch active branches, local roles are bound to their assigned branch | `branches` registry, operational `branch_id` ownership, `branchContext`, branch-scoped route queries and mutations, cross-branch relationship guards, branch-room Socket.IO; legacy records remain owner-mapped rather than auto-assigned |
| Live updates | `useSocketSync`, online-user UI | Socket.IO server and authenticated socket |
| Export / printing | Excel/report export, invoice components | report and domain endpoints |
| Desktop runtime | Electron splash, first-run flow, external-link policy | child-process backend and health endpoint |

## Shared foundations already present

- Toast provider and notification hooks.
- Error boundary component.
- Lazy-loaded route screens.
- Service modules for core domain operations.
- Shared CRUD and app-data hooks.
- Theme, localization, permissions, money, date, and string utilities.
- SQLite migrations and test coverage for authentication, backups, client origins, customer identity, installment payment, money helpers, route loading, and full-admin behavior.

## Business workflows to map in the next audit pass

1. Product lifecycle: create/edit/archive or delete, barcode uniqueness, stock adjustment, low-stock thresholds.
2. POS lifecycle: cart validation, pricing, payment, stock decrement, invoice persistence, print/reprint, and cancellation/refund behavior.
3. Purchase lifecycle: supplier selection, line items, stock increase, payment, and reversal.
4. Customer lifecycle: identity matching, history linking, financial references, and deletion constraints.
5. Installment lifecycle: schedule creation, payment allocation, overdue handling, balance calculation, and deletion/reversal.
6. User lifecycle: role changes, branch scope, active/inactive state, session revocation, and last-admin protection.
7. Reporting: source queries, date boundaries, branch scope, rounding, export parity, and access controls.
8. Backup/restore: backup creation, integrity verification, restore safety, and recovery UX.

## Not assumed

The presence of a screen or API route does not prove that every edge case is implemented correctly. The next phase must inspect each workflow's full frontend-to-backend path and verify it with tests before declaring it complete.


## Current implementation notes — Phase 10 operational intelligence

- Batch 1 Inventory Health is merged through PR #26. The endpoint is read-only, branch-scoped, and does not return product price, cost, profit, or inventory valuation.
- Batch 2 Sales and Purchasing Performance is merged through PR #27. It compares equal-length local-calendar periods and provides source-backed transaction aggregates, trends, and top-product data; financial values remain permission-gated.
- Batches 3 and 4 are implemented together on `feature/phase-10-operational-intelligence` in PR #28.
- The collections summary uses only currently stored contract aggregates. It classifies active/settled contracts only when cent-rounded `total = paid + remaining`; null, negative, or mismatched balances are counted as inconsistent and excluded from reconciled monetary totals.
- The current installment schema has no contractual due dates, period schedule, or individual payment events. Due/overdue amounts and payment-history reconciliation are not available and are never inferred from the `months` field.
- Alerts adds overstock/slow-moving signals only from a current-day Inventory Health snapshot. Failed or stale source data is withheld; dismissal remains user/branch scoped. Installment amounts and amount-derived severity are masked from non-financial roles.
- See `docs/PHASE_10_COLLECTIONS_ALERTS.md` for the endpoint contract, role and branch rules, data limitations, and verification requirements.
