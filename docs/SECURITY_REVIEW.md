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

| Priority | Review item | Why it matters | Safe next action |
|---|---|---|---|
| High | Continue route-by-route authorization review, especially less-used and file routes | Existing tests cover the canonical role matrix and branch isolation, but they are not a substitute for reviewing every route and attachment path | Extend the matrix as routes change; test direct API requests and cross-branch ID access for every newly added endpoint |
| High | Audit file upload and static upload serving | Uploaded files can become an execution/content-hosting risk | Inspect upload creation, type/size checks, generated names, and download authorization |
| High | Verify all financial mutations are transactional | Partial writes can corrupt balances or inventory | Trace sale/purchase/installment mutations and test rollback on injected failures |
| Medium | Review CORS/CSRF assumptions for cookie-authenticated requests | Cookie transport can introduce cross-site request risks | Inspect cookie attributes and mutation origin checks; add tests before changing policy |
| Medium | Review request/error logs for personal or financial data | Logs may outlive operational records | Confirm redaction and retention behavior across logger paths |
| Medium | Verify packaged seed contents and first-run credential lifecycle | Seed contents and bootstrap credentials are security-sensitive | Inspect the actual seed schema/data and test fresh-install and upgrade paths |
| Medium | Validate IPC and external-link behavior as the desktop API evolves | Future privileged bridge additions can widen attack surface | Keep allowlisted APIs and add sender/payload validation for any new IPC |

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

- Complete the route-by-route review of uploads, static file access, backup/restore flows, and all less-used mutations.
- Execute the Phase 9 manual Windows/Electron regression checklist on a disposable installation.
- Review first-run seed contents and update-over-existing-install behavior with a real packaged build.
- Keep production legacy branch mapping owner-controlled and rehearse it only on a disposable copy with a verified backup.


## Phase 10 — operational intelligence security review (consolidated PR pending)

### Sales and purchasing performance

- The performance endpoint requires authentication, resolves the branch server-side, and requires Dashboard resource access.
- Sales/purchase/product aggregates are queried only when the role has the corresponding resource. Purchase monetary totals are omitted for roles outside the financial-detail policy; non-financial store roles can receive purchase volume without value.
- Custom period inputs are date-only keys validated by a pure helper; both boundaries are required, future/reversed windows are rejected, and custom ranges are capped at 366 days. SQL table names are selected from fixed internal call sites and never from request input.

### Collections

- The collections endpoint is read-only and branch-scoped. It returns only aggregate contract counts to roles lacking financial-detail permission; monetary totals are not projected to those roles.
- Cent-rounded contract balance reconciliation separates inconsistent contracts from settled ones.
- The API explicitly reports that due/overdue schedules and individual payment-event history are unavailable in the current schema. It does not infer payment dates, schedule dates, or overdue amounts from `months` or from aggregate balances.

### Alerts

- The Alerts Center requests the branch-scoped inventory-health endpoint only for roles with Products resource access.
- Overstock/slow-moving signals are shown only for a snapshot whose local as-of date matches the current local day. A failed or stale source produces a warning; it does not produce stale actionable alerts.
- Alert dismissal persistence remains scoped by user and branch, and actions reuse existing destination authorization.
- Pending installment alert text uses a generic balance label for non-financial roles; both the monetary amount and amount-derived severity are withheld.

### Final verification gate

Backend and frontend tests, production build, dependency audits, CodeQL, and Windows packaging must all pass on the final consolidated PR head before merge. Manual packaged Windows verification and the existing Phase 9 desktop checklist remain separate open release gates.
