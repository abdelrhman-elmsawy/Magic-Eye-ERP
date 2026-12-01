# Magic Eye ERP — Feature Inventory

## Baseline

Inventory derived from the route configuration, component/service names, backend route mounts, package scripts, and README at baseline commit `39a57511a6f30926249cea78edb2a7b4aee484b5`. This is a module inventory; detailed workflow acceptance criteria and role-by-role permissions remain to be mapped.

## Implemented product areas

| Area | Frontend evidence | Backend/API evidence |
|---|---|---|
| Authentication | `LoginPage`, auth boot in `App` | `authRoutes`, JWT auth middleware |
| Dashboard | `Dashboard`, dashboard charts | `dashboardRoutes` |
| Products & inventory | `Products`, barcode-related UI, stock actions | `productRoutes` |
| Sales / POS | `Sales`, `InvoiceModal`, `ThermalInvoice` | `salesRoutes` |
| Purchases | `Purchases` | `purchaseRoutes` |
| Customers / CRM | `Customers` | `customerRoutes` |
| Suppliers | `Suppliers` | `supplierRoutes` |
| Users & roles | `Users`, permission utilities | `userRoutes`, auth/authorization middleware |
| Installments | `Installments` | `installmentRoutes` |
| Reports | `Reports` with local date presets/custom range, source-backed seven-day sales trend, filtered sales table, print-all, and role-aware CSV export | Existing branch- and role-scoped report/dashboard data; no new API or database writes in Phase 9 Batch 3 |
| Search | Keyboard-accessible global search in the topbar; searches products, customers, suppliers, sales, purchases, and installments, then opens and filters the matching module | Branch-scoped and role-filtered global search; dedicated product/customer/supplier endpoints; purchase search returns only non-financial identifying fields |
| Report presets and exports | Date presets (today, month, last 7/30 days, custom, all time), actual-sales trend, full filtered CSV/print output; financial export fields remain role-gated | Client-side calculations over existing branch-scoped inputs; CSV formula neutralization; no new endpoint or database writes |
| Saved searches | Named, reusable text searches in Products, Customers, and Suppliers; apply or remove from each list | Local-only persistence scoped by authenticated user, module, and active branch; stores names and query strings only; no API or database writes |
| Selected exports | Select rows across pages in Products, Customers, and Suppliers; export only the selected basic columns to CSV | Permission-aware export control; no financial totals/cost fields, server writes, or database changes; selection resets on search/user/branch changes |
| Alerts & notifications | Low-stock and pending-installment alerts with role-aware drill-down into the matching Products or Installments list; dismissals are isolated by user and branch | Derived from branch-scoped, resource-authorized product/installment data; no new API or financial fields added |
| Settings | `SettingsPage`, theme/language controls | `systemRoutes` |
| Branch metadata (incomplete) | Standalone `BranchSelector` persists a local display label | `users.branch_id` only; no branch registry or branch-scoped operational queries were found in the inspected route modules |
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
