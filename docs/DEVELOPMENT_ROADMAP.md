# Magic Eye ERP — Development Roadmap

## Working branch

Phase 1 was merged through PR #7, Phase 2 through PR #9, the transactional workflow foundation through PR #11, inventory/reporting hardening through PR #12, and role/resource authorization through PR #13. Phase 5 was merged to `main` through PR #15 (`c8698713b7cd10910f9845ca72ea7e7bf0fbb8a8`). Phase 6 is being developed on `feature/phase-6-desktop-hardening`.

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
- [x] Build the route-by-role authorization matrix and add denial tests (completed in Phase 4 / PR #13).
- [x] Filter report aggregate and chart profit/cost fields from staff responses, including role-aware projection of the shared stats cache; add regression tests.
- [x] Move multi-branch ownership and isolation into dedicated Phase 5; the verified design and legacy-data safety policy are documented in docs/PHASE_5_BRANCH_ISOLATION_DESIGN.md.
- [x] Prevent staff from receiving sales profit fields in list/create API responses; hide the same fields in the Sales UI and add regression coverage.
- [x] Fix numeric validation so every declared product field is checked, non-finite values are rejected, and product price inputs fit safe cent arithmetic; add middleware regression tests.
- [x] Prevent hard deletion of installment contracts with recorded payments or inconsistent balances; keep unpaid-contract deletion available and add HTTP regression tests.
- [x] Trace the core sale, purchase, stock, and installment transaction boundaries and rollback behavior; remaining customer-history and edge-case review continues.
- [x] Verify legacy upgrade, integrity check, and backup/restore using an isolated file-backed fixture in CI.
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
- [ ] Standardize API error and pagination contracts without breaking current consumers.
- [x] Add endpoint-level tests for sale stock deduction/rollback, purchase stock and price snapshots/reversal order, and guarded sale reversal.
- [x] Validate installment ledger consistency before payments and perform contract deletion inside an immediate transaction.
- [x] Guard purchase reversals against later product price edits and distinguish a purchase-created product from a pre-existing product.
- [x] Align dashboard aggregation with a consistent read snapshot and local calendar boundaries; exclude future sales from the seven-day chart.
- [x] Normalize pagination inputs across product, sales, purchase, supplier, customer, installment, and user lists.
- [ ] Add transactional workflow tests for user administration and remaining POS edge cases.
- [ ] Add query/index improvements only after measuring representative workloads.
- [ ] Verify reporting totals against source transactions and money-rounding helpers.

## Phase 4 — Role registry and resource authorization

**Status: Complete — merged through PR #13 on 2026-11-30**

- [x] Add a canonical shared role registry for frontend and backend.
- [x] Enforce server-side page and resource permissions.
- [x] Reject unsupported stored roles during authentication instead of silently downgrading them.
- [x] Protect financial projections and user-role administration.
- [x] Add role-management and API-denial regression tests.
- [x] Verify the final PR head: 147/147 backend tests passed, frontend production build passed, and root/backend npm audits reported zero known vulnerabilities.
- [x] Verify the merged main workflow: test/build, Windows packaging, and CodeQL all completed successfully.

## Phase 5 — Multi-branch data ownership and API isolation

**Status: Merged to `main` through PR #15 on 2026-11-30.** Automated CI and security checks passed, including a file-backed legacy upgrade/integrity/backup-restore fixture. Production legacy mapping remains an explicit owner-controlled rollout task.

- [x] Confirmed the existing branch selector is localStorage-only and the operational API queries are not branch-scoped.
- [x] Define branch-owned resources, cross-branch roles, relationship rules, and the no-guess legacy-data policy in docs/PHASE_5_BRANCH_ISOLATION_DESIGN.md.
- [x] Add a backward-compatible branch registry and nullable branch ownership columns without auto-assigning historical records.
- [x] Add an owner-controlled branch registry API with immutable IDs, validated codes, local-branch discovery, and safe deactivation checks.
- [x] Resolve authenticated branch context from the database user assignment; only owner/superadmin may select another active branch through X-Branch-Id.
- [x] Scope lists, details, search, dashboard, report/export data sources, and mutations by the server-resolved branch; protect ID-based access, reversals, and aggregate endpoints.
- [x] Enforce same-branch product/customer/supplier relationships with SQLite insert/update guards and branch-scoped transactional workflows.
- [x] Add owner-only branch administration, local user-management boundaries, active-branch assignment validation, and an owner branch/legacy review screen.
- [x] Build an owner-only legacy-data preview and explicit transactional mapping flow with backup and audit trail.
- [x] Partition operational Socket.IO events into authenticated branch rooms; keep only explicitly application-wide system settings notifications global.
- [x] Integrate the branch selector with the server branch registry, owner-only branch selection, branch-scoped API headers, Socket.IO reconnects, and branch-keyed frontend caches.
- [x] Add cross-branch IDOR tests, migration preservation tests, and Windows installer/portable packaging verification.
- [x] Verify upgrade, integrity check, and backup/restore using an isolated file-backed legacy database fixture in CI.
- [x] Complete final implementation review and merge through PR #15.
- [ ] Before production rollout, rehearse mapping on a disposable copy of the actual installed database; do not auto-assign legacy records.

## Phase 6 — Desktop hardening

**Priority: High / Medium — active**

- [ ] Profile startup and renderer performance on Windows.
- [x] Add a shared, unit-tested packaged protocol path resolver and strict external-navigation allowlist; verify malformed, encoded traversal, backslash traversal, origin, and valid asset cases.
- [ ] Verify the packaged protocol against a built Windows installer on a clean Windows machine.
- [x] Add a bounded backend child-process supervisor with delayed restart attempts, health-confirmed retry-budget reset, and graceful-to-forced shutdown.
- [ ] Validate file dialogs, printing, export, backup location, and update-over-existing-install behavior.
- [x] Keep the preload surface read-only and minimal; no renderer-to-main IPC is exposed.
- [x] Add deterministic lifecycle regression tests for startup health recovery, bounded health-check exhaustion, unexpected exit, non-overlapping restart, retry exhaustion, graceful shutdown, and forced termination.

## Phase 7 — Product experience and new capabilities

**Priority: Medium — active**

### Batch 1 — Global search and navigation

- [x] Replace the topbar's product-only local filter with debounced global API search.
- [x] Search products, customers, suppliers, sales, purchases, and installments.
- [x] Reuse server-side resource authorization and the authenticated branch context; do not broaden access through the search endpoint.
- [x] Correct parameter binding in the dedicated product and customer search endpoints.
- [x] Add purchase search with branch and role filtering while returning only identifying fields, not purchase amounts or cost fields.
- [x] Navigate to the matching module and carry the search term into that module's existing list filter.
- [x] Add Ctrl/Cmd+K focus, arrow-key navigation, Enter selection, Escape dismissal, and accessible combobox/listbox semantics.
- [x] Add backend regression coverage for product/customer/supplier search, role filtering, and purchase-result field minimization.
- [ ] Verify keyboard, RTL/LTR, narrow-window, no-result, and error states through a real Electron/Windows interaction pass.
- [ ] Add frontend interaction/E2E coverage; the repository currently has backend Node tests and a production build, but no established frontend interaction test runner.

### Batch 2 — Actionable operational alerts

- [x] Add an Open record action to stock and installment alerts in the Alerts Center.
- [x] Make topbar low-stock and pending-installment notifications open the corresponding authorized module with its existing list filter prefilled.
- [x] Keep drill-down actions hidden when the current role cannot access the destination page; resource access alone is not treated as page access.
- [x] Scope dismissed-alert persistence by authenticated user and active branch to prevent cross-user/cross-branch dismissal collisions.
- [x] Add deterministic tests for alert destinations and user/branch storage-key isolation.
- [ ] Verify alert drill-down, dismissal persistence, role changes, and branch switching in a real Windows/Electron session.

### Next product-experience candidates

- Saved searches for Products, Customers, and Suppliers are tracked in Phase 9 Batch 1.
- Safe bulk actions for large product/customer/supplier lists.
- Better report presets and consistent export/print previews.

Each next candidate requires a documented user problem, overlap check, data/security impact, acceptance criteria, and tests before implementation.

## Phase 8 — Release quality

**Status: Implementation and CI gates complete; production rollout gates remain.**

- [x] Run backend test suite and frontend production build for the Phase 3 follow-up: 70/70 backend tests passed and the production build succeeded.
- [x] Run root/backend dependency audits: both reported zero known vulnerabilities.
- [x] Run Windows installer and portable CI builds: both completed successfully; GitHub blocked artifact upload because the Actions storage quota was full.
- [x] Run CodeQL: analysis completed successfully and scanned 116 JavaScript files plus one HTML file; repository Code Scanning is not enabled, so SARIF was not stored in the alert UI.
- [x] Verify upgrade, integrity, and backup/restore against a synthetic disposable legacy database fixture.
- [x] Review and merge Phase 5 after CI and security checks.
- [x] Add branch-scoped activity and audit history with full-admin authorization, safe branch ownership, bounded search/pagination, and IP omission through PR #19.
- [x] Verify the post-PR #19 `main` commit: backend tests, frontend build, dependency audits, Windows installer/portable packaging, and CodeQL all completed successfully.
- [ ] Verify the activity-audit panel on Windows/Electron for owner branch switching, local-admin branch isolation, and Arabic RTL/English LTR.
- [ ] Rehearse legacy-data mapping on a disposable copy of the actual installed database before production rollout.
- [ ] Complete the owner-approved production release gate; do not release without explicit approval.

## Phase 9 — Workflow productivity and saved views

**Status: Active — Batches 1–4 merged through PRs #20, #21, #23, and #24; Windows/Electron manual verification and final security/regression review remain open.**

### Batch 1 — Saved searches for operational lists

**Merged through PR #20 on 2026-12-01.**

- [x] Add named saved searches to Products, Customers, and Suppliers using the existing text filters.
- [x] Scope saved searches by authenticated user, module, and active branch.
- [x] Keep persistence local to the current desktop/browser profile; do not add server storage or database migrations.
- [x] Validate stored entries, cap each module at eight saved searches, and handle storage errors without blocking search.
- [x] Add regression coverage for isolation, invalid storage, limits, duplicate-name updates, and deletion.
- [ ] Verify save/apply/delete and branch/user switching in a real Windows/Electron session; verify Arabic RTL and English LTR.

### Batch 2 — Permission-aware selected-record export

**Merged through PR #21 on 2026-12-01.**

- [x] Add explicit row selection and current-page selection in Products, Customers, and Suppliers.
- [x] Export only selected rows to CSV; selection can span list pages but is cleared when search, user, or active branch changes.
- [x] Keep exports limited to non-financial fields shown in each list; omit product cost, customer sales totals, and supplier purchase totals.
- [x] Quote CSV cells and neutralize spreadsheet-formula prefixes in text values.
- [x] Add Node regression tests for stable-ID selection, CSV escaping, formula safety, and numeric value preservation.
- [ ] Verify selected-row export, pagination, role visibility, branch/user switching, and Arabic RTL/English LTR in a real Windows/Electron session.

### Batch 3 — Report presets, real trends, and print/export quality

**Merged through PR #23 on 2026-12-01 after backend tests, frontend build, dependency audit, Windows packaging, and CodeQL succeeded.**

- [x] Add Today, This Month, Last 7 Days, Last 30 Days, Custom Range, and All Time filters.
- [x] Apply inclusive local-calendar date filtering to report sales and purchase inputs.
- [x] Replace generated placeholder chart values with a seven-day trend calculated from actual sales.
- [x] Export all filtered rows with UTF-8 BOM, CSV quoting, formula-prefix neutralization, and role-aware financial columns.
- [x] Print all filtered sales rows with print-specific styling.
- [x] Add Node regression tests for date ranges, trend aggregation, and CSV safety.
- [ ] Verify report totals, date boundaries, role-specific exports, print preview, RTL/LTR, and Windows/Electron behavior.

### Batch 4 — Frontend interaction and desktop regression coverage

**Merged through PR #24 on 2026-12-01 after successful CI, CodeQL, Electron interaction tests, and Windows installer/portable packaging.**

- [x] Establish a maintained frontend interaction test runner compatible with the current Vite/React setup and committed lockfile.
- [x] Add interaction coverage for saved searches, bulk selection/export, report filters, keyboard navigation, and role-aware report controls.
- [x] Add repeatable desktop smoke-test steps for branch/user switching and Arabic RTL/English LTR in the Phase 9 desktop verification checklist.
- [x] Keep end-to-end tests isolated from production databases and real user data using a synthetic in-memory search fixture and a dedicated Electron test profile.

### Phase 9 exit criteria

- [x] PRs #21, #23, and #24 passed required CI and were merged through normal review on 2026-12-01; PR #24 also passed CodeQL, all six Electron interaction cases, and Windows installer/portable packaging.
- [ ] Windows/Electron manual verification is recorded for all four batches.
- [x] Frontend interaction coverage exists for the critical workflows above and passes in the Windows Electron CI runner.
- [ ] No unresolved high-severity regression or role/branch data exposure remains.

Each batch must document the user problem, overlap check, data/security impact, acceptance criteria, tests, and rollback considerations before implementation.

## Phase 10 — Operational intelligence and decision support

**Status:** Batch 1 was merged to `main` through PR #26. Batches 2–4 are being implemented together on `feature/phase-10-operational-intelligence` and will be delivered in one consolidated Phase 10 PR. Phase 9 manual Windows/Electron verification remains a separate open release gate.

### Batch 1 — Inventory health intelligence

**Merged to `main` through PR #26 on 2026-12-01.**

- [x] Define source-backed product/unit counts and inventory attention counts from existing branch-scoped products and sales.
- [x] Use explainable rules: zero/negative stock when quantity <= 0; low stock when positive quantity is at/below configured minimum; overstock when trailing-30-day sales imply more than 60 days of stock cover; slow-moving when positive stock remains and the last recorded sale was at least 30 days ago.
- [x] Do not label products with no sales history as slow-moving.
- [x] Add a read-only, authenticated, branch-scoped inventory-health endpoint with no prices, costs, profits, or inventory valuation.
- [x] Add Dashboard counts, flagged products, and drill-down into the existing Products list.
- [x] Keep the endpoint read-only; no automatic replenishment, stock mutation, or schema migration.
- [x] Correct Top Products revenue projection so only roles allowed to view financial details receive revenue.
- [x] Backend tests, Electron interaction tests, frontend build, dependency audit gates, Windows packaging, and CodeQL passed on the implementation commit. Follow-up documentation-only CI was also recorded.
- Detail: `docs/PHASE_10_BATCH_1_INVENTORY_HEALTH.md`.

### Batch 2 — Sales and purchasing performance

**Implemented on the consolidated Phase 10 branch; final CI and merge pending.**

- [x] Add `GET /api/reports/performance` with equal-length current and immediately preceding comparison windows.
- [x] Use local calendar-day boundaries and inclusive date ranges; default to the latest 30 days versus the previous 30 days.
- [x] Validate custom dates, reject partial/reversed/future ranges, and cap custom windows at 366 days.
- [x] Return source-backed transaction counts, unit totals, sales revenue, purchasing volume, and product-level sold/purchased/net units.
- [x] Use server-resolved branch context for every source query; do not accept a caller-supplied branch identifier as authority.
- [x] Project sales and purchase metrics independently by resource permission; purchase monetary totals remain hidden unless the role can view financial details.
- [x] Add Dashboard performance comparison and product-movement table, with role-aware unavailable/restricted states.
- [x] Add regression coverage for empty/current/previous periods, custom date validation, branch isolation, and role projections.

### Batch 3 — Collections and installment operations

**Implemented using verified contract balances; contractual due/overdue scheduling is unavailable in the current data model.**

- [x] Add `GET /api/reports/collections` using branch-scoped contract rows.
- [x] Return total, active, settled, and inconsistent-contract counts.
- [x] Return aggregate paid-to-date and remaining balances only to roles allowed to view financial details.
- [x] Provide authorized navigation from Dashboard to the existing Installments page without changing payment or contract state.
- [x] Reconcile settled/inconsistent status using cent-rounded `total = paid + remaining` checks; do not label inconsistent balances as settled.
- [x] Test branch selection, local-role branch override denial, role-based value projection, and inconsistent balances.
- [ ] Due and overdue monetary amounts cannot be calculated yet: installment records store aggregate `total/paid/remaining/months`, not contractual due dates or a per-period schedule.
- [ ] Historical payment-event reconciliation cannot be performed: the current database stores aggregate paid balance, not individual payment records. The API explicitly marks both schedule and payment history unavailable and returns null due/overdue amounts rather than estimating them.
- A future schedule feature requires an approved business policy for installment frequency, first due date, and due-day handling, plus a migration and a real payment-event ledger. No such policy is inferred in this batch.

### Batch 4 — Operational alerts and follow-through

**Implemented on the consolidated Phase 10 branch; final CI and merge pending.**

- [x] Add overstock and slow-moving alerts from the validated inventory-health response; retain existing zero/low-stock and pending-installment alerts.
- [x] Do not surface overstock/slow-moving signals from stale or failed inventory-health snapshots; show a clear stale/error warning instead.
- [x] Include the evidence (days of cover or days since last sale) in inventory alerts.
- [x] Make dismissal identifiers change when the underlying evidence changes, so a materially changed signal can reappear.
- [x] Keep dismissal state scoped by authenticated user and active branch.
- [x] Open the existing authorized Products or Installments destination with the matching list filter prefilled.
- [x] Hide installment monetary amounts and amount-derived severity from roles without financial-detail permission.
- [x] Add Electron interaction coverage for fresh/stale inventory signals and non-financial installment alerts.

### Phase 10 exit criteria

- [ ] Backend tests, Electron interaction tests, production build, dependency audit gates, CodeQL, and Windows installer/portable packaging pass on the final consolidated PR head.
- [ ] The consolidated Phase 10 PR is reviewed and merged once, after all gates pass.
- [ ] Update the technical/security audits with final CI run IDs and merge commit.
- [ ] Run packaged Windows manual verification for the Phase 10 Dashboard and Alerts Center changes.
- [ ] Keep the Phase 9 manual checklist open until its own Windows/Electron checklist is completed; Phase 10 does not close Phase 9.

## Batch completion checklist

- [ ] No unrelated user changes overwritten.
- [ ] No secrets, live databases, backups, or generated binaries committed.
- [ ] Tests executed and actual results recorded.
- [ ] Build status recorded.
- [ ] Data compatibility and rollback considered.
- [ ] Diff reviewed for scope and regressions.
- [ ] Documentation updated.
