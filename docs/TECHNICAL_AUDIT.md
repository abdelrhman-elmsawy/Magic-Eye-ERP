# Magic Eye ERP — Technical Audit

## Baseline and method

- Repository: `abdelrhman-elmsawy/Magic-Eye-ERP` (private).
- Branch reviewed: `main`.
- Baseline commit: `39a57511a6f30926249cea78edb2a7b4aee484b5` (24 November 2026).
- Runtime stack: React 18, Vite 7, Tailwind 3, Express 4, better-sqlite3 13, Socket.IO 4, Electron 45; Node.js `>=22`.
- Review method: repository metadata, root/backend manifests, project README, Electron main/preload, React entry/app/layout/routes/styles, selected services/hooks/utilities, backend server/database/middleware/routes/migration/tests, and CI/CodeQL workflows.
- This is an initial audit pass. It does not claim every source file or every business workflow has been exhaustively reviewed.

## Initial health snapshot at the baseline commit (historical)

| Dimension | Initial assessment | Evidence / qualification |
|---|---|---|
| Architecture | Established modular monolith | Clear frontend, backend, Electron, route, service, hook, and utility boundaries |
| Data safety | Promising foundations; high verification priority | SQLite WAL/FK, migration support, customer identity safeguards, backup test |
| Authentication | Several sound controls observed | DB-backed role and token-version checks; route-level authorization still needs matrix testing |
| Electron isolation | Good baseline controls | Context isolation, sandbox, no renderer Node integration, narrow preload |
| Frontend maintainability | Mixed | Lazy routes/services/hooks exist; several broad screen components and cross-cutting localization observer need deeper review |
| Styling system | Partially centralized | CSS variables exist, but Tailwind and global/component CSS consistency needs a full audit |
| Automated testing | Useful backend baseline | Node test suite exists; frontend interaction/E2E coverage not established by this pass |
| CI/release | Strong foundations | Test/build/audit and Windows packaging workflows exist; branch trigger coverage needs review |

## Confirmed strengths

1. Existing project is not a blank prototype: it has distinct domain modules and a working desktop/backend separation.
2. Renderer privilege boundary is deliberately constrained.
3. Authentication checks current database state and session version.
4. SQLite WAL and foreign-key enforcement are enabled.
5. Customer identity migration avoids guessing when legacy names are ambiguous and protects financial history from deletion.
6. The test suite includes authentication, backup, origin, identity, installment payment, money, route loading, and admin authorization cases.
7. CI includes dependency audits, frontend build, and Windows package generation.

## Initial findings and investigation queue

### Resolved and merged — inconsistent initial language fallback

- Baseline `src/index.js` initialized language to Arabic while `src/App.js` independently initialized it to English when no preference existed.
- Updated `src/App.js` to use Arabic as its fallback, matching the existing boot behavior in `src/index.js` and preserving any saved user preference.
- The change was included in subsequent mainline work. The current CI verifies the production build; first-launch language behavior on a clean packaged Windows install remains part of manual desktop verification.

### Medium — duplicate top-level error-boundary wrapping

- `src/index.js` wraps `App` in an ErrorBoundary.
- `src/App.js` also wraps its router tree in an ErrorBoundary.
- This may be intentional for different recovery scopes, but the boundary responsibilities/fallback UX are not documented.
- Next action: decide whether the inner boundary is needed and document/test recovery behavior before removing or moving it.

### Medium — localization via live DOM mutation

- `src/App.js` observes the rendered subtree with a MutationObserver and applies Arabic translations to added nodes and selected attributes.
- This is a broad cross-cutting mechanism; it can conflict with component-owned copy, accessibility labels, dynamic values, and React updates if translation mapping is not carefully scoped.
- Next action: inventory translation coverage and migrate high-traffic screens to explicit message keys incrementally; retain behavior until parity is proven.

### Medium — Electron hardware acceleration disabled globally

- `electron.js` calls `app.disableHardwareAcceleration()`.
- This may be a deliberate compatibility workaround, but it can increase rendering cost for charts/animations and should not be removed without testing target hardware.
- Next action: capture startup/render performance and document the original compatibility reason; test opt-in hardware acceleration on representative Windows devices.

### Medium — duplicated styling configuration surface

- Root and backend package/config directories both contain Tailwind/PostCSS-related configuration, while the renderer has a substantial global stylesheet and Tailwind utilities.
- Next action: determine whether backend configs are actively used or historical packaging artifacts before consolidating; do not delete based on naming alone.

### High — business workflow verification still incomplete

- Domain routes and screens exist, but this pass did not trace all mutation paths end-to-end.
- Next action: build testable workflow maps for POS, purchasing, inventory, customer financial history, installments, role/branch scope, and reporting before changing core business logic.

## Verification status at the initial audit (historical)

- The initial repository review was static and did not run the application locally.
- The initial session did not execute backend tests, the Vite build, or Windows packaging.
- Subsequent merged PRs have CI evidence recorded in the current-state section below. These CI results do not replace manual execution of a packaged install on a target Windows workstation.

## Phase 1 — confirmed defects fixed and merged to main

### Critical — installment contract creation used invalid SQL

- The INSERT column list contained JavaScript expressions (`fromCents(totalCents)`, etc.) instead of SQLite column names, and the bound values referenced an undefined `remaining` variable.
- Corrected the column list to `total`, `paid`, and `remaining`; converted validated integer-cent values to decimal amounts in the bound parameter list.
- Added `backend/test/installmentCreate.test.js` to exercise the authenticated HTTP endpoint, persisted monetary balances, and rejection of an initial payment above the contract total.
- The fix and authenticated HTTP regression test were merged in the early stabilization work. Later CI runs on main include the backend suite and production build.

### High — sales profit was exposed to staff API clients

- Baseline `GET /sales` returned `SELECT *` for every authenticated user, including the `profit` field. `POST /sales/sell` also returned calculated profit to every caller.
- This conflicted with the existing product API behavior, which removes `cost_price` from staff responses, and with the intended separation of product cost data.
- The merged implementation omits profit from staff list and sale-create responses, while preserving it for admin/owner/superadmin/manager roles. The Sales screen hides profit summaries/columns from staff.
- The Sales table row was also corrected to align product, customer, quantity, total, optional profit, date, and actions with their headers.
- `backend/test/salesProfitVisibility.test.js` covers staff GET/POST responses and authorized administrator visibility; the suite is part of the successful mainline CI gate.

### Medium — product numeric validation did not validate all supplied fields

- Baseline `isNumber` accepted one field, but product creation called it with price, cost price, quantity, and minimum quantity. Only the first field was checked.
- The validator rejected NaN but accepted positive/negative Infinity. Non-numeric cost/quantity values could be coerced to zero by route helpers, while infinite prices could reach SQLite.
- The validator now accepts a field list, checks each value, rejects non-finite values and non-numeric JSON types, and the min/max validators reject non-finite values.
- Product updates now use the same required/numeric/range validation chain as creation. Product create/update also verify that prices fit the existing safe integer-cent money representation.
- `backend/test/validation.test.js` covers all fields, invalid types, Infinity, and range checks; the suite is part of the successful mainline CI gate.

### High — installment deletion could erase paid financial history

- Baseline `DELETE /installments/:id` hard-deleted a contract after an admin/manager permission check, even when `paid` was non-zero.
- The current model stores paid and remaining balances on the contract row and has no separate installment-payment ledger table, so hard deletion removes the contract's cumulative payment state.
- The merged implementation rejects deletion when any payment is recorded or when the stored remaining balance differs from the total; it also refuses deletion when the stored monetary balance cannot be safely interpreted.
- Unpaid contracts remain deletable. A future cancellation/adjustment workflow should preserve history rather than hard-delete paid contracts.
- `backend/test/installmentDeleteSafety.test.js` covers both paid-record preservation and deletion of an unpaid contract; the suite is part of the successful mainline CI gate.

### Historical baseline finding — branch assignment was not end-to-end data isolation (resolved in Phase 5)

- Those statements describe the pre-Phase-5 baseline only. They are no longer current: PR #15 added the branch registry and nullable ownership columns, branch-resolved API context, branch-scoped queries and mutations, same-branch relationship guards, branch-aware Socket.IO rooms, owner-controlled legacy mapping, and cross-branch authorization tests. Historical rows were intentionally not auto-assigned; production mapping remains an owner-controlled rollout task.

## Immediate next actions (updated 2026-12-02)

1. Complete the still-open manual Windows/Electron acceptance checks with a disposable profile and synthetic data; CI is not a substitute for printer, file-dialog, ACL, screen-reader, and upgrade verification.
2. Keep the owner-controlled legacy branch mapping limited to a disposable copy of the actual installed database, with a verified backup and approval of the exact ID-to-branch mapping (Issue #8).
3. Continue the end-to-end business workflow review and targeted frontend/CSS work from the current `main` baseline; avoid speculative rewrites.
4. Preserve Phase 15's explicit legacy payment-history policy: aggregate balances remain authoritative, and no historical payment details are fabricated.


## Phase 3 — transactional workflow hardening

- Sale creation now resolves the selected customer and conditionally decrements stock inside one immediate transaction; a failed sale insert rolls the stock change back.
- Sale deletion re-reads the sale in an immediate transaction and refuses to restore stock beyond the supported quantity ceiling or when the product record is missing.
- New purchase rows snapshot the product's previous selling and cost prices. Reversal is allowed only in reverse purchase order, before dependent sales, with sufficient stock, and with a valid snapshot. Legacy purchase rows without snapshots are preserved rather than reversed by guessing.
- Installment payments now require total = paid + remaining in cent arithmetic. Contract deletion validates and removes an unpaid contract inside one immediate transaction.
- Endpoint-level tests inject database failures to verify that sale and purchase workflows roll back inventory and financial writes together.


## Phase 3 — inventory reversal follow-up

- Purchase records now include both prior and applied product prices. Reversal refuses to overwrite a later manual price/cost edit.
- A purchase that created a brand-new product can remove that product only when no other sales/purchases exist and its stock is unchanged; otherwise the operation is preserved for manual reconciliation.


## Phase 3 — reporting and pagination follow-up

- Dashboard summary queries use one deferred read transaction so related KPIs come from a consistent database snapshot.
- Today/month totals and seven-day chart grouping convert UTC-stored timestamps to local time consistently; future-dated sales are excluded from the chart interval.
- Product, sales, purchase, supplier, customer, installment, and user list endpoints now share a bounded pagination normalizer. Invalid/negative/decimal parameters fall back to safe defaults, result limits are capped, and offsets remain within safe-integer bounds.
- A purchase stores previous and applied product prices plus whether it created the product. Reversal refuses to overwrite subsequent manual pricing or delete a product that has gained dependencies or changed stock.


## High — username uniqueness did not match authentication semantics

### Finding

The users table used SQLite's case-sensitive `UNIQUE(username)` constraint, while login and the user-creation pre-check compared `LOWER(username)`. The creation route also awaited bcrypt hashing between its duplicate check and INSERT. This left account identity dependent on two different comparison rules and did not make the application-level check atomic with the write.

### Change merged to main through PR #25

- Added an additive migration with an expression index and insert/update triggers using the same SQLite `LOWER` comparison as authentication.
- Existing collisions are counted and preserved; the migration performs no account renames, merges, deletions, or password changes.
- User creation now performs its final duplicate check and INSERT in an immediate transaction after hashing.
- Login prefers an exact-case legacy match where historical collisions exist and rejects non-exact ambiguous matches without selecting an arbitrary account.
- Default-admin bootstrap now recognizes a unique case-insensitive existing account and skips bootstrap rather than creating an ambiguous duplicate.

### Verification

PR #25 was merged to main on 2026-12-01. The post-merge CI run completed backend tests, frontend production build, root/backend audits with zero known vulnerabilities, Electron interaction tests, Windows installer/portable packaging, and artifact upload. CodeQL also completed successfully. The migration and authentication regression tests are included in the backend test suite.


## High — vulnerable Windows process-spawning dependency

The PR CI audit detected a transitive `cross-spawn@7.0.6` dependency in both root and backend trees. GitHub reviewed advisories GHSA-ghv9-86vm-4v8m (critical) and GHSA-w3gc-668g-rf8f (high) describe Windows command-injection risks when commands are resolved through batch files and arguments are not escaped for the second `cmd.exe` parse.

The dependency fix merged through PR #25:

- Overrides `cross-spawn` to `7.1.1` in both root and backend manifests.
- Regenerates both committed npm lockfiles using npm, rather than editing package versions or integrity metadata by hand.
- Verifies both resolved lockfile entries are `7.1.1`.
- Runs the root and backend audit commands before accepting the regenerated lockfiles.

The helper workflow used to regenerate the lockfiles was removed before merge. Both committed lockfiles resolve to 7.1.1; post-merge root and backend audits reported zero known vulnerabilities.


## Current implementation status on main — 2026-12-01

**Main commit:** `f62384fcffb384cb5b5294ab1274bf46055762b1` (PR #25 merge).

The initial snapshot above remains a historical description of the 2026-11-24 baseline. The following is the current implementation state after the intervening merged batches.

### Stabilization, roles, and data ownership

- Phase 1 stabilization and subsequent hardening are merged. Confirmed installment creation, sales-profit projection, numeric validation, installment deletion safety, purchase reversal snapshots, and related transaction guards have regression coverage.
- Phase 4 role registry and resource/page authorization are merged through PR #13. The shared `shared/rolePolicy.json` defines page/resource access and financial-detail visibility; backend routes enforce permissions rather than relying only on hidden UI controls.
- Phase 5 branch ownership is merged through PR #15. Operational tables use `branch_id`; `branchContext` derives the active branch from the authenticated user and only owner-controlled roles may select another active branch. Route queries and ID-based reads/mutations are branch-scoped, cross-branch relationships have SQLite guards, and operational sockets are branch-room scoped.
- Existing operational rows were deliberately left unassigned during the additive migration. Actual legacy ownership mapping remains an owner-controlled process with preview, backup, and explicit mapping; no production mapping is assumed complete.

### Frontend and reporting delivery

- Phase 7 global search and actionable alert navigation were implemented with role-aware destinations and user/branch-scoped dismissal state.
- Phase 8 release gates are implemented in CI; earlier artifact quota failures were treated as optional artifact-storage failures rather than false build success.
- Phase 9 Batches 1–4 are merged: saved searches (PR #20), selected-record CSV exports (PR #21), report presets/trends/print/export improvements (PR #23), and an Electron-hosted frontend interaction runner (PR #24).
- The frontend runner covers saved-search interactions, bulk selection/export, CSV formula neutralization, report date filtering/role-aware columns, global-search keyboard interactions, and an Arabic RTL action label. It uses a synthetic API fixture and a dedicated test profile.
- Phase 9 is not fully closed: the four-batch Windows/Electron manual verification checklist is still unrecorded, and the final manual branch/role exposure review remains required.

### Authentication and dependency security

- PR #25 is merged. Usernames are now protected by a case-insensitive SQLite expression index and insert/update triggers; account creation rechecks and inserts inside an immediate transaction.
- Legacy case-variant accounts are preserved. Exact-case login remains deterministic; ambiguous non-exact matches are rejected rather than arbitrarily selecting an account. The owner must review any legacy collision group after a verified backup.
- Root and backend dependency trees pin `cross-spawn@7.1.1`; the post-merge audit reports zero known vulnerabilities for both dependency trees.
- The post-merge main CI run completed backend tests, frontend build, dependency audits, Windows Electron interaction tests, Windows installer/portable build and artifact upload. CodeQL completed successfully. This is CI evidence; it does not assert that a human installed and manually exercised the packaged application.

### Remaining technical risks and audit queue

| Priority | Area | Current status / next evidence |
|---|---|---|
| High | Uploads and static file serving | Phase 13 / PR #34 reviewed the active Settings logo data-URL path, API size limit, and `/uploads` static boundary; traversal, dotfile, index, and symlink tests pass on synthetic fixtures. Public URL compatibility against real installed files remains manual. |
| High | Packaged Windows lifecycle | CI build is green; manually test fresh install, upgrade over an existing install, restart, shutdown, file dialogs, print, export, and backup destination |
| High | Legacy branch ownership | Rehearse owner-approved mapping on a disposable copy of an actual installed database after a verified backup |
| Medium | CORS/CSRF and cookie assumptions | Confirm cookie attributes and mutation origin checks; add negative integration cases |
| Medium | Logs and diagnostics | Review personal/financial data redaction and retention in all logger paths |
| Medium | Frontend architecture and CSS | Source-level inventory is recorded in `docs/FRONTEND_UI_INVENTORY.md`; shared UI primitives are limited to PageHeader, StatCard, and SkipLink. Duplicate theme declarations, broad light-mode utility overrides, and DOM-mutation localization remain candidates for measured, parity-tested cleanup. |
| Medium | Electron performance | Measure startup and renderer performance on representative Windows hardware before changing global hardware-acceleration policy |

## Phase 10 — Batch 1 implementation review (merged PR #26; CI verified 2026-12-01)

PR #26 merged Inventory Health Intelligence to `main` from `feature/phase-10-inventory-health`. The implementation adds a read-only, branch-scoped inventory analysis and a Dashboard revenue-visibility correction.

- A read-only, branch-scoped `GET /api/reports/inventory-health` endpoint aggregates products with sales quantities over 30/90-day windows and the latest sale date. It requires both Dashboard and Products resource access. Legacy rows with a null product ID are matched by product name only within the same branch.
- Status rules are explicit: zero/negative stock is quantity <= 0; low stock is positive quantity at/below the configured product minimum; overstock is more than 60 days of cover at the trailing 30-day sales rate; slow-moving means no recorded sale for at least 30 days.
- Products without any sales history are not automatically called slow-moving; available data cannot distinguish a new item from an item that never sold.
- The dashboard adds count cards, a candidate list, and drill-down into the existing Products list by product name. No inventory mutation, reorder recommendation, price/cost exposure, or new database migration is introduced.
- The review also found a pre-existing dashboard exposure: Top Products returned and rendered revenue for all dashboard roles. PR #26 changed the API projection and UI so revenue is included only for roles allowed to view financial details.
- Backend unit/integration tests cover the rules, branch isolation, role access, read-only behavior, legacy name matching, and top-product revenue redaction. CI run `46700132041` passed backend tests, Electron frontend interaction tests, the frontend production build, root/backend dependency audit gates, and Windows installer/portable build and upload steps. CodeQL run `46700132052` passed.


## Phase 10 — collections and operational alerts (merged through PR #28 on 2026-12-01)

**Status:** All four Phase 10 batches are merged to `main`. The final PR #28 head passed backend tests, Electron interaction tests, frontend build, root/backend dependency audits, CodeQL, and Windows installer/portable packaging.

### Collections API and reconciliation

- `GET /api/reports/collections` requires authentication, Dashboard resource access, and server-resolved branch context. It returns `available:false` for users without Installments resource access.
- Active and settled statuses require cent-rounded `total = paid + remaining`, with non-negative and non-null balance fields. Null, negative, or mismatched rows are classified as inconsistent rather than settled.
- Paid-to-date and remaining monetary totals include reconciled contracts only and are returned only to roles allowed by `canViewFinancialDetails(role)`.
- Contract-level `total/paid/remaining/months` fields remain the balance source. Phase 15 / PR #36 separately added the `installment_payments` event ledger for opening and subsequent payments, plus paginated history and legacy-balance reconciliation. The model still has no contractual due dates or periodic schedule rows, so due/overdue estimates remain unavailable and must not be inferred from `months`.

### Alerts and follow-through

- Alerts Center adds overstock/slow-moving signals only when the Inventory Health response's local `asOfDate` matches the current local date.
- Failed or stale inventory-health data is withheld from current actionable alerts and shown as an explanatory warning.
- Dismissal IDs include the measured evidence so a material change can re-surface a previously dismissed alert; storage remains isolated by user and branch.
- Actions reuse the existing permission-checked Products and Installments destinations. Non-financial roles receive a generic installment balance label and no amount-derived severity.

### Outstanding verification

- Automated verification already passed on the final PR #28 head and is recorded in the merged PR/Phase 10 report. Do not list it as pending.
- Manually verify Dashboard collections, alert freshness/dismissal, and role/branch behavior in a packaged Windows installation.
- Phase 9 manual Windows/Electron verification remains open and is not closed by this phase.
- Phase 15 payment ledger acceptance and Phase 16 owner-controlled legacy-data mapping are separate manual gates.


## Current mainline addendum — 2026-12-02

- Phase 15 / PR #36 added the append-only `installment_payments` ledger. The old aggregate contract row remains the balance source; legacy paid balances without event rows are reported as unrecorded rather than backfilled with invented dates, amounts, or actors.
- Phase 16 / PR #37 added a read-only owner-only preflight for exact legacy-record selections and repeats validation inside the assignment transaction. It is not approval to access or modify an installed database.
- Phase 16 final tested head `54808cca56293b04a8840c062e5d512893828b46` passed 270/270 backend tests, frontend build, root/backend audits with zero known vulnerabilities, Windows backend/Electron tests, installer/portable builds, package-content verification, SHA-256 manifest generation, and CodeQL.
- The current open high-priority items are manual installed-Windows acceptance and the owner-approved legacy mapping rehearsal on a disposable copy. No production database was accessed by this review.
