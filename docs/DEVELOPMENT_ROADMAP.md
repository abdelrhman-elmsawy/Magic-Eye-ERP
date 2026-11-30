# Magic Eye ERP — Development Roadmap

## Working branch

Phase 1 was merged through PR #7, Phase 2 through PR #9, Phase 3 through PRs #11 and #12, and the canonical role registry/resource authorization through PR #13. Current mainline is `24de2cb7a2fd94e8be526ef3a881c2503a3d13be`.

## Delivery model

Work in small batches. Each batch must have a bounded scope, tests appropriate to the change, a reviewed diff, and updated documentation. Preserve current user databases and never reset or replace production data.

## Phase 0 — Repository intelligence and baseline

**Status: Initial pass completed; deeper workflow review remains.**

- [x] Confirm repository visibility, permissions, default branch, and baseline commit.
- [x] Create isolated development branch.
- [x] Map the major frontend/backend/Electron/database boundaries.
- [x] Inventory principal product areas and existing test/CI setup.
- [x] Record initial technical and security findings.
- [ ] Complete component/UI/CSS inventory.
- [ ] Trace every critical business workflow end-to-end.
- [x] Obtain CI test/build evidence for the Phase 1 merge: 40/40 backend tests passed, frontend build passed, and npm audits reported zero known vulnerabilities.

## Phase 1 — Stabilization and safety

**Priority: Critical / High**

- [x] Repair the confirmed installment-contract INSERT defect and add an authenticated HTTP regression test for monetary persistence and overpayment rejection.
- [x] Build a canonical route/page/resource role matrix and add denial tests for all eight supported roles (PR #13).
- [x] Filter report aggregate and chart profit/cost fields from staff responses, including role-aware projection of the shared stats cache; add regression tests.
- [ ] Design and implement real multi-branch data ownership: registry, memberships, operational ownership, query scoping, legacy assignment and cross-branch denial tests (Issue #8; design in progress).
- [x] Prevent staff from receiving sales profit fields in list/create API responses; hide the same fields in the Sales UI and add regression coverage.
- [x] Fix numeric validation so every declared product field is checked, non-finite values are rejected, and product price inputs fit safe cent arithmetic; add middleware regression tests.
- [x] Prevent hard deletion of installment contracts with recorded payments or inconsistent balances; keep unpaid-contract deletion available and add HTTP regression tests.
- [x] Trace the core sale, purchase, stock, and installment transaction boundaries and rollback behavior; remaining customer-history and edge-case review continues.
- [ ] Verify backup/restore, migration interruption, and upgrade compatibility using disposable database fixtures.
- [ ] Audit upload validation and access control.
- [ ] Verify Electron first-run, restart, shutdown, and packaged database preservation.
- [ ] Resolve only confirmed defects; avoid speculative rewrites.

## Phase 2 — Frontend foundation and UI consistency

**Priority: High**

- [x] Align the App language fallback with the existing Arabic boot default; a shared preference module and runtime verification remain follow-up work.
- [ ] Document and rationalize ErrorBoundary recovery scopes.
- [x] Add semantic theme tokens and shared page-header/stat-card/surface/table primitives for dark and light modes.
- [x] Refresh the application shell, sidebar navigation, topbar metric surfaces, Products, Customers, and Dashboard layouts.
- [x] Complete the Dashboard content area with server-backed summary metrics, recent sales, low-stock attention, top products, and a seven-day revenue view.
- [x] Apply shared page/header/surface/table primitives to Sales, Purchases, Suppliers, Installments, Reports, and Settings.
- [x] Enforce role-sensitive financial visibility in Reports cards/table/CSV and Purchase/Supplier detail API projections.
- [ ] Inventory the remaining shared UI primitives and standardize forms, dialogs, loading/error states, and toast behavior.
- [ ] Audit keyboard access, focus management, contrast, RTL/LTR, and narrow desktop window behavior.

## Phase 3 — Core ERP workflows and backend quality

**Priority: High**

- [ ] Consolidate duplicated validation/business rules at the backend boundary.
- [x] Standardize safe bounded pagination inputs across product, sales, purchase, supplier, customer, installment, and user lists.
- [x] Add endpoint-level tests for sale stock deduction/rollback, purchase stock and price snapshots/reversal order, and guarded sale reversal.
- [x] Validate installment ledger consistency before payments and perform contract deletion inside an immediate transaction.
- [x] Guard purchase reversals against later product price edits and distinguish a purchase-created product from a pre-existing product.
- [x] Align dashboard aggregation with a consistent read snapshot and local calendar boundaries; exclude future sales from the seven-day chart.
- [ ] Add transactional workflow tests for user administration and remaining POS edge cases.
- [ ] Add query/index improvements only after measuring representative workloads.
- [ ] Verify reporting totals against source transactions and money-rounding helpers.

## Phase 4 — Roles and server-side authorization

**Status: Merged through PR #13.**
- [x] Define one shared role policy for admin, owner, superadmin, manager, cashier, storekeeper, accountant and staff.
- [x] Separate page visibility from backend data-resource access.
- [x] Reject unknown stored/assigned roles rather than silently downgrading them to Staff.
- [x] Align user management, financial projections, API resource/page guards, global search and POS page permissions.
- [x] Preserve Owner/Superadmin assignment safeguards.
- [x] Add the documented role/access matrix in `docs/ROLE_ACCESS_MATRIX.md`.
- [x] Close Issue #10 after merge and CI verification.
- [x] Verify 147/147 backend tests, frontend production build, root/backend audits with zero known vulnerabilities, and CodeQL scan of 123 JavaScript files plus one HTML file on the PR head.

## Phase 5 — Multi-branch data isolation

**Status: Design branch created; no runtime migration or data reassignment applied.**

- [x] Confirm current branch selector is not wired to MainLayout/AppData and that current operational tables have no branch ownership.
- [x] Inventory current users.branch_id behavior, route data sources, global settings, customer identity links, installment payment behavior and broadcast socket events.
- [x] Draft target architecture, ownership boundaries, server-approved branch context, unassigned-legacy handling, migration stages and integration-test matrix in `docs/MULTI_BRANCH_ISOLATION_DESIGN.md`.
- [ ] Confirm the six business decisions in the design doc before applying data-model changes.
- [ ] Implement branch registry and membership model after those decisions.
- [ ] Add branch ownership/inventory associations through additive, backward-compatible migrations.
- [ ] Add an owner-only legacy-record reconciliation workflow; never auto-assign historical records without an approved mapping.
- [ ] Scope every list, ID lookup, barcode lookup, profile, search, dashboard, report, export, mutation and real-time event server-side.
- [ ] Integrate server-confirmed branch selection in MainLayout and clear/reload client state on branch change.
- [ ] Verify backup, migration interruption/rollback and two-branch isolation using disposable database copies.

## Phase 6 — Desktop hardening

**Priority: High / Medium**

- [ ] Profile startup and renderer performance on Windows.
- [ ] Verify packaged protocol path handling and external navigation.
- [ ] Test backend child-process failure/restart/shutdown scenarios.
- [ ] Validate file dialogs, printing, export, backup location, and update-over-existing-install behavior.
- [ ] Keep preload APIs narrow and validate any future IPC sender/payload.

## Phase 7 — Product experience and new capabilities

**Priority: Medium**

Potential candidates to evaluate after workflow evidence:
- Global command/search experience across the current domain modules.
- Saved filters and bulk actions for large product/customer/supplier lists.
- Audit history for high-impact financial and administrative changes.
- Operational alerts with actionable drill-downs.
- Better report presets and consistent export/print previews.

Each candidate requires a documented user problem, overlap check, data/security impact, acceptance criteria, and tests before implementation.

## Phase 8 — Release quality

**Priority: High**

- [x] Run backend tests, frontend production build, dependency audits and CodeQL for Phase 4.
- [ ] Confirm final Windows installer and portable package CI results and artifact availability for the current main commit.
- [ ] Verify upgrade against a disposable copy of a pre-existing database.
- [ ] Review complete branch diff and prepare a concise PR report.
- [ ] Merge/release only after tests and migration safety criteria pass.

## Batch completion checklist

- [ ] No unrelated user changes overwritten.
- [ ] No secrets, live databases, backups, or generated binaries committed.
- [ ] Tests executed and actual results recorded.
- [ ] Build status recorded.
- [ ] Data compatibility and rollback considered.
- [ ] Diff reviewed for scope and regressions.
- [ ] Documentation updated.
