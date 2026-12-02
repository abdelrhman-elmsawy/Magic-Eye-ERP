# Magic Eye ERP — Security Review

## Scope

Initial evidence-based review of Electron configuration, preload exposure, Express setup, authentication middleware, Socket.IO authentication, migration/data-handling code, and CI configuration at baseline commit `39a57511a6f30926249cea78edb2a7b4aee484b5`. This is not a penetration test or a complete line-by-line security certification.

## Controls observed

### Electron

- Main BrowserWindow uses `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
- Preload exposes a frozen, narrow metadata/API URL object rather than unrestricted Node or filesystem APIs.
- New-window requests are denied; only a specific HTTPS GitHub Pages hostname is opened externally.
- Packaged renderer uses a custom protocol and checks resolved paths against the build directory.
- SQLite data and JWT secret are stored outside the packaged application under the per-user data directory.
- The reset-password environment variable is explicitly removed from the Electron parent environment before backend startup.

### API and sessions

- Helmet, CORS allowlisting, compression, JSON/urlencoded body limits, request IDs, and API rate limiting are configured.
- JWT verification pins the algorithm to HS256 and requires finite `exp` and `iat` claims.
- The auth middleware reloads user state from SQLite, checks active status and token version, and derives the current role from the database rather than trusting a role claim.
- Socket.IO independently validates the token and checks current active/session-version state.
- Error responses are intended to avoid exposing internal messages in production.

### Database and migration safety

- SQLite foreign keys are enabled.
- Customer identity migration runs transactionally, links only unambiguous legacy identities, and installs guards against invalid references and deletion of customers with financial history.
- Backup-related tests cover an online backup with WAL enabled.
- README documents non-destructive seed behavior and an explicitly confirmed one-account password reset.

### CI and static analysis

- CI runs backend tests and a frontend build, audits root/backend dependencies, and builds Windows packages.
- CodeQL workflow is configured for JavaScript/TypeScript.

## Resolved and merged on main (verified 2026-12-01)

- Sales profit is no longer returned to the staff role by the list or sale-create API responses; the UI also hides the profit summary and table column for staff. Admin, owner, superadmin, and manager roles retain access.
- Numeric validation now checks all requested fields, rejects non-finite values, and product create/update paths reject prices outside the safe cent-based money range.
- Installment deletion now preserves contracts with recorded payments or inconsistent balances; unpaid contract deletion remains supported.
- The authenticated reports aggregate and chart APIs now omit profit, purchase totals, and inventory cost valuation for staff. Cached aggregate data is projected by the current request role, and regression coverage checks both cache order and chart responses.
- Purchase-list and supplier-profile APIs now omit per-unit and aggregate purchase costs for non-financial roles; regression tests cover staff/cashier/accountant-shaped accounts while preserving manager/admin access.
- The Reports page applies the same financial-role policy to profit, purchases, net-flow cards, the profit column, and CSV export.

## Follow-up security work

| Priority | Review item | Current evidence | Remaining action |
|---|---|---|---|
| High | Route authorization and branch scope | Phase 13 / PR #34 inventories all 12 mounted API modules and documents auth, role/resource/page policy, branch scope, data projections, and route side effects in `docs/PHASE_13_ROUTE_SECURITY_MATRIX.md`. Route-stack, role-matrix, and cross-branch regression suites are present. | Add the same matrix and direct-request tests whenever a new route or mutation is introduced; do not treat the inventory as a penetration test. |
| High | Upload and static-file boundary | Phase 13 traced the Settings logo data-URL caller, added the API-side 2 MiB bound, and added synthetic traversal, dotfile, directory-index, missing-file, and symlink-escape tests for `/uploads`. No multipart upload route or active renderer `/uploads` caller was found. | Keep the public legacy static mount until historical paths on a disposable installed copy are reviewed. |
| High | Financial mutation integrity | Sale, purchase, installment, customer-history, supplier-history, and legacy-assignment flows have transaction/rollback coverage in the relevant suites. Phase 15 records each new installment payment atomically with the balance update. | Extend injected-failure tests when a newly reviewed write path lacks rollback evidence; preserve the append-only payment history and legacy balance policy. |
| Medium | Cookie, CORS, and CSRF assumptions | Auth cookies are HttpOnly and SameSite=Strict, Secure in production; credentialed browser requests use an explicit origin allowlist. Phase 13 tests reject an unapproved Origin before a cookie-bearing mutation handler runs. | This is focused regression evidence, not a complete CSRF penetration test. Reassess if cookie policy, browser origins, or mutation clients change. |
| Medium | Logs and diagnostics | The active inline server request logger omits query strings and request bodies. The standalone legacy logger is not mounted. Phase 13 records that review. | Retention and deletion policy are not established by this evidence; verify them before claiming lifecycle compliance. |
| Medium | Seed and first-run lifecycle | Phase 13 added disposable first-run tests for one-time credentials, per-install JWT secret, seed copy only for a new database, and preservation of existing database/admin state. Packaging checks prevent local seed/database state from entering the installer. | Complete real packaged Windows fresh-install and upgrade checks on a disposable profile. |
| Medium | Electron privilege boundary | The preload exposes a frozen, read-only metadata/API-base object; no renderer-to-main IPC is currently exposed. External navigation is allowlisted. | Re-review sender and payload validation before introducing any privileged IPC. |

## Important limitations

- No live attack simulation was performed.
- The initial static review did not execute a packaged binary. Since then, GitHub Actions built the Windows installer and portable package and ran the Electron interaction suite; manual install/upgrade and desktop regression checks remain outstanding.
- No production database was accessed.
- No secrets or environment files were requested or inspected.
- Findings above distinguish observed controls from work that still requires verification.


## Additional high-priority finding — case-insensitive username identity

**Status: implemented and merged on main through PR #25 on 2026-12-01.** Backend tests, root/backend dependency audits, CodeQL, Electron interaction tests, and Windows packaging passed on the merged commit.

The application authenticated usernames with `LOWER(username)=LOWER(?)`, while the existing SQLite `UNIQUE(username)` constraint was case-sensitive. User creation also performed its duplicate check before the asynchronous password hash and inserted afterwards, leaving the check and write outside one atomic operation.

The change:

- Adds a non-unique expression index and SQLite insert/update triggers that reject new usernames colliding under SQLite's `LOWER` comparison.
- Preserves legacy case-variant accounts and reports the number of conflicting groups at startup; it does not rename, delete, merge, or disable any existing user.
- Re-checks the username and inserts the account within one `BEGIN IMMEDIATE` transaction after password hashing.
- Prevents login from selecting an arbitrary row when a legacy collision has no exact-case match. Exact-case legacy matches remain usable; ambiguous non-exact attempts receive the same generic invalid-credentials response.
- Uses case-insensitive matching when bootstrapping the default administrator so a differently-cased existing account is not duplicated.

A legacy collision still requires owner-controlled review. Back up the database first, inspect the conflicting account IDs, determine the correct identity with the account owner, and resolve it deliberately. No automatic account consolidation is performed.

Regression coverage includes migration idempotency, preservation of legacy rows, insert/update trigger enforcement, concurrent API creation, case-insensitive duplicate rejection, startup bootstrap behavior, and exact-case versus ambiguous legacy login.


## Resolved in this change — critical Windows command-injection dependency advisory

**Dependency:** transitive `cross-spawn` in the root and backend dependency trees  
**Advisories:** GHSA-ghv9-86vm-4v8m (critical) and GHSA-w3gc-668g-rf8f (high)  
**Patched release:** `cross-spawn@7.1.1`

The committed lockfiles previously resolved `cross-spawn@7.0.6`. The affected versions can mishandle arguments when Windows invokes batch files through `cmd.exe`. Both root and backend package manifests now override the transitive dependency to `7.1.1`, and both lockfiles have been regenerated by npm in GitHub Actions.

The temporary lockfile-refresh workflow verified the resolved lockfile version and ran both root and backend `npm audit --audit-level=low` before committing the regenerated lockfiles. The temporary workflow is removed from the proposed PR; normal PR CI is being rerun against the resulting committed lockfiles.


## Current implementation review — Phase 10 Batch 1 (2026-12-01)

This section records the security review of Phase 10 Batch 1, merged to `main` through PR #26 on 2026-12-01. PR CI run `46700132041` passed backend tests, Electron frontend interaction tests, the production frontend build, dependency audit gates for the root and backend trees, and the Windows installer/portable package build and upload steps. CodeQL run `46700132052` passed. These results are CI evidence; manual packaged-install and desktop regression checks remain outstanding.

### Confirmed finding — dashboard top-product revenue was not role-projected

The `GET /api/reports/top-products` route returned `SUM(total) AS revenue` for every role that could access the dashboard. The Dashboard rendered that amount in the Top Products panel without checking the financial-detail permission. This contradicted the role policy already applied to profit, purchase totals, and inventory valuation.

**Implemented and merged through PR #26:**
- The endpoint selects and returns revenue only when `canViewFinancialDetails(role)` is true; non-financial roles receive product name and units sold only.
- The Dashboard renders the revenue amount only for roles allowed to view financial details.
- `backend/test/reportVisibility.test.js` adds an HTTP regression test for both privileged and non-financial users.

### Inventory health API security and data boundaries

The new `GET /api/reports/inventory-health` endpoint is read-only, requires authentication, resolves the branch through `branchContext`, and applies the existing dashboard resource permission. It returns stock quantities, configured minimums, sales units, last-sale date, and explainable status labels; it does not return product price, cost, profit, purchase value, or inventory value.

The query scopes products and related sales to the server-resolved branch. Legacy sales rows with a null `product_id` are matched by case-insensitive product name only within the same branch. Rows with a non-null product ID are matched by ID and are not name-fallback matched. The endpoint does not write to products or sales.

The UI drills into the existing Products list by product name; it does not add an unrestricted record mutation or bypass the Products page authorization.

### Remaining security work

- The Phase 13 route/middleware inventory and static-file boundary review are complete for the current 12 API modules; keep the matrix current as routes change.
- Manual Phase 9/11/12/14 Windows/Electron acceptance remains open and must use a disposable profile and synthetic data.
- Real packaged first-run, restart, upgrade, backup destination ACL, recovery-copy, printer, file-dialog, scaling, and accessibility behavior remains unverified by CI.
- Keep the Phase 16 legacy mapping owner-controlled; use only a disposable copy, verify a backup, and obtain approval for the exact ID-to-branch mapping before any assignment.


## Phase 10 — collections and operational alerts security review (merged through PR #28 on 2026-12-01)

### Collections endpoint

- Proposed `GET /api/reports/collections` requires authentication, Dashboard resource authorization, and server-resolved branch context. The route returns an unavailable state when the user lacks Installments resource access.
- The response projects monetary totals only when the shared financial-detail role policy allows it. Non-financial roles can receive contract counts but receive `balances: null`.
- Contracts are not considered active or settled unless the cent-rounded balance identity holds and all amounts are present/non-negative. Null, negative, or mismatched rows are counted as inconsistent. Inconsistent rows are excluded from the reconciled paid/remaining sums.
- Phase 15 / PR #36 added the append-only `installment_payments` event ledger for new opening and subsequent payments, plus paginated history and legacy-balance reconciliation. The model still has no due-date schedule or period rows, so due/overdue values and contractual payment dates remain unavailable and are never guessed from contract duration.

### Alerts Center

- The Alerts Center requests inventory-health signals only for users with Dashboard and Products resource access.
- Overstock/slow-moving alerts require a current-day snapshot; stale or failed source data is not presented as actionable current alerts.
- Dismissal storage is scoped by authenticated user and active branch; alert identity includes evidence values so changed conditions can reappear.
- Destination buttons reuse the existing permission-checked Products/Installments routes.
- Installment alert amounts and amount-derived severity are not exposed to roles without financial-detail permission.

### Final verification gate

PR #28's final head passed backend tests, Electron interaction tests, frontend build, root/backend dependency audits, CodeQL, and Windows installer/portable packaging before merge. Manual packaged Windows regression and Phase 9's existing desktop checklist remain separate open gates.


## Mainline security status — 2026-12-02

- Phase 13 / PR #34 completed the documented route inventory, static-file boundary tests, origin-negative mutation test, first-run fixture coverage, and associated security fixes.
- Phase 15 / PR #36 added append-only installment payment events without fabricating pre-existing history.
- Phase 16 / PR #37 added read-only legacy-assignment preflight plus transaction-time revalidation. It does not map or touch any installed database.
- Phase 16 final tested head `54808cca56293b04a8840c062e5d512893828b46` passed 270/270 backend tests, frontend build, zero-known-vulnerability root/backend audits, Windows backend/Electron tests, installer/portable package verification, SHA-256 manifest generation, and CodeQL.
- No live attack simulation or actual installed Windows acceptance was performed in this review. Keep those claims separate from automated evidence.
