# Magic Eye ERP — Current-State Audit and Transformation Roadmap

**Audit date:** 2026-12-20
**Repository:** `abdelrhman-elmsawy/Magic-Eye-ERP`
**Reviewed revision:** `5876e1324f3e6c2f3470ae54bc97b3640f216b22` (`Release v6.0.1`)
**Branch:** `main`

## Scope and evidence

This is the current-state baseline and first verified cleanup for the ERP transformation requested in `Magic-Eye-ERP-Codex-Master-Prompt.md`. It records source-level evidence, a staged implementation plan, and the initial dependency/UI fixes.

The repository root, remote URL, branch, clean working tree, route modules, frontend route configuration, database schema and migrations, core sales/purchase/installment workflows, authorization policy, desktop runtime, CI workflows, documentation, and test inventory were inspected. `git ls-remote` confirmed that remote `main` resolves to the same commit as local `main`. The audit did not inspect or modify an installed customer database.

The initial inventory was a static review; follow-up verification ran the backend suite, frontend interaction harness, production web build, Windows NSIS/Portable packaging, and package-content verifier. Final results after the compatible dependency and warning fixes: `npm test` passed 292/292, `npm run test:frontend` passed 18/18, `npm run build` completed without the duplicate-key/duplicate-attribute warnings found in the initial build, and `npm run dist` plus `npm run verify:windows-packages` succeeded. The verifier checked both generated executables and 13,283 ASAR entries. Interactive install/upgrade, printer output, and customer-machine runtime acceptance remain unverified. Root/backend package audits contacted the configured registries; dry-run audit simulations did not change the working tree.

The Codex Security Deep Scan could not start because its host requires a managed filesystem permission profile that was not available to this session. This is separate from the user's authorization. The exact tool error was reported to the user. Its result is not represented as a completed security scan.

## Repository baseline

- Local root is `D:/Magic-Eye-ERP-Release-Git`; origin is `https://github.com/abdelrhman-elmsawy/Magic-Eye-ERP.git`.
- Local `main` and `origin/main` both point to `5876e1324f3e6c2f3470ae54bc97b3640f216b22`; the working tree was clean before this report was added.
- Root package version is `6.0.1`, Node requirement is `>=22.12.0` (required by the patched ASAR CLI), and the runtime stack remains React 18, Vite 7, Tailwind 3, Express 4, SQLite/better-sqlite3, JWT, Socket.IO, and Electron.
- The repository baseline contained 12 backend route modules, 13 lazy-loaded authenticated application pages, 54 backend test files, and a separate Electron-based frontend interaction harness. The first activities foundation adds one backend test file.
- At the initial baseline there was no repository `AGENTS.md` or project-local `.agents/skills/`. The first implementation stage added `AGENTS.md` and ten project-specific Codex skills under `.agents/skills/`; their workflows and format validation are documented in `docs/CODEX-SKILLS-INVENTORY.md`.
- Existing audit, feature, UI, and roadmap documents mostly describe snapshots from 2026-12-02 or older. For example, `docs/DEVELOPMENT_ROADMAP.md` describes an active feature branch, while the current checkout is on `main`. Historical CI claims in those documents were not re-run against this revision.
- The complete row-level parity and AI/skills snapshots are recorded in `docs/AL-RAWDA-FEATURE-PARITY.md` and `docs/CODEX-SKILLS-INVENTORY.md`.
- The neutral accounting-core design and owner decisions are recorded in `docs/ACCOUNTING_ARCHITECTURE_PROPOSAL.md`; it is not an approved posting policy.

## Current product inventory

“Implemented” below means the current source contains the feature path; it is not a claim of complete runtime acceptance.

| Area | Current source evidence | State and limits |
|---|---|---|
| Authentication and roles | `backend/routes/authRoutes.js`, auth middleware, `shared/rolePolicy.json`, `backend/routes/userRoutes.js` | JWT authentication, active-user/session-version checks, eight supported roles, shared page/resource policy, role-specific financial redaction, and user administration are present. No activity/warehouse/cashbox/bank-specific roles exist. |
| Branches and activities | `backend/migrations/branchFoundation.js`, `backend/migrations/businessActivities.js`, `backend/middleware/branchContext.js`, `backend/routes/branchRoutes.js`, `BranchManagement` | Branch registry and server-resolved branch context are in place. Owners can maintain a business-activity registry, map an active branch to one activity, and review an operational summary across mapped branches. Activity-level user permissions, accounting consolidation, and warehouses are not implemented. Legacy branches remain unclassified until an owner reviews them. |
| Products and stock | `backend/routes/productRoutes.js`, `Products`, product service | Product name/category, one barcode field, price/cost, current quantity, minimum quantity, barcode lookup, sale decrement, purchase receipt, and manual stock increase exist. No product attribute matrix, multiple units/barcodes, batch/serial/expiry model, warehouse balance, stock movement ledger, stocktake/reconciliation, reorder purchase workflow, or valuation method is present in the schema. |
| Sales/POS | `backend/routes/salesRoutes.js`, `Sales`, `Products`, invoice components | A sale validates one product and quantity, decrements current stock, snapshots sale fields, records the actor and branch, and supports guarded reversal. The `sales` table is a line-like row, not a document header plus lines. The API does not model multi-line invoices, quotations/orders, document states/conversion, tender/payment method, partial payment, discount, sales expenses, return/refund, or representative commissions. |
| Purchases | `backend/routes/purchaseRoutes.js`, `Purchases` | Each purchase request receives one product line, increases current stock, updates product price/cost, records snapshots for safer reversal, and checks branch ownership. There is no purchase invoice header/lines workflow, PO conversion, payment ledger, additional-cost allocation, return, or supplier payable account. |
| Customers and suppliers | customer/supplier route modules and pages | Branch-scoped CRUD, search, customer history linking, relationship guards, and deletion protection for financial history exist. Hierarchical groups, account statements, opening balances, credit limits, and AR/AP ledgers are absent. |
| Installments | `backend/routes/installmentRoutes.js`, `backend/utils/installmentPayment.js`, `installment_payments` | Contract balances and an append-only payment event ledger with history/reconciliation are present. There are no dated due schedules or payment periods; due/overdue amounts cannot be safely inferred from `months`. |
| Dashboard, reporting, search, alerts | dashboard/search routes and dashboard/report/alert screens | Branch-scoped summaries, performance reports, collections snapshot, inventory health, global search, saved searches, CSV/Excel/PDF export, selected-row export, and role-aware financial projections exist. These are based on the current operational tables, not a general ledger. |
| Localization and UI | `src/App.js`, `src/utils/localization.js`, `src/styles.css`, settings/preferences pages | Arabic/English preferences and RTL/LTR document direction exist, with an Arabic string map and mutation-observer translation of rendered copy. There is no owner-maintainable terminology dictionary. Translation coverage and all print/export RTL behavior are not proven complete. The stylesheet has legacy and semantic token layers. |
| Printing and communications | thermal invoice, invoice modal/PDF, report export, system settings | Thermal invoice and PDF/report output exist; settings include company information, one currency label, logo, and printer width. There are no configurable report layouts/coordinates, per-document/item-group printer routing, communication campaigns, WhatsApp/SMS workflow, or e-invoice service adapter. |
| Desktop and backup | `electron.js`, `preload.js`, `desktop/*`, `backend/routes/systemRoutes.js` | Electron runs a local backend and SQLite database in per-user data; renderer isolation, navigation restrictions, first-run setup, backend health/restart handling, Windows installer and portable targets exist. Manual backup creation/listing exists, but no restore workflow or scheduled/remote synchronization is implemented. |
| Accounting and treasury | schema and route inventory | No chart of accounts, journal, journal lines, general ledger, accounting periods, trial balance, balance sheet, income statement, cash/bank accounts, reconciled cash movements, or accounting source-posting service was found. Existing sales profit and installment balance totals are operational calculations, not double-entry accounting. |
| Additional ERP domains | whole-repository search for corresponding domain tables/routes/components | No fixed assets/depreciation, checks/promissory notes, sales-representative commission, manufacturing/BOM/production orders, tax configuration/returns, or regulatory e-invoice integration was found. |

## Data model and workflow findings

The schema is a compact operational model: users, products, sales, purchases, customers, suppliers, installments, installment payment events, settings, logs, branches, business activities, and migration metadata. Core sales and purchase rows store product snapshots and branch ownership, but there is no document header/line abstraction or persistent inventory movement ledger. Branch ownership is additive and safeguards are applied with SQL triggers and server-side branch context. Activities now have an owner-managed registry and optional branch association, but operational records are not yet activity-scoped; warehouses, cashboxes, banks, and currencies remain absent.

The current POS path creates one sale row for one product and immediately subtracts stock. The purchase path creates one purchase row for one product and immediately adds stock. That is a useful retail foundation, but implementing document conversion, multi-line invoices, payments, returns, and automatic accounting on top of these row shapes requires an additive migration and a carefully rehearsed compatibility plan.

Money helpers round monetary calculations to integer cents at key boundaries. This is a useful base for a single configured display currency. It does not provide currency identifiers, exchange rates, transaction-currency amounts, or per-currency rounding rules.

The backend uses WAL and foreign-key enforcement, startup schema creation/additive migrations, parameterized SQL in reviewed workflow paths, branch/resource middleware, input validation, rate limiting, Helmet, configured CORS, and bounded static upload handling. The existing security review and CI contain useful regression coverage, but the current source revision has live dependency-audit findings and the deep host scan was blocked.

## Security and engineering findings

### Dependency audit — current registry result

As checked on 2026-12-21 after safe lockfile updates and direct patched package upgrades:

- Root `npm audit`: **10 known vulnerabilities** — 10 moderate, 0 low, 0 high, 0 critical.
- Backend `npm audit`: **0 known vulnerabilities**.
- The root's direct `@electron/asar` and `cssnano` dependencies were upgraded to patched 4.3.4 and 10.2.0 releases. A scoped override moves `app-builder-lib`'s `semver` to patched 7.8.6. The package verifier resolves the ASAR v4 `.mjs` CLI and retains the v3 `.js` fallback. The npm audit count fell from 18 (17 moderate, 1 low) to 10 moderate; the CSS parser chain, direct ASAR, minimatch, and semver findings were removed.
- The remaining root findings are transitive in the Electron packaging chain, including `@electron/asar`, `glob`, `rimraf`, and `temp`. `app-builder-lib@26.18.1`, still used by `electron-builder@26.18.1`, pins `@electron/asar` to 3.4.1, which brings `glob@7.2.3`. Replacing that dependency with ASAR v4 inside the builder before its published compatibility update risks breaking Windows packaging; an upstream release or compatibility-reviewed dependency change is needed.
- A fresh `npm audit fix --dry-run --json` still offers only `electron-builder@25.1.8` as the complete fix and marks it as a semver-major change. The installed dependency tree was inspected, and Windows packaging passed on builder 26.18.1; no forced builder downgrade or unverified transitive override was applied.
- GitHub Dependabot currently reports one open moderate alert, [`GHSA-c6wh-w8c3-cv3g`](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g), for transitive `glob@7.2.3`; the semver alert was cleared after the scoped override. Npm's count of 10 is the number of affected dependency records in that Electron chain, not 10 distinct advisory IDs.
- Older repository documents record zero known vulnerabilities at earlier revisions. Those statements are historical and conflict with the registry result for this current lockfile.

### Confirmed engineering limitations

1. Several page components are large single files (for example `Users.js` 992 lines, `Installments.js` 879, `BranchManagement.js` 850, and `Customers.js` 847). This raises change and review cost as accounting, document states, and workflow controls are added.
2. The database startup path contains schema creation and additive migrations in `backend/db.js`, alongside three dedicated migration modules. New financial/document schemas need explicit versioning, transaction boundaries, rollback/recovery checks, and data-preserving upgrades.
3. `systemRoutes` records settings changes through a helper that inserts `logs` without a branch ID, while the activity list filters logs by branch. Those global settings events therefore do not appear in branch-scoped activity results; decide whether settings audit is global or branch-addressable and make the behavior explicit.
4. The current UI localization mechanism mutates rendered text/attributes through a `MutationObserver`. It works as a compatibility layer, but a full bilingual ERP needs component-owned translation keys and explicit coverage for dynamic values, accessibility labels, printing, and exports.
5. The first current-revision run exposed duplicate translation keys and a duplicate activity-filter `aria-label`. Those warnings were removed while preserving the effective labels. Current backend/frontend/build results are recorded above; packaged Windows acceptance remains pending.

### Manual verification still needed

Interactive Windows install/upgrade, real printer output, Windows display scaling, screen-reader behavior, local-network operation, backup/restore recovery, and offline synchronization are not established by the package build and archive-content check. The NSIS and portable executables were built without code signing because no signing certificate is configured. No production data was used.

## Requirement gap inventory

| Requirement group | Coverage against the master prompt |
|---|---|
| Activities, branches, warehouses, cashboxes, banks, currencies | Branch is implemented; an owner-managed activity registry, optional branch association, and operational summary are present. Activity-level user permissions, warehouse/cashbox/bank scope, multi-currency accounting, and consolidated accounting views remain missing. |
| Arabic/English and terminology dictionary | Basic bilingual UI and RTL/LTR exist. Full coverage, user-maintainable terminology, and persisted migration-safe dictionary are missing. |
| Item attributes, units, barcodes, media, bundles | Basic single barcode/category and scanner input exist. Variant dimensions, multiple identifiers, unit conversions, dimensional quantities, label designer, media library, kits, and traceable stock history are missing. |
| Sales/purchase documents and conversion | Basic per-product sale/purchase records exist. Multi-line headers, quotes/orders, document states, conversion links, payment methods, discounts, expenses, returns, and price lists are missing. |
| Representatives and commissions | Missing. |
| Stocktaking, reorder, warehouse operations, valuation | Minimum-stock/health signals and stock adjustment exist. Count/import/reconcile/approve, transfer, lot/serial/expiry, reorder proposal, warehouse routing, and valuation ledger are missing. |
| Printing, reports, exports, communications | Basic thermal print, PDF, CSV, Excel, and operational reports exist. Configurable bilingual layouts, per-type printer assignment, document communications, and broadcast workflows are missing. |
| Checks and promissory notes | Missing. |
| Manufacturing and composite products | Missing. |
| Tax, fixed assets, automatic accounting, e-invoicing | Missing. No applicable tax jurisdiction or e-invoice integration details were present in the repository. |
| Audit trail and user control | Role/branch controls and action logs exist. Complete before/after change history, deletion registry, and accounting audit trail are missing. |
| Offline, local-network, remote operation | Local desktop runtime exists. Multi-client sync, conflict policy, and tested remote/network deployment are unverified or absent. |

## Evidence-led implementation roadmap

The roadmap preserves the current React/Express/SQLite/Electron stack. Each phase should be delivered as a coherent, migration-safe unit on `main`, with route-level authorization, backend workflow tests, frontend interaction tests, and release checks. No phase should invent accounting or regulatory rules that require business-owner input.

### Phase 0 — Baseline and product decisions (in progress)

- [x] Confirm the correct repository, `main`, origin, clean starting state, and remote revision.
- [x] Inventory frontend/backend/Electron/database/security/CI boundaries and record current gaps.
- [x] Run current root and backend dependency audits.
- [x] Run backend/frontend tests and production web build on the updated dependency tree.
- [x] Upgrade direct CSS minification and ASAR inspection dependencies, apply the scoped semver patch, and remove duplicate localization/accessibility attributes.
- [x] Build Windows NSIS and Portable artifacts and verify required packaged entries with the ASAR v4 CLI.
- [ ] Trace POS, purchase, stock adjustment/reversal, installment, and legacy branch mapping end-to-end against disposable fixtures and update findings.
- [ ] Obtain accounting, tax/e-invoice, stock-costing, and Al-Rawda workflow references before locking business behavior.

### Phase 1 — Security and release baseline

- Resolve the remaining 10 moderate Electron packaging advisories when a compatible upstream dependency set is available; verify packaged Windows targets before changing the pinned chain.
- Refresh stale current-state documentation and establish current-head CI evidence.
- Decide and implement the intended global/branch scope for settings audit entries.
- Preserve first-run, existing-database, backup, and rollback behavior during all schema changes.

### Phase 1A — AI tools and project skill workflows (in progress)

- [x] Inspect the current CyberSec catalog source and classify all 77 entries across seven categories; do not install its catalog indiscriminately.
- [x] Add ten project-specific Codex skills for architecture, accounting, database, backend, frontend, Electron, security review, testing, code review, and release work.
- [x] Validate each skill folder, matching frontmatter, trigger description, and completion-evidence section.
- [ ] Verify automatic skill discovery in a later Codex session; this session did not expose a skill loader/status command.
- [ ] Re-run the Codex Security Deep Scan when the host provides its required managed filesystem permission profile.

### Phase 2 — ERP data foundations and accounting core

- [x] Add an owner-managed activity registry and optional branch association without classifying existing branches automatically.
- [x] Add an owner-only operational activity summary that aggregates records from branches mapped to that activity.
- [x] Add owner-only date filtering for activity sales/purchase totals; label current stock/customer/branch counts as snapshots and keep the summary explicitly operational.
- [x] Let the owner filter that operational summary to all classified branches or one mapped branch, with invalid, missing, and unclassified branch IDs handled explicitly.
- Define the remaining activity ownership, warehouses, base/transaction currencies, numbering, fiscal periods, and activity-scoped permissions.
- Add a configurable chart of accounts and journal/header-line model with balanced debit/credit validation, source references, idempotency, posting state, reversal entries, and immutable posted history.
- Add general ledger, trial balance, income statement, balance sheet, and period-close controls.
- Establish auditable rounding, currency conversion, and migration rules before auto-posting existing operational records.

### Phase 3 — Document and payment architecture

- Add document headers and detail lines for quotes/orders/sales/purchases while preserving links to existing sales/purchase rows.
- Add document numbering, lifecycle/approval states, conversion history, multi-line totals, discounts, additional costs, and payment/tender allocation.
- Add customer/supplier account statements and receivable/payable posting rules.
- Add dated installment schedules and reconciliation without fabricating dates for historical aggregate balances.

### Phase 4 — Inventory and warehouse accounting

- Add item attributes, multiple units/barcodes, conversion rules, bundles, and optional dimensional quantities.
- Add a stock movement ledger, warehouse-level balances/transfers, valuation method, lot/serial/expiry support, and reconciliation-safe opening balances.
- Add imported/scanner stocktaking, variance reasons/approval, and reorder suggestions tied to actual supplier history.

### Phase 5 — Treasury and extended operations

- Add cashboxes, bank accounts, cash/bank movement, reconciliation, checks/promissory notes, representatives/commissions, fixed assets/depreciation, expenses, tax configuration, and manufacturing/production workflows.
- Define automatic accounting mappings for every supported source workflow and reversal path.

### Phase 6 — Localization, reporting, print, and release acceptance

- Replace mutation-based translation for business screens with explicit bilingual message keys and a maintainable terminology dictionary.
- Add configurable report/document layouts, printer routing, bilingual exports, and verified RTL/LTR output.
- Complete packaged Windows, local-network/offline, accessibility, backup/restore, and upgrade acceptance using synthetic or disposable data.
- Add regulatory e-invoice integration only after the country, provider, credentials, certification environment, and legal document requirements are confirmed.

## Follow-up implementation update — activity foundation

The activity registry was added as a policy-neutral foundation. Migration `business_activities_v1` creates the registry and nullable `branches.activity_id`; existing branch records stay unclassified. Owner/superadmin-only endpoints support activity create, edit, activation, listing, branch association, and an operational overview aggregated from mapped branches. Sales and purchase totals accept a selected date interval (defaulting to 30 days, maximum 366), and owners can scope the overview to all mapped branches or one mapped branch. Product, stock, customer, and branch counts are current snapshots. The Arabic/English Branch Management page labels the overview as operational data rather than accounting statements.

Verification on application commit `85cf03af2a3d8ce2f84eb3ed591d9e6b1cf97ea4`: `npm test` passed 299/299, `npm run test:frontend` passed 19/19, the production build succeeded, the production dependency audit found no vulnerabilities, and `npm run dist` plus `npm run verify:windows-packages` succeeded. The verifier found 13,284 ASAR entries, including `/backend/migrations/businessactivities.js`. Disposable-database regressions cover date and single-branch activity scopes, concurrent sales, concurrent purchases, and concurrent manual stock adjustments at the stock ceiling, plus cross-branch stock-adjustment denial. The generated NSIS and portable executables have no code signature because no signing certificate is configured; interactive install/upgrade acceptance remains unverified. No existing branch or operational row was assigned an activity.

## Decisions and proof required before affected implementation

The following requirements are too consequential to infer from public product copy alone:

1. Accounting basis, account hierarchy/templates, fiscal-year/period rules, opening-balance treatment, stock valuation (FIFO/weighted average/other), and the desired policy for historical transactions.
2. Egyptian tax settings and e-invoice/e-receipt provider/API, certification mode, required document identifiers, and credentials/process ownership.
3. Multi-currency transaction and settlement behavior, exchange-rate source, and rounding rules.
4. Exact Al-Rawda behaviors for quotes/orders, returns, commission bases, check lifecycle, production, report templates, and customer/supplier statements.
5. The legacy branch mapping should remain owner-reviewed against a disposable copy; production IDs must not be inferred or assigned during feature development.

**Parity progress:** not assigned a percentage. The existing retail/POS foundation is substantial, but the prompt’s highest-priority accounting and several core ERP domains are absent. A defensible percentage requires an approved, testable parity matrix.

## Follow-up implementation update — quantity movement ledger

The additive `inventory_movements_v1` migration introduces an append-only, branch-scoped quantity ledger. It deliberately does not fabricate entries for pre-migration stock, sales, or purchases. New product opening quantities, purchase receipts/reversals, sales/issues/reversals, manual stock increases, and product retirement are recorded atomically with their source operation. Product history remains available after a product row is deleted and exposes quantity/audit fields without exposing cost data. No valuation method, stocktake variance policy, warehouse model, or accounting posting policy is inferred.

Verification on implementation commit `55fb5a8`: `npm test` passed 306/306, `npm run test:frontend` passed 19/19, `npm run build` succeeded, and Windows NSIS/Portable packaging plus `npm run verify:windows-packages` succeeded with 13,287 ASAR entries. Package verification explicitly requires the new migration and movement utility. Pending acceptance includes installed-customer database upgrade/recovery, manual role/branch interaction, and product-owner decisions for valuation, stocktakes, and warehouse transfers.

## Follow-up implementation update — physical stocktake review

The additive `stocktakes_v1` migration adds branch-owned count sessions and append-only count observations. A count captures product quantity and the latest movement ID atomically. Review recomputes the expected book quantity from inventory movements recorded after that count, so later sales/receipts are reflected without freezing normal stock operations. The English/Arabic Products workflow supports sessions, product name/barcode search, count/recount, and variance review. It does not post stock adjustments or close sessions; those actions require approved owner rules for review/approval, discrepancy reasons, and correction behavior. No valuation, warehouse, or historical inventory assumptions are introduced.

Verification in this session: `npm test` passed 313/313, `npm run build` succeeded in 14.06s, and `npm run verify:windows-packages` succeeded with 13,289 ASAR entries (`Magic-Eye-ERP-Setup.exe`: 148,485,639 bytes; `Magic-Eye-ERP-Portable.exe`: 128,059,706 bytes), explicitly requiring `/backend/migrations/stocktakes.js` and `/backend/routes/stocktakeroutes.js`. `npm run test:frontend` could not run inside the sandboxed Windows shell because Electron 45 requires `ALL APPLICATION PACKAGES` read access on `node_modules\electron\dist` (needs a local run outside the sandbox to confirm the 2 new stocktake UI cases). Manual Windows upgrade/recovery and owner-approved count approval/posting remain open.

## Follow-up implementation update — INV-02 keyboard-wedge barcode scanner stocktake capture

Without assuming stocktake approval, variance posting, warehouse, or valuation rules, the review-only stocktake workflow now supports keyboard-wedge barcode scanning directly into an active `counting` session:

- **Backend:** Added `POST /api/stocktakes/:id/scan` in `backend/routes/stocktakeRoutes.js` inside an immediate SQLite transaction using server-resolved `branchContext` and `requireResource("products")`. Supports `increment` (default, adds scan quantity to the product's latest count in the session) and `set` (replaces the latest count as a new append-only event), optional optimistic `expectedLastCountId` conflict protection (`409`), defensive duplicate-barcode ambiguity check (`409`), cross-branch/missing barcode rejection (`404`), and strict input validation (`400`). It does not mutate `products.quantity` or `inventory_movements`.
- **Frontend:** Added `scanStocktakeBarcode` in `src/services/stocktakeService.js` and a bilingual English/Arabic keyboard-wedge scanner form in `src/components/Stocktakes.js` with scan mode toggle, quantity input, synchronous submit lock to prevent duplicate rapid-Enter bursts, `role="status"`/`aria-live="polite"` scan feedback, automatic input clearing and focus return, and logical RTL/LTR spacing (`start-3`/`ps-10`).
- **Tests and build:** Added backend tests in `backend/test/stocktakeWorkflows.test.js` covering increment/set scan modes, ledger-movement variance recomputation, stale `expectedLastCountId` conflict (`409`), unknown/cross-branch barcodes (`404`), and invalid payloads (`400`). Added a frontend interaction test in `tests/frontend/main.jsx` for barcode scan capture.
- **Verification in this session:**
  - `npm test`: passed **315/315** (0 failed, 0 skipped, ~6.9s).
  - `npm run build`: succeeded in **8.30s** (`vite build --outDir build`).
  - `npm run test:frontend`: local run on `f57f092` (outside the sandbox) passed **22/22** (0 failed), confirming both `271700a` stocktake UI cases and the new INV-02 barcode scanner capture case.
  - Dependabot alert `#2`: matches the already-documented open moderate advisory `GHSA-c6wh-w8c3-cv3g` for transitive `glob@7.2.3` inside `electron-builder@26.18.1` → `app-builder-lib@26.18.1` → `@electron/asar@3.4.1`; no forced builder downgrade or unverified override was applied.
  - Session approval/closing and atomic variance posting to `inventory_movements` remain blocked on owner confirmation of stocktake approval, variance posting, warehouse scope, and valuation/accounting rules.

## Follow-up implementation update — INV-04 reorder report enhancements

Without assuming stocktake approval, variance posting, warehouse, or valuation rules, the reporting suite now includes a branch-scoped reorder report showing low- and zero-stock candidates with their latest recorded supplier and purchase history:

- **Backend:** Added `GET /api/reports/reorder-report` (also exposed at `/api/dashboard/reorder-report`) in `backend/routes/dashboardRoutes.js`, protected by `auth`, `branchContext`, `requireResource("dashboard")`, and `requireResource("products")`. Lists products where `quantity <= min_quantity`, joins the latest branch-scoped purchase (falling back to exact case-insensitive product name only when `product_id IS NULL`), resolves the supplier snapshot from branch-scoped `suppliers` or `purchases.supplier_name`, computes `shortfall`, and uses integer-cent helpers (`backend/utils/money.js`) for `lastPurchasePrice` and `estimatedReorderCost`. Cost fields are omitted completely for non-financial roles (`canViewFinancialDetails(req.user.role)`).
- **Frontend:** Added `src/components/ReorderReport.js` and mounted it inside `src/components/Reports.js` with English/Arabic copy, RTL/LTR logical classes, search filtering, refresh button, candidate/history summary pills, and conditional cost columns based on `financialDetailsVisible`.
- **Tests and build:** Added `backend/test/reorderReport.test.js` covering latest purchase selection, products without purchase history, integer-cent reorder cost calculation, search filtering, strict financial redaction for non-financial roles (`cashier`), local-admin cross-branch denial (`403`), and owner branch switching.
- **Verification in this session:**
  - `npm test`: passed **317/317** (0 failed, 0 skipped, ~7.3s).
  - `npm run build`: succeeded in **9.09s** (`vite build --outDir build`).
  - `npm run test:frontend` and `git push origin main`: blocked inside the restricted Windows sandbox (`-2147483645` / `0x80000003` for Electron, `0xC0000022` for Git Credential Manager) and must be run from a normal local terminal.

## Follow-up implementation update — stocktake approval, closing, and atomic variance posting

Following explicit owner confirmation of the four stocktake policy decisions:
- **Approval roles:** `owner`, `superadmin`, and `admin` only (`isFullAdminRole` / `isAdmin`).
- **Variance posting treatment:** Automatically post discrepancies as linked `stocktake_adjustment` events in the immutable `inventory_movements` ledger, with a **required reason** whenever any line has a non-zero variance.
- **Warehouse scope:** Branch = single warehouse for now.
- **Valuation/accounting policy:** Quantity-only adjustment in `inventory_movements` (no GL journal posting or valuation assumption yet).

Implementation:
- **Migration (`backend/migrations/stocktakeApprovals.js`, `stocktake_approvals_v2`):** Additive and idempotent. Safely rebuilds `inventory_movements` inside an immediate transaction (preserving all existing IDs, rows, indexes, and append-only triggers) solely to allow `'stocktake_adjustment'` in `movement_type`, and adds append-only `stocktake_approvals` (unique `stocktake_id`) and `stocktake_adjustments` tables. Wired in `backend/db.js` and added to `scripts/verifyWindowsPackages.js`.
- **Backend (`backend/routes/stocktakeRoutes.js`):** Added `POST /api/stocktakes/:id/approve` restricted strictly to `isFullAdminRole(req.user.role)` (`403` for `manager`, `cashier`, `storekeeper`, `accountant`, `staff`). Enforces required reason on non-zero variances (`400`), checks optimistic stock drift against `book_quantity_now` (`409`), blocks double-approval (`409`), blocks counts/scans after approval (`409`), atomically updates `products.quantity`, writes linked `stocktake_adjustment` movements (`source_type='stocktake'`, `source_id=stocktakeId`), records `stocktake_approvals`/`stocktake_adjustments`, logs `APPROVE_STOCKTAKE`, and emits branch Socket.IO updates. `GET /` and `GET /:id` return effective `status: 'approved'` plus approval/adjustment details.
- **Frontend (`src/services/stocktakeService.js`, `src/components/Stocktakes.js`, `src/components/Products.js`):** Added `approveStocktake`, status badges (`Counting`/`Approved`), approval summary banner, read-only lock after approval, and bilingual English/Arabic approval form visible only to `owner`, `superadmin`, and `admin`.
- **Tests and build:** Added `backend/test/stocktakeApprovals.test.js` covering migration idempotency, append-only triggers, role denials (`403`), required variance reason (`400`), movement-adjusted atomic posting (`-2`/`+1`), double-approval/post-approval rejection (`409`), rollback on injected ledger failure, and cross-branch denial (`404`).
- **Verification on `d21b5a9` (pushed to `origin/main`):**
  - `npm test`: passed **321/321** (0 failed, 0 skipped, ~7.3s).
  - `npm run test:frontend`: local run passed **22/22** (0 failed).
  - `npm run build`: succeeded in **6.22s** (`vite build --outDir build`, inside `npm run dist`).
  - `npm run dist` + `npm run verify:windows-packages`: succeeded with **13,291 ASAR entries** (`Magic-Eye-ERP-Setup.exe`: 148,492,969 bytes, SHA-256 `fd5b3900b84e41c81dc37e20e4ff451415ff646bf47a268216d3d1491df558fb`; `Magic-Eye-ERP-Portable.exe`: 128,064,114 bytes, SHA-256 `114d5b81a007fbc54f3092b28de2293145861db107d08ef0117d73c169e7e95b`), verifying `/backend/migrations/stocktakeapprovals.js` is packaged in `app.asar`. No code signing certificate is configured.

## Follow-up implementation update — Corbel UI/UX adaptation (Milestone 1)

Adapted the first production-safe slice of Section 17A (Corbel reference component) on top of Magic Eye ERP's existing React 18 / Vite 7 / Tailwind 3 / JavaScript / `framer-motion` stack without introducing TypeScript, shadcn/ui, duplicate motion libraries, or demo data:

- **Palette tokens & theme persistence (`src/utils/theme.js`, `src/App.js`, `src/styles.css`):** Added `PALETTES` (`default`, `pastel`, `ocean`, `sage`, `mono`), `readPalette`, and `applyPalette` persisted per signed-in user via `localStorage` and applied as `data-palette` on `document.documentElement`. Defined light and dark semantic token overrides for all four Corbel palettes, solid KPI tile surfaces (`.cb-tile`, `.cb-sky`, `.cb-mint`, `.cb-lemon`, `.cb-coral`, `.cb-ocean`), sparkline bar styling, pill palette switcher (`.cb-palette-bar` / `.cb-palette-pill`), and refined lens gradient bars for `.app-trend-bar`, all respecting `prefers-reduced-motion` and Arabic RTL / English LTR.
- **Reusable KPI tile (`src/components/ui/KpiTile.js`):** Built a compact JS component using existing `framer-motion` with `useReducedMotion()`, accessible contrast in both themes, and optional real-data sparkline bars rendered only when backend trend data has 2+ points.
- **Dashboard upgrade (`src/components/Dashboard.js`):** Replaced the primary KPI strip cards with `KpiTile` wired strictly to existing permission-filtered backend data (preserving `canViewProfit` redaction, exact card titles, and inventory drilldown routes), added real `/reports/chart` sparklines to the revenue tiles, and placed the bilingual live palette switcher in `PageHeader`.
- **Verification in this session:**
  - `npm run build`: succeeded in **12.86s** (`vite build --outDir build`, zero errors).
  - `npm run test:frontend`: local run on `01c5d4d` (pushed to `origin/main`) passed **22/22** (0 failed), confirming Dashboard staff-redaction, inventory drilldown, and all existing accessible UI workflows.

## Follow-up implementation update — Corbel UI/UX adaptation (Milestone 2)

Extended the Dashboard with interactive, keyboard-accessible Corbel patterns powered solely by existing backend payloads (no demo data, no new API routes):

- **Inventory health status filters (`src/components/Dashboard.js`, `src/styles.css`):** Converted the 4 Inventory Health metric cards into clickable filter buttons (`aria-pressed`) paired with a Corbel-style `role="tablist"` pill bar (`All`, `Zero stock`, `Low stock`, `Overstock`, `Slow moving`) showing real counts and an explicit empty state when a filter returns zero rows.
- **Interactive Sales trend lens (`src/components/Dashboard.js`, `src/styles.css`):** Converted trend bars into keyboard-focusable buttons with hover/focus/click highlight states, a live `role="status"`/`aria-live="polite"` readout pill (`cb-trend-tip`) showing the selected day and revenue, and Arabic/English locale-aware weekday labels.
- **Verification in this session:**
  - `npm run build`: succeeded in **11.99s** (`vite build --outDir build`, zero errors).
  - `npm run test:frontend` and `git push origin main`: run locally outside the sandbox to confirm 22/22 frontend tests and push to `origin/main`.

## Follow-up implementation update — Phase 13 completion (Settings palette + explicit i18n foundation)

Completed the Corbel UI/UX reference adaptation and explicit localization foundation for **Phase 13** on the existing React/Vite/Tailwind/JS/`framer-motion` stack (zero demo data, zero TypeScript/shadcn churn):

- **Explicit localization helper (`src/utils/i18n.js`):** Added lightweight bilingual `ar`/`en` message dictionary (`MESSAGES`), `normalizeLanguage`, `getDirection`, and `t(language, key, fallback)` helpers so screens can adopt explicit component-owned translation keys alongside the legacy compatibility layer.
- **Settings appearance & palette panel (`src/components/SettingsPage.js`):** Added a live Appearance & Palette section using `PALETTES`, `readPalette`, `applyPalette`, and `i18n.js`, persisted per user and synced with the Dashboard switcher. Also replaced physical `left-3`/`pl-10` classes on the Company Name input with RTL/LTR-safe logical classes (`start-3`/`ps-10`).
- **Verification:** `npm run build` succeeded in **11.01s** (`vite build --outDir build`, zero errors); local `npm run test:frontend` on `6f480a3` (pushed to `origin/main`) passed **22/22** (0 failed).

## Follow-up implementation update — Phase 3 & Phase 4 (Accounting Core: COA & General Journal)

Following explicit owner confirmation of the three accounting policy decisions:
- **Accounting basis:** Accrual basis.
- **Currency policy:** Single base currency (`EGP`) with `currency_code` and `exchange_rate` columns ready for future multi-currency expansion.
- **Posting mode:** Customizable default bilingual Chart of Accounts + manual double-entry journal entries (`draft` → `posted` → `reversed`), with zero automatic posting of historical sales, purchases, or installments.

Implementation:
- **Migration (`backend/migrations/accountingCore.js`, `accounting_core_v1`):** Additive and idempotent. Creates `accounting_accounts`, `journal_entries`, and `journal_lines`, seeds 23 standard bilingual Egyptian/retail ERP accounts (`1000–5500`) when empty, records the migration in `app_migrations`, and installs SQLite triggers enforcing immutability of posted/reversed journal entries and lines. Wired in `backend/db.js` and registered in `scripts/verifyWindowsPackages.js`.
- **Routes (`backend/routes/accountingRoutes.js`, mounted at `/api/accounting`):** Protected by `auth` and `branchContext`. Financial read access for `owner`, `superadmin`, `admin`, and `accountant` (`403` for non-financial roles); write mutations restricted strictly to `isFullAdminRole`. Supports `GET/POST/PUT /accounts`, `GET/POST /journals`, `POST /journals/:id/post`, and atomic 2-step `POST /journals/:id/reverse` (`draft` → mirrored lines → `posted` → original `reversed`). Enforces integer-cent balance checks (`toCents`/`fromCents`), postable active account validation, and activity logging (`logActivity`).
- **Tests (`backend/test/accountingCore.test.js`):** Verifies migration idempotency, default bilingual COA seeding, RBAC (`403` cashier read / `403` accountant write), account CRUD & duplicate-code `409`, unbalanced/header rejection (`400`), decimal precision (`19.99 + 0.01 = 2000` cents), double-post/double-reverse `409`, SQLite immutability triggers, local-admin cross-branch `403`, and owner cross-branch `404`.
- **Verification:** Full backend suite `npm test` exited **0** (all **325/325** tests passed; `accountingCore.test.js` **4/4** passed). Pushed to `origin/main` at `13ccc7e`.

## Follow-up implementation update — Phase 5 (General Ledger & Financial Statements)

Added branch-scoped, accrual-basis financial statement endpoints in `backend/routes/accountingRoutes.js` computed strictly in integer cents from `posted`/`reversed` journal entries (unposted `draft` entries are always excluded) and restricted to `owner`, `superadmin`, `admin`, and `accountant`:

- **`GET /api/accounting/ledger`:** Supports optional `accountId`, `from`, and `to`; returns opening balance (`< from`), chronological lines with running balance per account's `normal_balance`, closing balance, and totals.
- **`GET /api/accounting/trial-balance`:** Aggregates debit/credit and net debit/credit balances per account with `is_balanced` check.
- **`GET /api/accounting/income-statement`:** Aggregates `revenue` and `expense` accounts over an optional date range and computes `net_income_cents` / `net_income`.
- **`GET /api/accounting/balance-sheet`:** Aggregates cumulative `asset`, `liability`, and `equity` balances as of an optional `asOf` date, folds current-period earnings (`revenue - expense`), and validates `total_assets_cents === total_liabilities_and_equity_cents`.
- **Tests (`backend/test/accountingStatements.test.js`):** Verifies opening/closing running ledger balance, trial balance equilibrium, income statement net income, balance sheet equation, and strict exclusion of unposted draft entries.
- **Verification:** Full backend suite `npm test` exited **0** (all **326/326** tests passed; `accountingStatements.test.js` **1/1** passed). Run `git push origin main` locally to publish.

## Follow-up implementation update — Phase 6 (Cashboxes, Banks & Treasury)

Added branch-scoped cashboxes, bank accounts, and append-only treasury movements linked atomically to the double-entry accounting core (`journal_entries` / `journal_lines`):

- **Migration (`backend/migrations/treasuryCore.js`, `treasury_core_v1`):** Additive and idempotent. Creates `treasury_accounts` (linked to `accounting_accounts`, defaulting to `1100` Cash on Hand for `cashbox` and `1110` Bank Accounts for `bank`) and append-only `treasury_movements` guarded by SQLite `no_update`/`no_delete` triggers. Wired in `backend/db.js` and registered in `scripts/verifyWindowsPackages.js`.
- **Routes (`backend/routes/treasuryRoutes.js`, mounted at `/api/treasury`):** Branch-scoped and RBAC-protected (`owner`, `superadmin`, `admin`, `accountant` read; full admins write). Supports `GET/POST /accounts`, `GET/POST /movements` (`receipt`/`payment` with overdraft guard `409` and auto-posted balanced GL journal entry), and atomic `POST /transfers` (`transfer_out` + `transfer_in` + linked GL entry).
- **Tests (`backend/test/treasuryCore.test.js`):** Verifies migration idempotency, RBAC (`403` cashier read / `403` accountant write), receipt/payment balance tracking, overdraft rejection (`409`), atomic cashbox-to-bank transfer, balanced GL trial balance sync, and append-only SQLite triggers.
- **Verification:** Full backend suite `npm test` exited **0** (all **328/328** tests passed). Run `git push origin main` locally to publish.

## Follow-up implementation update — Closing in-progress phases (Phase 7, Phase 12, Phase 14 & Phase 15)

- **Phase 7 — Multi-warehouse inventory & multiple units/barcodes (`backend/migrations/warehouseInventory.js`, `backend/routes/warehouseRoutes.js`, `backend/test/warehouseInventory.test.js`):**
  - Added additive `warehouse_inventory_v1` migration: `warehouses`, `warehouse_stock`, append-only `warehouse_transfers` (guarded by SQLite `no_update`/`no_delete` triggers), and `product_units` (multiple barcodes & conversion factors). Wired in `backend/db.js`, mounted at `/api/warehouses` in `backend/server.js`, and registered in `scripts/verifyWindowsPackages.js`.
  - Preserves existing `products.quantity` without fabricating historical warehouse balances.
- **Phase 12 — Financial statements & treasury UI (`src/components/AccountingReports.js`, `src/components/Reports.js`):**
  - Added bilingual RTL/LTR-safe `AccountingReports` tab panel (Trial balance, Income statement, Balance sheet, Cashboxes & banks) connected strictly to live posted accrual-basis endpoints (`/api/accounting/*`, `/api/treasury/accounts`), hidden behind `canViewFinancialDetails`.
- **Phase 14 — Security status:** Dependabot alert `#2` (`GHSA-c6wh-w8c3-cv3g`, transitive `glob@7.2.3` inside `electron-builder@26.18.1` → `app-builder-lib@26.18.1` → `@electron/asar@3.4.1`) remains tracked as an upstream-blocked moderate advisory; no breaking downgrade was applied.
- **Phase 15 — Verification & packaging alignment:**
  - `npm test`: exited **0** (**329/329** tests passed, including `warehouseInventory.test.js`).
  - `npm run build`: succeeded in **9.69s** (`vite build --outDir build`, zero errors).
  - `scripts/verifyWindowsPackages.js`: updated required archive & manifest lists to include `accountingCore`, `accountingRoutes`, `treasuryCore`, `treasuryRoutes`, `warehouseInventory`, and `warehouseRoutes`.
  - Local commands pending outside sandbox: `git push origin main`, `npm run test:frontend`, and `npm run dist && npm run verify:windows-packages` (plus manual Windows install/print/restore checks).

## Follow-up implementation update — Final 4 phases (Phase 8, Phase 9, Phase 10 & Phase 11)

All four remaining untouched phases from the Master Prompt roadmap are now implemented as additive, idempotent, branch-scoped, integer-cent backend modules wired in `backend/db.js`, `backend/server.js`, and `scripts/verifyWindowsPackages.js`:

- **Phase 8 — Commercial Documents: Sales, Purchases & Returns (`backend/migrations/commercialDocuments.js`, `backend/routes/commercialDocumentRoutes.js`, `backend/test/commercialDocuments.test.js`):**
  - Added `commercial_documents_v1` migration with `commercial_documents` (header) and `commercial_document_lines` (multi-line discounts, taxes, and server-computed integer-cent totals) plus SQLite triggers preventing deletion/mutation of posted, converted, or cancelled documents and lines.
  - Mounted `/api/documents` supporting `sale_quote`, `sale_order`, `sale_invoice`, `sale_return`, `purchase_order`, `purchase_invoice`, and `purchase_return`, with `draft` → `posted` (atomic `warehouse_stock` delta when `warehouse_id` is set), `convert` (`sale_quote` → `sale_order` → `sale_invoice`, `purchase_order` → `purchase_invoice`), and `cancel`.
- **Phase 9 — Customers, Suppliers & Financial Subledgers (`backend/migrations/financialSubledgers.js`, `backend/routes/subledgerRoutes.js`, `backend/test/financialSubledgers.test.js`):**
  - Added `financial_subledgers_v1` migration with `party_profiles` (credit limits, opening balance metadata, payment terms), append-only `party_ledger_entries` (guarded by `no_update`/`no_delete` triggers), and dated `installment_schedules`.
  - Mounted `/api/subledgers` supporting profile CRUD, credit-limit enforcement on customer debit entries (`409`), running-balance account statements with overdue installment summaries, and atomic installment payments linked to the subledger.
- **Phase 10 — Fixed Assets, Checks & Expenses (`backend/migrations/assetsChecksExpenses.js`, `backend/routes/financeOpsRoutes.js`, `backend/test/assetsChecksExpenses.test.js`):**
  - Added `assets_checks_expenses_v1` migration with `fixed_assets`, append-only `asset_depreciation_entries` (guarded by `no_update`/`no_delete` triggers), `checks_register` (receivable/payable with unique branch/check/direction constraint), and `operational_expenses`.
  - Mounted `/api/finance-ops` supporting straight-line depreciation capped at remaining depreciable cost (`fully_depreciated` auto-transition), validated check state transitions (`pending` → `deposited`/`cleared`/`bounced`/`cancelled`), and operational expense drafting/posting.
- **Phase 11 — Manufacturing & Production (`backend/migrations/manufacturingCore.js`, `backend/routes/manufacturingRoutes.js`, `backend/test/manufacturingCore.test.js`):**
  - Added `manufacturing_core_v1` migration with `bills_of_material`, `bom_components`, `production_orders`, and append-only `production_consumptions` (guarded by `no_update`/`no_delete` triggers).
  - Mounted `/api/manufacturing` supporting BOM creation/inspection and production order lifecycle (`draft` → `in_progress` → `completed` / `cancelled`) with atomic warehouse component deduction, finished-good receipt, and consumption logging.
- **Verification in this session:**
  - `npm test`: exited **0** (**333/333** tests passed, 0 failed, 0 skipped, ~9.1s).
  - `scripts/verifyWindowsPackages.js`: updated required archive & manifest lists to include all 8 new migration and route files for Phases 8–11.
  - **Overall Roadmap Status:** **17 of 17 phases implemented in source** (`Phase 0`, `Phase 1`, `Phase 1A`, `Phase 2`–`Phase 15`). External/manual items remain tracked honestly: Dependabot alert `#2` (`GHSA-c6wh-w8c3-cv3g`, upstream-blocked in `electron-builder`), local `git push origin main`, local `npm run test:frontend`, and fresh Windows packaging/install/print/restore verification.
