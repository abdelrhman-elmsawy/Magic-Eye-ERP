# Magic Eye ERP — Project Architecture

## Historical baseline and current scope

The detailed runtime map below began as a baseline description of commit `39a57511a6f30926249cea78edb2a7b4aee484b5` (24 November 2026), before the subsequent product-evolution phases. It remains useful for understanding the architecture, but it must not be read as a complete description of current mainline behavior. The current mainline addendum at the end records the changes merged through Phase 16 on 2026-12-02. This is an implementation map, not a proposal to replace the current stack.

## Product shape

Magic Eye ERP is a Windows-oriented Electron desktop application with a React renderer, an Express API, SQLite persistence through `better-sqlite3`, and Socket.IO for live synchronization. The repository also supports running the React frontend and API separately during development.

## Runtime boundaries

### Electron main process

- Entry point: `electron.js`; package metadata declares it as `main`.
- Enforces a single-instance lock.
- Starts the backend as a child process using `fork`.
- Chooses an available loopback port and waits for the API health endpoint before opening the main window.
- Uses a packaged `magic-eye://` protocol to serve the built renderer.
- Stores the packaged database, JWT secret, and logs under Electron's per-user `userData` directory.
- Handles first-run administrator credentials and terminates the child backend during shutdown.

### Preload and renderer boundary

- `preload.js` exposes a frozen, narrow `window.magicEye` object containing platform/runtime metadata and the selected local API base URL.
- The main BrowserWindow explicitly enables `contextIsolation`, disables `nodeIntegration`, and enables sandboxing.
- The renderer is React 18, bootstrapped from `src/index.js`; `src/App.js` selects HashRouter for Electron and BrowserRouter for browser development.
- The renderer API client lives in `src/api.js`; service modules under `src/services` group domain requests.
- Routes are lazy-loaded through `src/routes/AppRoutes.js`; `MainLayout` composes navigation, data hooks, CRUD actions, socket synchronization, and invoice UI.

## Frontend organization

- `src/components`: ERP screens and shared UI such as Dashboard, Products, Sales, Purchases, Customers, Suppliers, Users, Installments, Reports, Alerts, Settings, Sidebar, Topbar, invoice components, and ErrorBoundary.
- `src/components/ui`: `PageHeader`, `StatCard`, and `SkipLink`; semantic surfaces, tables, and app-shell styles are defined in `src/styles.css`. See `docs/FRONTEND_UI_INVENTORY.md` for the file-level UI/CSS inventory.
- `src/layouts`: application shell.
- `src/pages`: login page.
- `src/routes`: route definitions and role-based route guards.
- `src/context`: toast provider.
- `src/hooks`: accessible dialog lifecycle, application data loading, CRUD orchestration, and Socket.IO synchronization.
- `src/services`: customer, installment, invoice, product, purchase, report, supplier, and user services.
- `src/utils`: branding, dates, localization, money, number, permission, phone, string, and theme helpers.
- Styling: Tailwind CSS plus `src/styles.css` and root/backend Tailwind/PostCSS configuration.

## Backend organization

- Entry point: `backend/server.js`; Express app and HTTP server, Helmet, CORS, compression, rate limiting, request IDs, request logging, health endpoint, Socket.IO authentication, route mounting, 404 handling, and error handling.
- Database: `backend/db.js`; opens SQLite, configures WAL/foreign keys and other pragmas, creates/extends schema, and applies migration/seed-related initialization.
- Routes: auth, products, sales, purchases, customers, suppliers, users, installments, dashboard/reports, search, and system.
- Middleware: authentication, role/authorization helpers, full-admin guard, error handler, and logger.
- Utilities: client-origin allowlist, money/installment calculations, validation, and logging.
- Migrations: customer identity, branch foundation, and username uniqueness migrations with conservative handling of legacy financial history and account collisions.
- Tests: Node's built-in test runner under `backend/test`.

## Data and persistence

- Database engine: SQLite via `better-sqlite3`.
- Electron packaged data path: `app.getPath("userData")/database.db`; logs and uploads are also placed in the application data directory.
- SQLite is configured for WAL and foreign-key enforcement.
- The README documents explicit migration, seed, account diagnosis, and password-reset commands. Password reset is intentionally gated by explicit environment confirmation.
- Packaged first-run behavior copies a bundled seed only when the per-user database does not exist. Existing user databases are retained on subsequent launches.

## Build and verification

- Root Node requirement: `>=22`.
- Vite builds the renderer into `build/`.
- Electron Builder produces Windows NSIS installer and portable targets.
- Root `npm test` runs `node --test backend/test/*.test.js`.
- CI installs root and backend lockfiles, runs backend tests and frontend build, audits both dependency trees, and has a Windows packaging job.
- CodeQL workflow analyzes JavaScript/TypeScript.

## Architecture principles for evolution

1. Preserve the existing React/Express/Electron/SQLite architecture unless measured evidence justifies a targeted change.
2. Keep privileged filesystem, process, and database operations out of the renderer.
3. Enforce authorization and business invariants in backend routes/services, not only in UI visibility.
4. Treat SQLite migrations and financial history as production data contracts.
5. Keep changes incremental, testable, reversible, and compatible with existing installations.


## Current mainline addendum — 2026-12-02

### Merged capabilities after the historical baseline

- Phase 10 / PR #28: branch-scoped inventory health, sales/purchasing performance, collections summary, and freshness-aware operational alerts.
- Phase 11–14 / PRs #30, #32, #33, #34, and #35: atomic system-settings updates, route and data-scope assurance, static-file boundary tests, first-run packaging safety, accessibility improvements, Electron lifecycle/backup hardening, Windows package verification, and SHA-256 release manifest generation.
- Phase 15 / PR #36: additive `installment_payments` ledger for new opening/subsequent payments, transactionally coupled to aggregate balance updates, with branch-scoped paginated history and explicit legacy-balance reconciliation.
- Phase 16 / PR #37: read-only owner-only preflight for exact legacy branch-mapping selections, with transaction-time validation repeated before assignment. No installed-shop database was accessed or mapped.

### Current architecture status

- The React/Express/Electron/SQLite architecture remains in place; no stack replacement is proposed.
- The root package requires Node.js `>=22` and uses Vite for the renderer and Electron Builder for Windows NSIS/portable packages.
- Frontend interaction tests are maintained under `tests/frontend` and run inside Electron. Backend Node tests are under `backend/test` (52 test files in the current tree).
- The current source-level UI/CSS inventory is documented in `docs/FRONTEND_UI_INVENTORY.md`. The semantic theme system coexists with legacy utility styling; any consolidation must retain visual, RTL/LTR, and role-based parity.
- `docs/PHASE_13_ROUTE_SECURITY_MATRIX.md` records all 12 mounted API route modules, authentication, role/resource/page guards, and branch/data-scope evidence.

### Latest automated evidence

Phase 16 final tested head `54808cca56293b04a8840c062e5d512893828b46` passed 270/270 backend tests, frontend production build, root/backend dependency audits with zero known vulnerabilities, Windows backend/Electron interaction tests, installer/portable builds, package-content verification, SHA-256 manifest generation, and CodeQL.

### Release and data-safety limits

Automated checks do not prove a successful manual Windows install, upgrade, printer run, file-dialog interaction, ACL/recovery rehearsal, screen-reader pass, or full RTL/LTR workflow. Those checks remain open and must use a disposable profile with synthetic data. Actual legacy branch assignment remains owner-controlled and must be rehearsed on a disposable copy of the installed database only after a verified backup and approval of the exact mapping.