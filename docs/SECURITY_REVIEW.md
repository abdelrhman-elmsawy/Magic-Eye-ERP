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

## Resolved in the current feature branch (pending CI verification)

- Sales profit is no longer returned to the staff role by the list or sale-create API responses; the UI also hides the profit summary and table column for staff. Admin, owner, superadmin, and manager roles retain access.
- Numeric validation now checks all requested fields, rejects non-finite values, and product create/update paths reject prices outside the safe cent-based money range.
- Installment deletion now preserves contracts with recorded payments or inconsistent balances; unpaid contract deletion remains supported.
- The authenticated reports aggregate and chart APIs now omit profit, purchase totals, and inventory cost valuation for staff. Cached aggregate data is projected by the current request role, and regression coverage checks both cache order and chart responses.
- Purchase-list and supplier-profile APIs now omit per-unit and aggregate purchase costs for non-financial roles; regression tests cover staff/cashier/accountant-shaped accounts while preserving manager/admin access.
- The Reports page applies the same financial-role policy to profit, purchases, net-flow cards, the profit column, and CSV export.

## Follow-up security work

| Priority | Review item | Why it matters | Safe next action |
|---|---|---|---|
| High | Verify authorization and branch scoping on every mutation/read route | UI route guards do not protect direct API requests; user branch metadata currently does not scope operational tables or queries | Build a route/role matrix; design branch ownership and add cross-branch denial tests before claiming multi-branch isolation |
| High | Audit file upload and static upload serving | Uploaded files can become an execution/content-hosting risk | Inspect upload creation, type/size checks, generated names, and download authorization |
| High | Verify all financial mutations are transactional | Partial writes can corrupt balances or inventory | Trace sale/purchase/installment mutations and test rollback on injected failures |
| Medium | Review CORS/CSRF assumptions for cookie-authenticated requests | Cookie transport can introduce cross-site request risks | Inspect cookie attributes and mutation origin checks; add tests before changing policy |
| Medium | Review request/error logs for personal or financial data | Logs may outlive operational records | Confirm redaction and retention behavior across logger paths |
| Medium | Verify packaged seed contents and first-run credential lifecycle | Seed contents and bootstrap credentials are security-sensitive | Inspect the actual seed schema/data and test fresh-install and upgrade paths |
| Medium | Validate IPC and external-link behavior as the desktop API evolves | Future privileged bridge additions can widen attack surface | Keep allowlisted APIs and add sender/payload validation for any new IPC |

## Important limitations

- No live attack simulation was performed.
- No Windows packaged binary was executed during this review.
- No production database was accessed.
- No secrets or environment files were requested or inspected.
- Findings above distinguish observed controls from work that still requires verification.


## Additional high-priority finding — case-insensitive username identity

**Status in this change: implementation and regression coverage added; CI verification pending.**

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
