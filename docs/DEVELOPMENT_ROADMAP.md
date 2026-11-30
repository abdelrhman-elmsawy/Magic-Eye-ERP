# Magic Eye ERP — Development Roadmap

## Working branch

`feature/major-product-evolution` — created from baseline `main` commit `39a57511a6f30926249cea78edb2a7b4aee484b5`. All product-evolution changes belong here. No merge, release, or deployment is authorized by this roadmap.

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
- [ ] Obtain actual CI test/build results for this branch.

## Phase 1 — Stabilization and safety

**Priority: Critical / High**

- [x] Repair the confirmed installment-contract INSERT defect and add an authenticated HTTP regression test for monetary persistence and overpayment rejection. CI execution is pending.
- [ ] Build a route-by-role authorization matrix and add denial tests.
- [ ] Design a real multi-branch data model: branch registry, operational-record ownership, query scoping, legacy-record assignment, and cross-branch denial tests. Do not treat the current user.branch_id or local selector as isolation.
- [x] Prevent staff from receiving sales profit fields in list/create API responses; hide the same fields in the Sales UI and add regression coverage. CI execution is pending.
- [x] Fix numeric validation so every declared product field is checked, non-finite values are rejected, and product price inputs fit safe cent arithmetic; add middleware regression tests. CI execution is pending.
- [x] Prevent hard deletion of installment contracts with recorded payments or inconsistent balances; keep unpaid-contract deletion available and add HTTP regression tests. CI execution is pending.
- [ ] Trace sale, purchase, stock, installment, and customer-history mutations for transaction boundaries and rollback.
- [ ] Verify backup/restore, migration interruption, and upgrade compatibility using disposable database fixtures.
- [ ] Audit upload validation and access control.
- [ ] Verify Electron first-run, restart, shutdown, and packaged database preservation.
- [ ] Resolve only confirmed defects; avoid speculative rewrites.

## Phase 2 — Frontend foundation and UI consistency

**Priority: High**

- [x] Align the App language fallback with the existing Arabic boot default; a shared preference module and runtime verification remain follow-up work.
- [ ] Document and rationalize ErrorBoundary recovery scopes.
- [ ] Inventory shared UI primitives and fill gaps only where reuse is real.
- [ ] Define design tokens for color, spacing, typography, radius, elevation, borders, and z-index based on the existing brand.
- [ ] Standardize page headers, toolbars, forms, dialogs, tables, loading/empty/error states, and toast behavior.
- [ ] Audit keyboard access, focus management, contrast, RTL/LTR, and narrow desktop window behavior.

## Phase 3 — Core ERP workflows and backend quality

**Priority: High**

- [ ] Consolidate duplicated validation/business rules at the backend boundary.
- [ ] Standardize API error and pagination contracts without breaking current consumers.
- [ ] Add transactional workflow tests for POS, purchases, stock, installments, and user administration.
- [ ] Add query/index improvements only after measuring representative workloads.
- [ ] Verify reporting totals against source transactions and money-rounding helpers.

## Phase 4 — Desktop hardening

**Priority: High / Medium**

- [ ] Profile startup and renderer performance on Windows.
- [ ] Verify packaged protocol path handling and external navigation.
- [ ] Test backend child-process failure/restart/shutdown scenarios.
- [ ] Validate file dialogs, printing, export, backup location, and update-over-existing-install behavior.
- [ ] Keep preload APIs narrow and validate any future IPC sender/payload.

## Phase 5 — Product experience and new capabilities

**Priority: Medium**

Potential candidates to evaluate after workflow evidence:
- Global command/search experience across the current domain modules.
- Saved filters and bulk actions for large product/customer/supplier lists.
- Audit history for high-impact financial and administrative changes.
- Operational alerts with actionable drill-downs.
- Better report presets and consistent export/print previews.

Each candidate requires a documented user problem, overlap check, data/security impact, acceptance criteria, and tests before implementation.

## Phase 6 — Release quality

**Priority: High**

- [ ] Run backend test suite and frontend production build.
- [ ] Run dependency audits and CodeQL; resolve actionable findings.
- [ ] Run Windows installer and portable CI jobs.
- [ ] Verify upgrade against a disposable copy of a pre-existing database.
- [ ] Review complete branch diff and prepare a concise PR report.
- [ ] Merge/release only after explicit owner approval.

## Batch completion checklist

- [ ] No unrelated user changes overwritten.
- [ ] No secrets, live databases, backups, or generated binaries committed.
- [ ] Tests executed and actual results recorded.
- [ ] Build status recorded.
- [ ] Data compatibility and rollback considered.
- [ ] Diff reviewed for scope and regressions.
- [ ] Documentation updated.
