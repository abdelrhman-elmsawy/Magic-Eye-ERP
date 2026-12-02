# Magic Eye ERP — Development Roadmap

## Working branch

Phase 1 was merged through PR #7, Phase 2 through PR #9, the transactional workflow foundation through PR #11, inventory/reporting hardening through PR #12, and role/resource authorization through PR #13. Phase 5 was merged to `main` through PR #15 (`c8698713b7cd10910f9845ca72ea7e7bf0fbb8a8`). Phase 10 is merged to `main` through PR #28 (`e7d4e3fd85a036e97c978127616265d8d3169a23`). Phase 11 was merged through PR #30 on 2026-12-01. Phase 12 implementation merged through PR #32 and its post-merge dependency-audit remediation merged through PR #33 on 2026-12-01. Phase 13 merged through PR #34. Phase 14 merged through PR #35 on 2026-12-02. Phase 15 was merged through PR #36 and Phase 16 through PR #37 on 2026-12-02. Phase 16 final tested head `54808cca56293b04a8840c062e5d512893828b46` passed 270/270 backend tests, frontend build, root/backend audits, Windows backend/Electron tests, installer/portable builds, package verification, SHA-256 manifest generation, and CodeQL. The current development branch `feature/major-product-evolution-followup` was synchronized with `main` before this documentation pass; the older `feature/major-product-evolution` branch is divergent and is not the active work base.

## Delivery model

Deliver each numbered phase as one consolidated pull request. Engineering work may be internally sequenced, but do not present partial batches as phase completion or ask the user to approve each internal step. Preserve current user databases and never reset or replace production data.

## Phase 0 — Repository intelligence and baseline

**Status: Initial pass completed; deeper workflow review remains.**

- [x] Confirm repository visibility, permissions, default branch, and baseline commit.
- [x] Create isolated development branch.
- [x] Map the major frontend/backend/Electron/database boundaries.
- [x] Inventory principal product areas and existing test/CI setup.
- [x] Record initial technical and security findings.
- [x] Record the source-level component/UI/CSS inventory in `docs/FRONTEND_UI_INVENTORY.md`; visual and manual desktop acceptance remains open.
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
- [x] Review the Settings logo and `/uploads` static-file boundary, including the 2 MiB API limit and traversal/dotfile/index/symlink tests (Phase 13 / PR #34); compatibility review against real installed files remains a manual gate.
- [ ] Verify Electron first-run, restart, shutdown, and packaged database preservation.
- [ ] Resolve only confirmed defects; avoid speculative rewrites.

## Phase 2 — Frontend foundation and UI consistency

**Priority: High**

- [x] Align the App language fallback with the existing Arabic boot default; a shared preference module and runtime verification remain follow-up work.
- [x] Document the distinct root, router, and lazy-route ErrorBoundary scopes in `docs/FRONTEND_UI_INVENTORY.md`; defer consolidation until recovery behavior is tested.
- [x] Add semantic theme tokens and shared page-header/stat-card/surface/table primitives for dark and light modes.
- [x] Refresh the application shell, sidebar navigation, topbar metric surfaces, Products, Customers, and Dashboard layouts.
- [x] Complete the Dashboard content area with server-backed summary metrics, recent sales, low-stock attention, top products, and a seven-day revenue view.
- [x] Apply shared page/header/surface/table primitives to Sales, Purchases, Suppliers, Installments, Reports, and Settings.
- [x] Enforce role-sensitive financial visibility in Reports cards/table/CSV and Purchase/Supplier detail API projections.
- [x] Inventory shared UI primitives and feedback/dialog infrastructure in `docs/FRONTEND_UI_INVENTORY.md`.\n- [ ] Standardize remaining repeated forms, dialogs, loading/error states, and toast behavior after parity tests.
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
- [x] Establish and maintain the Electron frontend interaction runner (Phase 12 / PR #32); the current runner is under `tests/frontend`.\n- [ ] Extend coverage only for specific, evidenced workflow gaps.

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

**Complete — all four batches are merged to `main` through PRs #26, #27, and consolidated PR #28 on 2026-12-01. Backend tests, Electron interaction tests, production build, dependency audits, CodeQL, and Windows installer/portable packaging passed on the final PR #28 head. Phase 9 manual Windows/Electron verification remains open and is not closed by Phase 10.**

### Batch 1 — Inventory health intelligence

**Merged to `main` through PR #26 on 2026-12-01; CI and CodeQL passed as recorded in the Batch 1 implementation report.**

- [x] Define source-backed product/unit counts and inventory attention counts from existing branch-scoped products and sales.
- [x] Use explainable rules: zero/negative stock when quantity <= 0; low stock when positive quantity is at/below the configured minimum; overstock when trailing-30-day sales imply more than 60 days of stock cover; slow-moving when stock remains and the last recorded sale was at least 30 days ago.
- [x] Do not label products with no sales history as slow-moving; existing data cannot distinguish new products from never-sold products.
- [x] Add a read-only, authenticated, branch-scoped inventory-health endpoint and return no prices, costs, profits, or inventory valuation.
- [x] Add Dashboard status counts, a flagged-product list, and drill-down to the existing Products list by product name.
- [x] Keep stock, sales, purchases, and database schema unchanged; no automatic replenishment or stock mutation.
- [x] Add pure-rule and API tests for date thresholds, legacy null-product-ID sales, role visibility, read-only behavior, and branch isolation.
- [x] Fix the related Top Products revenue visibility issue: revenue is now projected only for roles allowed to view financial details, with frontend and API regression coverage.
- [x] Run and pass backend tests, Electron interaction tests, frontend build, CodeQL, and Windows installer/portable CI; record evidence in the Batch 1 report.

Detailed contract: `docs/PHASE_10_BATCH_1_INVENTORY_HEALTH.md`.

### Batch 2 — Sales and purchasing performance

- [x] Add branch-scoped comparable period summaries with strict local-calendar date boundaries and equal-length previous periods.
- [x] Show database-aggregated sales, quantities, purchase volume, daily sales/purchase trends, and top-product movement.
- [x] Preserve branch scoping and omit financial-only response fields for roles without financial-detail access.
- [x] Add regression tests for empty periods, invalid/reversed/oversized date ranges, equal-length comparisons, branch isolation, and role projections.

### Batch 3 — Collections and installment operations

**Implemented and merged to `main` through PR #28 on 2026-12-01.**

- [x] Add a read-only, branch-scoped collections summary using current installment contract records.
- [x] Count total, reconciled active, reconciled settled, and inconsistent contracts; require cent-rounded `total = paid + remaining` reconciliation before active/settled classification.
- [x] Exclude null, negative, and mismatched balances from reconciled paid/remaining monetary totals; count those contracts as inconsistent.
- [x] Return paid-to-date and remaining totals only to roles permitted to view financial details.
- [x] Provide authorized Dashboard navigation to the existing Installments module without changing contract or payment state.
- [x] Explicitly report due-date scheduling and individual payment history as unavailable; no due/overdue dates or amounts are inferred from the `months` field.
- [x] Add API tests for role/resource access, financial masking, branch selection/isolation, inconsistent and missing balances, and read-only behavior.
- [x] Add the individual payment-event ledger in Phase 15 / PR #36; new opening and subsequent payments are recorded transactionally, while historical paid balances remain explicitly unrecorded.\n- [ ] A true due/overdue schedule still requires an approved frequency/first-due-date policy and scheduled due-date rows; the current schema does not define those contractual dates.

### Batch 4 — Operational alerts and follow-through

**Implemented and merged to `main` through PR #28 on 2026-12-01.**

- [x] Add overstock and slow-moving alerts derived from the existing Inventory Health response.
- [x] Withhold movement alerts if the inventory snapshot is stale or the source request fails; show a clear warning instead.
- [x] Include the evidence value (days of cover or days since last sale) in alert content and dismissal identity.
- [x] Keep dismissal state isolated by authenticated user and active branch.
- [x] Reuse the existing permission-checked, pre-filtered Products and Installments destinations.
- [x] Hide installment amounts and amount-derived severity from roles without financial-detail permission.
- [x] Add Electron interaction coverage for fresh/stale inventory signals and non-financial installment alert masking.

All Phase 10 batches are merged and CI-verified on `main`. The consolidated PR #28 passed backend tests, Electron interaction tests, frontend build, root/backend dependency audits, CodeQL, and Windows installer/portable packaging.

## Batch completion checklist

- [ ] No unrelated user changes overwritten.
- [ ] No secrets, live databases, backups, or generated binaries committed.
- [ ] Tests executed and actual results recorded.
- [ ] Build status recorded.
- [ ] Data compatibility and rollback considered.
- [ ] Diff reviewed for scope and regressions.
- [ ] Documentation updated.

## Phase 11 — Security, data integrity, and operational recovery

**Status: Merged through PR #30 on 2026-12-01. Automated tests, build, audits, CodeQL, Electron interaction tests, and Windows packaging passed. Remaining manual release and detailed route/security reviews are explicitly open in the Phase 11 documents.**

Phase 11 closes the highest-risk follow-up items from the technical and security reviews through evidence-led inspection and targeted regression fixes. It does not authorize speculative rewrites or production data changes.

- [x] Inventory all 12 mounted API route modules, middleware, branch scope, role/resource/page policy, and key data projections in `docs/PHASE_13_ROUTE_SECURITY_MATRIX.md` (Phase 13 / PR #34).
- [x] Trace active logo/static-file callers, enforce the logo size limit at the API boundary, and test the public `/uploads` path boundary without breaking legacy URL compatibility (Phase 13 / PR #34). Actual historical file compatibility remains a manual installation check.
- [ ] Map sale, purchase, installment, customer-history, user-administration, and branch-mapping mutations to transaction boundaries; add injected-failure rollback tests for confirmed gaps.
- [ ] Verify backup creation and recovery, SQLite integrity, destination permissions, fresh install, and update-over-existing-database behavior using disposable fixtures.
- [ ] Review access/activity/error logging for duplicate events, spoofable attribution, sensitive values, and retention behavior.
- [ ] Fix confirmed high/critical authorization, data-integrity, or privacy defects with focused regression coverage.
- [ ] Pass backend tests, Electron interaction tests, frontend build, dependency audits, CodeQL, and Windows installer/portable packaging on the same PR head.
- [ ] Keep manual Windows/Electron checks and owner-controlled legacy branch mapping as explicit release gates; never test destructive operations on live data.

Detailed scope and acceptance criteria: `docs/PHASE_11_SECURITY_DATA_INTEGRITY.md`.

## Phase 12 — Desktop usability, accessibility, and UI consistency

**Status: Implementation and automated release gates complete; merged through PR #32, with the post-merge Terser audit fix merged through PR #33 on 2026-12-01.** PR #33 passed backend tests, Electron interaction tests, frontend build, root/backend audits, CodeQL, and Windows installer/portable packaging. Manual desktop verification remains open.

- [x] Consolidate mobile navigation ownership, accessible menu state, keyboard focus, Escape behavior, and skip-to-main-content.
- [x] Add semantic dialogs and shared focus lifecycle to product, customer, supplier, user, installment, purchase, standard invoice, and thermal invoice workflows.
- [x] Add explicit accessible names to operational search/form controls and select filters.
- [x] Add accessible live-region announcements and named dismiss controls for toast feedback.
- [x] Improve shared focus, invalid, disabled, reduced-motion, responsive dialog, and logical-direction styling.
- [x] Add Electron regression tests for app-shell navigation, invoice dialog focus/keyboard lifecycle, and toast feedback.
- [x] Pass backend tests, Electron interaction tests, frontend build, root/backend dependency audits, CodeQL, and Windows installer/portable packaging after the Terser remediation.
- [ ] Record manual Windows display-scaling, keyboard-only, screen-reader, RTL/LTR, printer, and file-dialog verification.

## Phase 13 — Security boundaries and operational resilience

**Status: Merged in PR #34 — all automated gates passed on the final head; owner-controlled Windows and legacy-installation acceptance remains a release gate.**

### Goals

- Close confirmed security and data-handling gaps left by the Phase 11 route/security review.
- Preserve compatibility unless all callers and historical data dependencies are understood.
- Keep tests isolated from real customer databases and live installation data.
- Keep the repository private and exclude local databases, backups, logs, and generated installers from commits and packaged artifacts.

### Workstreams

- [x] Trace the Settings logo path: the UI reads a local image and stores its data URL in the owner-only system settings API; no multipart upload route is mounted.
- [x] Enforce the existing 2 MiB logo source-file limit at the API boundary, not only in the renderer.
- [x] Remove the explicit Electron packaging include for backend/database-seed.db; keep the database exclusion so an ignored/local seed file cannot be swept into a Windows installer.
- [x] Add regression tests for oversized logo rejection and seed-database packaging exclusion.
- [x] Inventory all 12 mounted route modules against the shared role registry and branch-context middleware; retain a separate checklist for route-level edge cases that still need explicit verification.
- [x] Add disposable-fixture ID-isolation regression coverage for product/customer/supplier detail, update and delete, sales/purchase reversal, installment deletion, and user update/delete paths.
- [x] Make customer and supplier history checks plus deletion atomic with SQLite IMMEDIATE transactions; preserve records when dependent sales, installments, or purchases exist.
- [x] Trace renderer file-handling call sites: Settings logo is converted to a data URL and stored through system settings; no active renderer /uploads, attachment, multipart, or FormData upload caller was found. Keep the static mount until legacy on-disk data is verified.
- [x] Review existing financial visibility suites for staff, cashier, storekeeper, accountant, manager, admin, owner, and superadmin, alongside the route-level resource/page policies.
- [x] Review existing online-backup, SQLite integrity, upgrade-preservation, and restore tests; no production database is used by these fixtures.
- [x] Review cookie and origin behavior: HttpOnly + SameSite=Strict cookies, Secure in production, explicit client-origin allowlist, credentialed requests, and bearer-token support. No compatibility-changing CSRF redesign was made without a demonstrated bypass.
- [x] Review active logging and desktop data paths: the active server logger excludes query strings and request bodies; the standalone legacy logger is not mounted. Electron stores DB/uploads under app userData and presents first-run credentials in a one-time dialog.
- [x] Complete a route/middleware inventory for all 12 API modules, including special owner-only system routes, branch-scoped activity/stats, customer history linking, and full-admin user administration.
- [x] Add cross-branch detail/update/delete/reversal/payment and nested-history checks with disposable fixtures; preserve source rows and stock after rejected mutations.
- [x] Verify legacy /uploads serving with synthetic public-file, dotfile, directory-index, missing-file, encoded/double-encoded traversal, and symlink-escape fixtures. Keep the public mount pending real installation review.
- [x] Extract Electron first-run bootstrap into a testable helper and verify new-install credentials/secret/seed lifecycle plus existing-database preservation with disposable fixtures.
- [x] Add a cookie-bearing negative-Origin mutation test; unapproved Origins are rejected before route execution.
- [x] Update the root tar dependency to patched 8.0.4 with a tested compatibility adapter for existing Node writable-stream build tooling.
- [x] Pass backend tests, Electron interaction tests, frontend build, root/backend dependency audits, CodeQL, and Windows installer/portable packaging on the same final PR head (PR #34, commit 8b06730; 261/261 backend tests).
- [ ] Complete manual Windows/Electron checks, backup destination ACL verification, and owner-controlled legacy-data/upload mapping.

### Confirmed findings and non-changes

- Settings logo files are converted to data URLs in the renderer and persisted in the settings table. The renderer already limits source files to 2 MiB; the API now independently enforces the corresponding encoded-value bound.
- The Electron build configuration previously explicitly included backend/database-seed.db after excluding backend/database*. The seed file is absent from the tracked repository tree, but the explicit include could package a developer's ignored local copy. The explicit include is removed and a regression test protects the exclusion.
- /uploads is mounted as static content, but the current route modules contain no upload API or multipart handler. The existing Settings UI stores logos in the database as data URLs. The static mount is retained pending a full historical-path compatibility review.
- The owner-only GET /api/system/backup endpoint changes state by creating a backup. No Settings UI caller was found in the inspected screen; its HTTP-method compatibility is an audit item, not an automatic change.
- The repository's seed database is not tracked; Phase 13 must not reintroduce it or include local database contents in generated installers.

Detailed scope and acceptance criteria: docs/PHASE_13_SECURITY_OPERATIONAL_ASSURANCE.md. Route-by-route middleware and data-scope matrix: docs/PHASE_13_ROUTE_SECURITY_MATRIX.md.

### Carry-over gates

- Phase 11 manual installation/upgrade, printer, file-dialog, backup/recovery, and detailed route/security reviews remain open.
- Phase 9 manual Windows/Electron verification remains open.
- Phase 12 completion does not waive any earlier phase's manual release gate.

## Phase 14 — Desktop release readiness and recovery confidence

**Status: Merged through PR #35 — automated Linux/Windows CI and CodeQL passed on final commit ea5c71e (264/264 backend tests; Windows installer/portable builds and app.asar verifier passed). Optional artifact retention was blocked by the GitHub Actions storage quota. Owner-controlled Windows manual acceptance remains open.**

### Goals

- Turn the manual desktop/recovery gates carried forward from Phases 9, 11, 12, and 13 into a repeatable, evidence-backed acceptance process.
- Verify the exact Windows installer and portable package contents before release; do not rely on successful compilation alone.
- Exercise SQLite backup paths using Windows-compatible names containing spaces and non-ASCII characters.
- Keep real installation, printer, Windows ACL, screen-reader, and historical-upload checks separate from synthetic CI evidence.

### Workstreams

- [x] Merge Phase 13 through PR #34 after same-head CI, CodeQL, Windows backend tests, Electron interaction tests, and installer/portable builds passed. (GitHub Actions artifact retention was unavailable on Phase 14 because the storage quota was full.)
- [x] Add pinned @electron/asar inspection as a direct build dependency.
- [x] Add Windows package verification for expected executables, required app.asar entries, forbidden local state, and a SHA-256 release manifest.
- [x] Add a file-backed backup regression using an Arabic path with spaces and an independent APP_DATA_DIR; verify integrity and committed data in the snapshot.
- [x] Pass the new verifier and backup-path test on the final Phase 14 head, including Windows CI (PR #35; commit ea5c71e).
- [ ] Complete fresh install, one-time credential display, restart, and upgrade-over-existing-data on a disposable Windows profile.
- [ ] Complete backup destination ACL and recovery-copy rehearsal on Windows using synthetic data.
- [ ] Complete settings file-selection, standard/thermal invoice, actual printer, contrast, Windows scaling, keyboard-only, screen-reader, and Arabic RTL/English LTR checks.
- [ ] Reconcile Phase 9 saved-search/export/report workflows and branch/user switching in the packaged app.

### Evidence and runbook

- Detailed manual acceptance procedure: docs/PHASE_14_DESKTOP_ACCEPTANCE_RUNBOOK.md.
- Phase scope and automated tests: docs/PHASE_14_DESKTOP_RELEASE_READINESS.md.
- CI package verifier writes dist/release-manifest.json with package sizes and SHA-256 digests; generated binaries/manifests must not be committed.

### Release controls

- Do not use production shop data or active databases for install, upgrade, backup, or restore rehearsal.
- Do not make a restore-over-active-database endpoint or automatically remap legacy data as part of this phase.
- A green CI run does not close manual hardware, Windows ACL, or owner-controlled legacy-data gates.
- No production release without explicit owner approval.


## Phase 15 — Installment collection integrity and payment history

**Status: Merged through PR #36 on 2026-12-02 (commit `97b6e91`). Same-head Linux/Windows CI and CodeQL passed; 268/268 backend tests passed, Electron interaction tests and Windows installer/portable package verification passed, and both dependency audits reported zero known vulnerabilities. Packaged Windows manual payment/history acceptance remains open.**

### Goals

- Make the Installments screen's collect-payment action usable with either a user-entered amount or the backend's existing automatic split calculation.
- Record every new installment payment atomically with the balance update, branch, timestamp, and actor identity.
- Show a paginated payment history without exposing records from another branch.
- Make the treatment of pre-existing paid balances explicit: never invent historical amounts, dates, or users.

### Workstreams

- [x] Start the phase on an isolated branch from merged Phase 14 main.
- [x] Add an additive SQLite ledger table and indexed branch/contract lookup.
- [x] Record non-zero opening payments made at contract creation.
- [x] Record subsequent payments inside the same immediate transaction as the aggregate balance change.
- [x] Add a branch-scoped, resource-authorized payment history endpoint with pagination and legacy-balance reconciliation metadata.
- [x] Restore the frontend's optional-amount payment path and add payment-entry/history dialogs.
- [x] Verify ledger rollback, opening entries, payment history, branch isolation, frontend build, backend tests (268/268), dependency audits (zero known vulnerabilities), Windows backend/Electron tests, installer/portable packaging and package verification, and CodeQL on one final PR head (PR #36; commit `db96816`).
- [ ] Confirm payment collection and history behavior manually in the packaged Windows app using synthetic contracts.

### Data and compatibility controls

- Existing `installments.paid` and `installments.remaining` values remain authoritative for balances.
- The ledger records only entries created after this feature is installed. Existing paid amounts with no ledger rows are shown as **unrecorded legacy balance**; no backfill or fabricated transaction history is performed.
- Payment ledger entries have no update/delete application route. A failed ledger insert rolls back the payment balance update.
- Payment history is filtered by the authenticated branch and installment ID. It follows the existing Installments data-resource permission; payment mutation still requires the Installments page and resource.
- No production database, user backup, or generated installer is committed.


## Phase 16 — Legacy branch reconciliation preflight and rollout safety

**Status: Implemented and merged through PR #37 on 2026-12-02.** Final tested head: `54808cca56293b04a8840c062e5d512893828b46`; merge commit: `5c9c39903e74c1d1724d31475fb5f019ffb42a04`.

### Delivered

- [x] Add owner-only, read-only legacy assignment preflight with structured blockers and dependency checks.
- [x] Require a successful preflight for the current target branch and current selection before enabling assignment in the UI.
- [x] Re-run all validation inside the actual IMMEDIATE assignment transaction after creating the pre-assignment backup.
- [x] Verify preflight creates no backup, performs no assignment, does not disclose cost/profit fields, and rejects non-owner access.
- [x] Test missing/already-assigned IDs, dependencies already in the target branch, dependencies included in the same selection, and cross-branch relationships.
- [x] Test that a stale preflight cannot bypass transaction-time validation if records or branch status change before assignment.
- [x] Pass final verification on one PR head: 270/270 backend tests, frontend build, root/backend dependency audits with zero known vulnerabilities, Windows backend/Electron interaction tests, installer/portable builds, package-content verification, SHA-256 manifest generation, and CodeQL.

### Remaining owner-controlled rollout gate

- [ ] On a disposable copy of the actual installed database, inspect the legacy preview and preflight output, reconcile each record-to-branch mapping with the owner, create and verify a backup, and only then allow an explicitly approved assignment.
- [ ] Record the owner-run acceptance evidence; do not infer historical branch ownership or execute live mapping from CI.

### Safety controls

- No branch is inferred from the current user, labels, names, IDs, timestamps, or prior localStorage state.
- Preview/preflight endpoints are read-only and owner-only.
- No production database, actual customer data, or live installed database was used by automated tests.
- A successful preflight is not a write authorization token. The assignment endpoint rechecks all constraints atomically.
- The system never assigns records automatically, and a failed assignment leaves all selected rows unchanged.
- Issue #8's original branch-isolation finding predates Phase 5 and is not evidence that the branch-isolation implementation is missing; the remaining issue is owner-controlled legacy mapping.


## Current release-gate snapshot — 2026-12-02

**Automated mainline status:** Phase 16 / PR #37 passed its same-head automated gates. The 270/270 result is CI evidence for that PR head; it is not manual acceptance of an installed shop.

The remaining open acceptance work is limited to evidence that cannot be produced safely from repository CI:

- [ ] Packaged Windows fresh-install, restart, upgrade-over-existing-data, logo file dialog, real printer, keyboard/screen-reader, scaling, and Arabic RTL/English LTR checks using a disposable Windows profile and synthetic data.
- [ ] Verify backup destination permissions and restore a backup only into a separate disposable recovery profile.
- [ ] Verify Phase 9 saved-search, selected-export, reporting, alert, branch/user-switching behavior in the packaged app.
- [ ] Confirm Phase 15 payment collection/history in the packaged Windows app using synthetic contracts.
- [ ] For Issue #8, inspect legacy records on a disposable copy of the actual installed database, get approval for the exact ID-to-branch mapping, verify a backup, and only then perform an explicitly approved assignment.
- [ ] Complete the still-open business-workflow and UI visual reviews listed in Phases 0–3 and 12; do not infer completion from the source inventory alone.

No production database was accessed, no live record was assigned, and no manual Windows check is marked complete by this update.
