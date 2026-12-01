# Magic Eye ERP — Technical Audit

## Baseline and method

- Repository: `abdelrhman-elmsawy/Magic-Eye-ERP` (private).
- Branch reviewed: `main`.
- Baseline commit: `39a57511a6f30926249cea78edb2a7b4aee484b5` (24 November 2026).
- Runtime stack: React 18, Vite 7, Tailwind 3, Express 4, better-sqlite3 13, Socket.IO 4, Electron 45; Node.js `>=22`.
- Review method: repository metadata, root/backend manifests, project README, Electron main/preload, React entry/app/layout/routes/styles, selected services/hooks/utilities, backend server/database/middleware/routes/migration/tests, and CI/CodeQL workflows.
- This is an initial audit pass. It does not claim every source file or every business workflow has been exhaustively reviewed.

## Health snapshot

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

### Resolved in this branch — inconsistent initial language fallback

- Baseline `src/index.js` initialized language to Arabic while `src/App.js` independently initialized it to English when no preference existed.
- Updated `src/App.js` to use Arabic as its fallback, matching the existing boot behavior in `src/index.js` and preserving any saved user preference.
- Verification still required: run the production build and test first launch with empty localStorage in browser and Electron. This change has not yet been runtime-tested.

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

## Verification status

- Repository and file reads: completed for the initial scope above.
- Local application execution: not performed; this GitHub connection provides repository operations, not a local Windows runtime.
- Backend tests: not executed in this session.
- Vite build: not executed in this session.
- Windows installer/portable build: not executed in this session.
- No test or build is reported as passing without execution evidence.

## Phase 1 — confirmed defect fixed in this branch

### Critical — installment contract creation used invalid SQL

- The INSERT column list contained JavaScript expressions (`fromCents(totalCents)`, etc.) instead of SQLite column names, and the bound values referenced an undefined `remaining` variable.
- Corrected the column list to `total`, `paid`, and `remaining`; converted validated integer-cent values to decimal amounts in the bound parameter list.
- Added `backend/test/installmentCreate.test.js` to exercise the authenticated HTTP endpoint, persisted monetary balances, and rejection of an initial payment above the contract total.
- The change is committed to the isolated feature branch. Automated execution is still pending; no passing test claim is made until CI reports a result.

### High — sales profit was exposed to staff API clients

- Baseline `GET /sales` returned `SELECT *` for every authenticated user, including the `profit` field. `POST /sales/sell` also returned calculated profit to every caller.
- This conflicted with the existing product API behavior, which removes `cost_price` from staff responses, and with the intended separation of product cost data.
- This branch now omits profit from staff list and sale-create responses, while preserving it for admin/owner/superadmin/manager roles. The Sales screen hides profit summaries/columns from staff.
- The Sales table row was also corrected to align product, customer, quantity, total, optional profit, date, and actions with their headers.
- Added `backend/test/salesProfitVisibility.test.js` for staff GET/POST responses and authorized administrator visibility. CI execution is pending.

### Medium — product numeric validation did not validate all supplied fields

- Baseline `isNumber` accepted one field, but product creation called it with price, cost price, quantity, and minimum quantity. Only the first field was checked.
- The validator rejected NaN but accepted positive/negative Infinity. Non-numeric cost/quantity values could be coerced to zero by route helpers, while infinite prices could reach SQLite.
- The validator now accepts a field list, checks each value, rejects non-finite values and non-numeric JSON types, and the min/max validators reject non-finite values.
- Product updates now use the same required/numeric/range validation chain as creation. Product create/update also verify that prices fit the existing safe integer-cent money representation.
- Added `backend/test/validation.test.js` covering all fields, invalid types, Infinity, and range checks. CI execution is pending.

### High — installment deletion could erase paid financial history

- Baseline `DELETE /installments/:id` hard-deleted a contract after an admin/manager permission check, even when `paid` was non-zero.
- The current model stores paid and remaining balances on the contract row and has no separate installment-payment ledger table, so hard deletion removes the contract's cumulative payment state.
- This branch now rejects deletion when any payment is recorded or when the stored remaining balance differs from the total; it also refuses deletion when the stored monetary balance cannot be safely interpreted.
- Unpaid contracts remain deletable. A future cancellation/adjustment workflow should preserve history rather than hard-delete paid contracts.
- Added `backend/test/installmentDeleteSafety.test.js` covering both paid-record preservation and deletion of an unpaid contract. CI execution is pending.

### High — branch assignment is not end-to-end data isolation

- The baseline `users` table has a `branch_id`, but the inspected operational tables (products, sales, purchases, customers, suppliers, and installments) do not have branch ownership.
- The inspected operational route modules do not filter data using `req.user.branch_id`.
- The standalone BranchSelector stores a display label in localStorage; it is not connected to the main app shell/data-loading flow and does not change backend query scope.
- Therefore, the current user branch assignment must not be interpreted as branch-level data isolation. Operational records are shared at the database/API level.
- This is a product/data-model decision, not a safe one-line patch: a real multi-branch implementation needs a branch registry, explicit ownership for operational records, branch-aware constraints/queries, and a safe mapping rule for existing records. No such migration is performed in this phase.

## Immediate next actions

1. Re-run CI after the artifact-quota workflow adjustment and verify Windows packaging.
2. Continue backend route authorization and financial transaction review.
3. Decide and design the actual multi-branch data model before exposing branch selection as an operational control.
4. Complete frontend component/UI inventory and CSS/token review.
5. Add focused regression tests for any further confirmed workflow defects.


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

### Change prepared on `feature/security-case-insensitive-usernames`

- Added an additive migration with an expression index and insert/update triggers using the same SQLite `LOWER` comparison as authentication.
- Existing collisions are counted and preserved; the migration performs no account renames, merges, deletions, or password changes.
- User creation now performs its final duplicate check and INSERT in an immediate transaction after hashing.
- Login prefers an exact-case legacy match where historical collisions exist and rejects non-exact ambiguous matches without selecting an arbitrary account.
- Default-admin bootstrap now recognizes a unique case-insensitive existing account and skips bootstrap rather than creating an ambiguous duplicate.

### Verification

Automated tests are included for legacy preservation, migration idempotency, trigger enforcement, concurrent create requests, login resolution, and default-admin startup compatibility. CI execution is pending; this section must not be interpreted as a passing test result until the PR checks complete.


## High — vulnerable Windows process-spawning dependency

The PR CI audit detected a transitive `cross-spawn@7.0.6` dependency in both root and backend trees. GitHub reviewed advisories GHSA-ghv9-86vm-4v8m (critical) and GHSA-w3gc-668g-rf8f (high) describe Windows command-injection risks when commands are resolved through batch files and arguments are not escaped for the second `cmd.exe` parse.

The dependency fix prepared here:

- Overrides `cross-spawn` to `7.1.1` in both root and backend manifests.
- Regenerates both committed npm lockfiles using npm, rather than editing package versions or integrity metadata by hand.
- Verifies both resolved lockfile entries are `7.1.1`.
- Runs the root and backend audit commands before accepting the regenerated lockfiles.

The helper workflow used to regenerate the lockfiles is temporary and is removed from the PR. Normal PR CI is the final verification gate for the committed state.
